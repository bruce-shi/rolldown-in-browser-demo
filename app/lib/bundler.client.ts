import { rolldown } from "@rolldown/browser";
import { vfs, getAllFilePaths } from "./virtual-fs.client";

// ─── CDN resolution for React dependencies ────────────────────────────────────

const CDN_BASE = "https://esm.sh";

interface PackageJson {
  dependencies?: Record<string, string>;
}

function getDependencies(): Record<string, string> {
  try {
    const pkgRaw = vfs.readFileSync("/package.json", "utf8") as string;
    const pkg: PackageJson = JSON.parse(pkgRaw);
    return pkg.dependencies || {};
  } catch {
    return {};
  }
}

// ─── HTML shell for the preview iframe ───────────────────────────────────────

function buildPreviewHtml(bundledCode: string): string {
  let htmlShell = "";
  try {
    htmlShell = vfs.readFileSync("/index.html", "utf8") as string;
  } catch {
    htmlShell = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Preview</title>
</head>
<body>
  <div id="root"></div>
</body>
</html>`;
  }

  const deps = getDependencies();
  const imports: Record<string, string> = {};

  for (const [pkg, version] of Object.entries(deps)) {
    // Basic mapping: "react" -> "https://esm.sh/react@^19.0.0"
    imports[pkg] = `${CDN_BASE}/${pkg}@${version}`;

    // special alias handling for react rendering
    if (pkg === "react") {
      imports["react/jsx-runtime"] = `${CDN_BASE}/react@${version}/jsx-runtime`;
      imports["react/jsx-dev-runtime"] = `${CDN_BASE}/react@${version}/jsx-dev-runtime`;
    }
    if (pkg === "react-dom") {
      imports["react-dom/client"] = `${CDN_BASE}/react-dom@${version}/client`;
    }
  }

  const importMapScript = `
  <script type="importmap">
  ${JSON.stringify({ imports }, null, 2)}
  </script>
  `;

  const moduleScript = `
  <script type="module">
${bundledCode}
  </script>
  `;

  // Inject before </head> for import map
  if (htmlShell.includes("</head>")) {
    htmlShell = htmlShell.replace("</head>", `${importMapScript}</head>`);
  } else {
    // fallback
    htmlShell = importMapScript + htmlShell;
  }

  // Inject before </body> for code
  if (htmlShell.includes("</body>")) {
    htmlShell = htmlShell.replace("</body>", `${moduleScript}</body>`);
  } else {
    htmlShell += moduleScript;
  }

  return htmlShell;
}

// ─── Bundle result ────────────────────────────────────────────────────────────

export interface BundleResult {
  html: string;
  code: string;
  error?: string;
}

// ─── Path utilities (no Node.js deps) ────────────────────────────────────────

function resolvePath(from: string, to: string): string {
  if (to.startsWith("/")) return normalizePath(to);
  const base = from.includes("/") ? from.substring(0, from.lastIndexOf("/")) : "";
  return normalizePath(`${base}/${to}`);
}

function normalizePath(path: string): string {
  const parts: string[] = [];
  for (const part of path.split("/")) {
    if (part === "..") parts.pop();
    else if (part && part !== ".") parts.push(part);
  }
  return "/" + parts.join("/");
}

function addExtensionIfNeeded(path: string): string | undefined {
  try {
    const stat = vfs.statSync(path);
    if (!stat.isDirectory()) return path;
  } catch {
    // not found — try with extensions
  }

  const exts = [".tsx", ".ts", ".jsx", ".js"];
  for (const ext of exts) {
    try {
      const stat = vfs.statSync(path + ext);
      if (!stat.isDirectory()) return path + ext;
    } catch {
      // try next
    }
  }

  // Index file in a directory
  for (const ext of exts) {
    try {
      const stat = vfs.statSync(path + "/index" + ext);
      if (!stat.isDirectory()) return path + "/index" + ext;
    } catch {
      // try next
    }
  }

  return undefined;
}

// ─── Bundler ──────────────────────────────────────────────────────────────────

/**
 * Bundle the virtual filesystem using @rolldown/browser.
 * Reads file content directly from the memfs volume.
 */
export async function bundle(): Promise<BundleResult> {
  try {
    let entry = "/src/index.tsx";

    // 1. Try to parse from index.html first
    try {
      const htmlContent = vfs.readFileSync("/index.html", "utf8") as string;
      const scriptMatch = htmlContent.match(/<script\s+[^>]*type=["']module["'][^>]*src=["']([^"']+)["'][^>]*>/i);
      if (scriptMatch && scriptMatch[1]) {
        let parsedSrc = scriptMatch[1];
        // Ensure it starts with / for virtual fs absolute paths
        if (parsedSrc.startsWith("./")) {
          parsedSrc = parsedSrc.slice(1);
        } else if (!parsedSrc.startsWith("/")) {
          parsedSrc = "/" + parsedSrc;
        }

        try {
          const stat = vfs.statSync(parsedSrc) as { isDirectory(): boolean };
          if (!stat.isDirectory()) {
            entry = parsedSrc;
          }
        } catch {
          // the matched src doesn't exist, we'll fall through to fallbacks
        }
      }
    } catch {
      // index.html not found, ignore
    }

    // 2. Fallback if index.html didn't specify a valid entry
    const entryExists = (() => {
      try {
        const stat = vfs.statSync(entry) as { isDirectory(): boolean };
        return !stat.isDirectory();
      } catch {
        return false;
      }
    })();

    if (!entryExists) {
      const possibleEntries = [
        "/src/index.tsx", "/src/index.ts", "/src/main.tsx", "/src/main.ts",
        "/index.tsx", "/index.ts", "/index.jsx", "/index.js",
        "/main.tsx", "/main.ts", "/main.jsx", "/main.js"
      ];
      for (const p of possibleEntries) {
        try {
          const stat = vfs.statSync(p) as { isDirectory(): boolean };
          if (!stat.isDirectory()) {
            entry = p;
            break;
          }
        } catch {
          // ignore
        }
      }
    }

    const build = await rolldown({
      input: { index: entry },
      platform: "browser",
      resolve: {
        extensions: [".tsx", ".ts", ".jsx", ".js"],
      },

      plugins: [
        {
          name: "virtual-fs",
          resolveId(source, importer) {
            const deps = getDependencies();

            // Is it a direct dependency from package.json?
            if (deps[source]) {
              return { id: `${CDN_BASE}/${source}@${deps[source]}`, external: true };
            }
            // Sub-paths like react-dom/client
            if (source.startsWith("react-dom/client") && deps["react-dom"]) {
              return { id: `${CDN_BASE}/react-dom@${deps["react-dom"]}/client`, external: true };
            }

            // Any other bare specifier → CDN
            // Try attempting to extract a matching package name for version resolution
            if (!source.startsWith(".") && !source.startsWith("/") && !source.startsWith("http")) {
              const parts = source.split("/");
              const pkgName = source.startsWith("@") ? parts[0] + "/" + parts[1] : parts[0];
              const version = deps[pkgName];
              if (version) {
                return { id: `${CDN_BASE}/${source.replace(pkgName, pkgName + "@" + version)}`, external: true };
              }
              return { id: `${CDN_BASE}/${source}`, external: true };
            }

            // Resolve relative/absolute paths within our virtual FS
            const resolved = importer
              ? resolvePath(importer, source)
              : normalizePath(source);

            const final = addExtensionIfNeeded(resolved);
            if (final) return final;

            return resolved; // let rolldown report if not found
          },
          load(id) {
            try {
              const content = vfs.readFileSync(id, { encoding: "utf8" }) as string;
              return { code: content };
            } catch {
              return undefined;
            }
          },
        },
      ],
    });

    const output = await build.generate({
      format: "esm",
    });

    await build.close();

    let code = "";
    for (const chunk of output.output) {
      if (chunk.type === "chunk") {
        code += chunk.code + "\n";
      }
    }

    return { code, html: buildPreviewHtml(code) };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      code: "",
      html: buildErrorHtml(message),
      error: message,
    };
  }
}

function buildErrorHtml(message: string): string {
  const escaped = message
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
  return `<!DOCTYPE html><html><body style="font-family:monospace;background:#120a0a;color:#f87171;padding:1.5rem;"><h2 style="margin-bottom:0.75rem;">⚠ Build Error</h2><pre style="white-space:pre-wrap;line-height:1.6;">${escaped}</pre></body></html>`;
}

// Keep for consumers that still want a snapshot of all paths
export { getAllFilePaths };
