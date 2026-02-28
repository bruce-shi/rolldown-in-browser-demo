import type * as Monaco from "monaco-editor";
import { exists, isDirectory, readFile } from "./virtual-fs.client";

const TYPES_CACHE: Record<string, string> = {};

async function fetchTypeDefinitions(
  pkg: string,
  file: string,
): Promise<string> {
  const key = `${pkg}/${file}`;
  if (TYPES_CACHE[key]) return TYPES_CACHE[key];
  try {
    const res = await fetch(`https://unpkg.com/${pkg}/${file}`);
    if (res.ok) {
      const text = await res.text();
      TYPES_CACHE[key] = text;
      return text;
    }
  } catch {
    // silently ignore
  }
  return "";
}

async function tryFetchPackageTypes(pkgName: string, version: string): Promise<string | null> {
  // 1. Try @types/pkg directly
  const isScoped = pkgName.startsWith("@");
  const typesPkgName = isScoped
    ? `@types/${pkgName.slice(1).replace("/", "__")}`
    : `@types/${pkgName}`;

  const typesRes = await fetchTypeDefinitions(`${typesPkgName}@${version}`, "index.d.ts");
  if (typesRes) return typesRes;

  // 2. Try the package itself (it might have types bundled)
  try {
    const pkgJsonStr = await fetchTypeDefinitions(`${pkgName}@${version}`, "package.json");
    if (pkgJsonStr) {
      const pkgJson = JSON.parse(pkgJsonStr);
      const typesFile = pkgJson.types || pkgJson.typings || "index.d.ts";
      const pkgTypesRes = await fetchTypeDefinitions(`${pkgName}@${version}`, typesFile);
      if (pkgTypesRes) return pkgTypesRes;
    }
  } catch {
    // ignore
  }

  return null;
}

export async function installTypes(monaco: typeof Monaco) {
  const ts = monaco.typescript;

  const compilerOptions = {
    jsx: ts.JsxEmit.ReactJSX,
    jsxImportSource: "react",
    moduleResolution: ts.ModuleResolutionKind.NodeJs,
    allowSyntheticDefaultImports: true,
    esModuleInterop: true,
    target: ts.ScriptTarget.ESNext,
    module: ts.ModuleKind.ESNext,
    downlevelIteration: true,
    allowNonTsExtensions: true,
    allowImportingTsExtensions: true,
    resolveJsonModule: true,
    strict: false,
    noEmit: true,
    baseUrl: "file:///workspace",
    paths: {
      "*": ["*", "src/*"]
    }
  };

  ts.typescriptDefaults.setCompilerOptions(compilerOptions);
  ts.javascriptDefaults.setCompilerOptions(compilerOptions);

  ts.typescriptDefaults.setEagerModelSync(true);
  ts.javascriptDefaults.setEagerModelSync(true);

  ts.typescriptDefaults.setDiagnosticsOptions({
    noSemanticValidation: false,
    noSyntaxValidation: false,
  });
  ts.javascriptDefaults.setDiagnosticsOptions({
    noSemanticValidation: false,
    noSyntaxValidation: false,
  });

  // Parse package.json to find dependencies
  let deps: Record<string, string> = {};
  try {
    const pkgRaw = readFile("/package.json");
    if (pkgRaw) {
      deps = JSON.parse(pkgRaw).dependencies || {};
    }
  } catch {
    // ignore
  }

  // Common core types that are often implicitly needed for React
  const corePromises = [
    fetchTypeDefinitions("@types/react", "index.d.ts").then(t => ({ content: t, path: `file:///node_modules/@types/react/index.d.ts` })),
    fetchTypeDefinitions("@types/react-dom", "index.d.ts").then(t => ({ content: t, path: `file:///node_modules/@types/react-dom/index.d.ts` })),
    fetchTypeDefinitions("@types/react-dom", "client.d.ts").then(t => ({ content: t, path: `file:///node_modules/@types/react-dom/client.d.ts` })),
    fetchTypeDefinitions("@types/react", "global.d.ts").then(t => ({ content: t, path: `file:///node_modules/@types/react/global.d.ts` })),
    fetchTypeDefinitions("@types/react", "jsx-runtime.d.ts").then(t => ({ content: t, path: `file:///node_modules/@types/react/jsx-runtime.d.ts` })),
  ];

  const typePromises = Object.entries(deps).map(async ([pkgName, version]) => {
    // react/react-dom are handled by corePromises to ensure completeness of jsx types
    if (pkgName === "react" || pkgName === "react-dom") return null;

    const cleanVersion = version.replace(/^[^\d]/, ''); // remove ^ or ~
    const typesContent = await tryFetchPackageTypes(pkgName, cleanVersion);
    if (typesContent) {
      return {
        content: typesContent,
        path: `file:///node_modules/${pkgName}/index.d.ts`
      };
    }
    return null;
  });

  const allTypes = await Promise.all([...corePromises, ...typePromises]);

  for (const typeDef of allTypes) {
    if (typeDef && typeDef.content) {
      ts.typescriptDefaults.addExtraLib(typeDef.content, typeDef.path);
    }
  }
}

// ─── Cross-file DefinitionProvider (Cmd+Click) ───────────────────────────────

const EXTENSIONS = [".tsx", ".ts", ".jsx", ".js"];

/** Resolve a relative import specifier against the importing file's directory. */
function resolveImportPath(importerPath: string, specifier: string): string | null {
  // External packages — not in our virtual FS
  if (!specifier.startsWith(".") && !specifier.startsWith("/")) return null;

  // Compute the directory of the importer (strip workspace prefix)
  const dir = importerPath.substring(0, importerPath.lastIndexOf("/")) || "/";

  // Build absolute candidate path
  let candidate: string;
  if (specifier.startsWith("/")) {
    candidate = normalizePath(specifier);
  } else {
    candidate = normalizePath(dir + "/" + specifier);
  }

  // Exact match (with extension already given)
  if (!isDirectory(candidate) && exists(candidate)) return candidate;

  // Try appending known extensions
  for (const ext of EXTENSIONS) {
    const withExt = candidate + ext;
    if (exists(withExt) && !isDirectory(withExt)) return withExt;
  }

  // Index file inside a directory
  if (isDirectory(candidate)) {
    for (const ext of EXTENSIONS) {
      const index = candidate + "/index" + ext;
      if (exists(index)) return index;
    }
  }

  return null;
}

function normalizePath(path: string): string {
  const parts: string[] = [];
  for (const part of path.split("/")) {
    if (part === "..") parts.pop();
    else if (part && part !== ".") parts.push(part);
  }
  return "/" + parts.join("/");
}

/** Extract the import path string under the cursor, if any. */
function getImportSpecifierAtPosition(
  model: Monaco.editor.ITextModel,
  position: Monaco.Position,
): string | null {
  const line = model.getLineContent(position.lineNumber);
  const col = position.column;

  // Find all string literals in the line
  const stringRegex = /['"]([^'"]+)['"]/g;
  let m: RegExpExecArray | null;
  while ((m = stringRegex.exec(line)) !== null) {
    const startObj = m.index;
    const endObj = startObj + m[0].length;
    // If the cursor is inside this string literal
    if (col >= startObj + 1 && col <= endObj + 1) {
      // Return the inner string
      return m[1];
    }
  }

  return null;
}

/**
 * Register a DefinitionProvider that handles Cmd+Click on import paths,
 * navigating to the target file's Monaco model.
 *
 * Call this once after the Monaco instance is available.
 */
export function registerImportDefinitionProvider(monaco: typeof Monaco) {
  const provider: Monaco.languages.DefinitionProvider = {
    provideDefinition(
      model: Monaco.editor.ITextModel,
      position: Monaco.Position,
    ): Monaco.languages.Definition | null {
      console.log("provideDefinition", model, position);
      // Only handle workspace files
      const uriPath = model.uri.path; // e.g. /workspace/App.tsx
      if (!uriPath.startsWith("/workspace/")) return null;

      const fsPath = uriPath.replace("/workspace", ""); // e.g. /App.tsx


      const specifier = getImportSpecifierAtPosition(model, position);

      console.log("specifier", specifier);
      if (!specifier) return null;

      const resolvedFsPath = resolveImportPath(fsPath, specifier);

      console.log("resolvedFsPath", resolvedFsPath);
      if (!resolvedFsPath) return null;

      const targetUri = monaco.Uri.parse(
        `file:///workspace${resolvedFsPath}`,
      );
      const targetModel = monaco.editor.getModel(targetUri);
      if (!targetModel) return null;

      return {
        uri: targetUri,
        range: new monaco.Range(1, 1, 1, 1),
      };
    },
  };

  monaco.languages.registerDefinitionProvider("typescript", provider);
  monaco.languages.registerDefinitionProvider("javascript", provider);
}
