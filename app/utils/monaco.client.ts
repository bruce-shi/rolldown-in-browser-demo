import type * as Monaco from "monaco-editor";
import { exists, isDirectory } from "../lib/virtual-fs.client";

const REACT_TYPES_CACHE: Record<string, string> = {};

async function fetchTypeDefinitions(
  pkg: string,
  file: string,
): Promise<string> {
  const key = `${pkg}/${file}`;
  if (REACT_TYPES_CACHE[key]) return REACT_TYPES_CACHE[key];
  try {
    const res = await fetch(`https://unpkg.com/${pkg}/${file}`);
    if (res.ok) {
      const text = await res.text();
      REACT_TYPES_CACHE[key] = text;
      return text;
    }
  } catch {
    // silently ignore
  }
  return "";
}

export async function installReactTypes(monaco: typeof Monaco) {
  const ts = monaco.typescript;

  const compilerOptions = {
    jsx: ts.JsxEmit.ReactJSX,
    jsxImportSource: "react",
    moduleResolution: ts.ModuleResolutionKind.NodeJs,
    allowSyntheticDefaultImports: true,
    esModuleInterop: true,
    target: ts.ScriptTarget.ESNext,
    downlevelIteration: true,
    allowNonTsExtensions: true,
    strict: false,
    noEmit: true,
  };

  ts.typescriptDefaults.setCompilerOptions(compilerOptions);
  ts.javascriptDefaults.setCompilerOptions(compilerOptions);

  ts.typescriptDefaults.setDiagnosticsOptions({
    noSemanticValidation: false,
    noSyntaxValidation: false,
  });
  ts.javascriptDefaults.setDiagnosticsOptions({
    noSemanticValidation: false,
    noSyntaxValidation: false,
  });

  // Fetch core React types
  const [reactIndex, reactDom, reactDomClient, cssType, globalThis] =
    await Promise.all([
      fetchTypeDefinitions("@types/react@19", "index.d.ts"),
      fetchTypeDefinitions("@types/react-dom@19", "index.d.ts"),
      fetchTypeDefinitions("@types/react-dom@19", "client.d.ts"),
      fetchTypeDefinitions("@types/react@19", "global.d.ts"),
      fetchTypeDefinitions("@types/react@19", "jsx-runtime.d.ts"),
    ]);

  if (reactIndex) {
    ts.typescriptDefaults.addExtraLib(
      reactIndex,
      `file:///node_modules/@types/react/index.d.ts`,
    );
  }
  if (reactDom) {
    ts.typescriptDefaults.addExtraLib(
      reactDom,
      `file:///node_modules/@types/react-dom/index.d.ts`,
    );
  }
  if (reactDomClient) {
    ts.typescriptDefaults.addExtraLib(
      reactDomClient,
      `file:///node_modules/@types/react-dom/client.d.ts`,
    );
  }
  if (cssType) {
    ts.typescriptDefaults.addExtraLib(
      cssType,
      `file:///node_modules/@types/react/global.d.ts`,
    );
  }
  if (globalThis) {
    ts.typescriptDefaults.addExtraLib(
      globalThis,
      `file:///node_modules/@types/react/jsx-runtime.d.ts`,
    );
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

  // Match static imports: import ... from '...' and re-exports
  const importRe = /from\s+['"]([^'"]+)['"]/g;
  let m: RegExpExecArray | null;
  while ((m = importRe.exec(line)) !== null) {
    const start = m.index + m[0].indexOf(m[1]);
    const end = start + m[1].length;
    if (position.column >= start + 1 && position.column <= end + 1) {
      return m[1];
    }
  }

  // Also match dynamic import() and require()
  const dynamicRe = /(?:import|require)\s*\(\s*['"]([^'"]+)['"]\s*\)/g;
  while ((m = dynamicRe.exec(line)) !== null) {
    const start = m.index + m[0].indexOf(m[1]);
    const end = start + m[1].length;
    if (position.column >= start + 1 && position.column <= end + 1) {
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
