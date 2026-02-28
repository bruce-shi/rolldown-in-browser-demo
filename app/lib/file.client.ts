export function getLanguage(path: string): string {
  if (path.endsWith(".tsx") || path.endsWith(".ts")) return "typescript";
  if (path.endsWith(".jsx") || path.endsWith(".js")) return "javascript";
  if (path.endsWith(".css")) return "css";
  if (path.endsWith(".json")) return "json";
  if (path.endsWith(".html")) return "html";
  return "plaintext";
}

export function getFileIcon(path: string): string {
  if (path.endsWith(".tsx")) return "⚛";
  if (path.endsWith(".ts")) return "𝑇";
  if (path.endsWith(".jsx")) return "⚛";
  if (path.endsWith(".js")) return "𝐽";
  if (path.endsWith(".css")) return "🎨";
  if (path.endsWith(".json")) return "{}";
  if (path.endsWith(".html")) return "🌐";
  return "📄";
}

export function basename(path: string): string {
  return path.split("/").filter(Boolean).pop() ?? path;
}

export function dirname(path: string): string {
  const parts = path.split("/").filter(Boolean);
  parts.pop();
  return parts.length === 0 ? "/" : "/" + parts.join("/");
}

export function sortFiles(paths: string[]): string[] {
  return [...paths].sort((a, b) => a.localeCompare(b));
}

// ─── Tree types ───────────────────────────────────────────────────────────────

export interface FileTreeNode {
  name: string;
  path: string;
  isDir: boolean;
  children?: FileTreeNode[];
}

/**
 * Build a hierarchical tree from a flat list of paths.
 * Paths ending in "/" are treated as explicit directories (supports empty folders).
 * Folders are sorted before files at each level.
 */
export function buildFileTree(paths: string[]): FileTreeNode[] {
  const root: FileTreeNode = { name: "", path: "/", isDir: true, children: [] };

  for (const rawPath of paths) {
    const isDir = rawPath.endsWith("/");
    const filePath = isDir ? rawPath.slice(0, -1) : rawPath; // strip trailing slash

    const parts = filePath.split("/").filter(Boolean);
    let node = root;
    for (let i = 0; i < parts.length; i++) {
      const name = parts[i];
      const isLast = i === parts.length - 1;
      const currentPath = "/" + parts.slice(0, i + 1).join("/");
      let child = node.children!.find((c) => c.name === name);
      if (!child) {
        child = {
          name,
          path: currentPath,
          isDir: !isLast || isDir,
          children: (!isLast || isDir) ? [] : undefined,
        };
        node.children!.push(child);
      } else if (isLast && isDir && !child.isDir) {
        // Promote to directory if we learn it's actually a dir
        child.isDir = true;
        child.children = child.children ?? [];
      }
      node = child as FileTreeNode & { children: FileTreeNode[] };
    }
  }

  // Sort: folders first, then alphabetical within each group
  function sortNodes(nodes: FileTreeNode[]): FileTreeNode[] {
    nodes.sort((a, b) => {
      if (a.isDir !== b.isDir) return a.isDir ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
    for (const n of nodes) {
      if (n.children) sortNodes(n.children);
    }
    return nodes;
  }

  return sortNodes(root.children!);
}
