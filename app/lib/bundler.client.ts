import { rolldown } from "@rolldown/browser";
import { vfs, getAllFilePaths } from "./virtual-fs.client";

// ─── CDN resolution for React dependencies ────────────────────────────────────

const CDN_BASE = "https://esm.sh";

const KNOWN_PACKAGES: Record<string, string> = {
  react: `${CDN_BASE}/react@19`,
  "react-dom": `${CDN_BASE}/react-dom@19`,
  "react-dom/client": `${CDN_BASE}/react-dom@19/client`,
  "react/jsx-runtime": `${CDN_BASE}/react@19/jsx-runtime`,
  "react/jsx-dev-runtime": `${CDN_BASE}/react@19/jsx-dev-runtime`,
};

// ─── HTML shell for the preview iframe ───────────────────────────────────────

function buildPreviewHtml(bundledCode: string): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Preview</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body { font-family: system-ui, sans-serif; }
  </style>
</head>
<body>
  <div id="root"></div>
  <script type="importmap">
  {
    "imports": {
      "react": "${CDN_BASE}/react@19",
      "react-dom": "${CDN_BASE}/react-dom@19",
      "react-dom/client": "${CDN_BASE}/react-dom@19/client",
      "react/jsx-runtime": "${CDN_BASE}/react@19/jsx-runtime",
      "react/jsx-dev-runtime": "${CDN_BASE}/react@19/jsx-dev-runtime"
    }
  }
  </script>
  <script type="module">
${bundledCode}
  </script>
</body>
</html>`;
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
    const build = await rolldown({
      input: { index: "/index.tsx" },
      platform: "browser",
      resolve: {
        extensions: [".tsx", ".ts", ".jsx", ".js"],
      },

      plugins: [
        {
          name: "virtual-fs",
          resolveId(source, importer) {
            // External CDN packages
            if (KNOWN_PACKAGES[source]) {
              return { id: KNOWN_PACKAGES[source], external: true };
            }
            // Any other bare specifier → CDN
            if (!source.startsWith(".") && !source.startsWith("/")) {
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
