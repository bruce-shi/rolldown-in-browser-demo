import React, { useState, useRef, useEffect } from "react";
import {
  getFileIcon,
  buildFileTree,
  type FileTreeNode,
} from "../utils/file.client";

// ─── Types ────────────────────────────────────────────────────────────────────

interface ContextMenuState {
  path: string;
  isDir: boolean;
  x: number;
  y: number;
}

interface FileTreeProps {
  /** All file paths in the virtual FS */
  filePaths: string[];
  activeFile: string;
  onOpenFile: (path: string) => void;
  onDelete: (path: string, isDir: boolean) => void;
  onStartRename: (path: string) => void;
  onCreateFile: (parentDir: string) => void;
  onCreateFolder: (parentDir: string) => void;
  renamingPath: string | null;
  renameValue: string;
  onRenameChange: (v: string) => void;
  onRenameCommit: (oldPath: string) => void;
  onRenameCancel: () => void;
}

// ─── FileTree (root) ──────────────────────────────────────────────────────────

export function FileTree({
  filePaths,
  activeFile,
  onOpenFile,
  onDelete,
  onStartRename,
  onCreateFile,
  onCreateFolder,
  renamingPath,
  renameValue,
  onRenameChange,
  onRenameCommit,
  onRenameCancel,
}: FileTreeProps) {
  const [openDirs, setOpenDirs] = useState<Set<string>>(() => new Set(["/"]));
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);

  // Auto-expand parent dirs of the active file
  useEffect(() => {
    const parts = activeFile.split("/").filter(Boolean);
    const parents = new Set<string>(["/"]);
    for (let i = 1; i < parts.length; i++) {
      parents.add("/" + parts.slice(0, i).join("/"));
    }
    setOpenDirs((prev) => new Set([...prev, ...parents]));
  }, [activeFile]);

  // Close context menu on outside click
  useEffect(() => {
    if (!contextMenu) return;
    const handler = (e: MouseEvent) => {
      setContextMenu(null);
      e.stopPropagation();
    };
    window.addEventListener("click", handler);
    return () => window.removeEventListener("click", handler);
  }, [contextMenu]);

  function toggleDir(path: string) {
    setOpenDirs((prev) => {
      const next = new Set(prev);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  }

  const tree = buildFileTree(filePaths);

  return (
    <div className="file-tree">
      {tree.map((node) => (
        <TreeNode
          key={node.path}
          node={node}
          depth={0}
          openDirs={openDirs}
          activeFile={activeFile}
          renamingPath={renamingPath}
          renameValue={renameValue}
          onToggleDir={toggleDir}
          onOpenFile={onOpenFile}
          onRenameChange={onRenameChange}
          onRenameCommit={onRenameCommit}
          onRenameCancel={onRenameCancel}
          onContextMenu={(path, isDir, x, y) =>
            setContextMenu({ path, isDir, x, y })
          }
        />
      ))}

      {contextMenu && (
        <div
          className="context-menu"
          style={{ top: contextMenu.y, left: contextMenu.x }}
          onClick={(e) => e.stopPropagation()}
        >
          {contextMenu.isDir ? (
            <>
              <button
                className="ctx-item"
                onClick={() => {
                  onCreateFile(contextMenu.path);
                  setContextMenu(null);
                }}
              >
                New File
              </button>
              <button
                className="ctx-item"
                onClick={() => {
                  onCreateFolder(contextMenu.path);
                  setContextMenu(null);
                }}
              >
                New Folder
              </button>
              <div className="ctx-separator" />
            </>
          ) : null}
          <button
            className="ctx-item"
            onClick={() => {
              onStartRename(contextMenu.path);
              setContextMenu(null);
            }}
          >
            Rename
          </button>
          <button
            className="ctx-item ctx-danger"
            onClick={() => {
              onDelete(contextMenu.path, contextMenu.isDir);
              setContextMenu(null);
            }}
          >
            Delete
          </button>
        </div>
      )}
    </div>
  );
}

// ─── TreeNode (recursive) ─────────────────────────────────────────────────────

interface TreeNodeProps {
  node: FileTreeNode;
  depth: number;
  openDirs: Set<string>;
  activeFile: string;
  renamingPath: string | null;
  renameValue: string;
  onToggleDir: (path: string) => void;
  onOpenFile: (path: string) => void;
  onRenameChange: (v: string) => void;
  onRenameCommit: (oldPath: string) => void;
  onRenameCancel: () => void;
  onContextMenu: (path: string, isDir: boolean, x: number, y: number) => void;
}

function TreeNode({
  node,
  depth,
  openDirs,
  activeFile,
  renamingPath,
  renameValue,
  onToggleDir,
  onOpenFile,
  onRenameChange,
  onRenameCommit,
  onRenameCancel,
  onContextMenu,
}: TreeNodeProps) {
  const renameRef = useRef<HTMLInputElement>(null);
  const isOpen = openDirs.has(node.path);
  const indent = depth * 16 + 8; // px

  useEffect(() => {
    if (renamingPath === node.path) {
      setTimeout(() => renameRef.current?.select(), 30);
    }
  }, [renamingPath, node.path]);

  if (node.isDir) {
    return (
      <>
        <div
          className="file-tree-item folder-node"
          style={{ paddingLeft: indent }}
          onClick={() => onToggleDir(node.path)}
          onContextMenu={(e) => {
            e.preventDefault();
            e.stopPropagation();
            onContextMenu(node.path, true, e.clientX, e.clientY);
          }}
        >
          <span className={`folder-chevron ${isOpen ? "open" : ""}`}>▶</span>
          <span className="file-item-icon">{isOpen ? "📂" : "📁"}</span>
          {renamingPath === node.path ? (
            <input
              ref={renameRef}
              className="inline-input"
              value={renameValue}
              onChange={(e) => onRenameChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") onRenameCommit(node.path);
                if (e.key === "Escape") onRenameCancel();
              }}
              onBlur={() => onRenameCommit(node.path)}
              onClick={(e) => e.stopPropagation()}
            />
          ) : (
            <span className="file-item-name">{node.name}</span>
          )}
        </div>

        {isOpen && node.children && (
          <>
            {node.children.map((child) => (
              <TreeNode
                key={child.path}
                node={child}
                depth={depth + 1}
                openDirs={openDirs}
                activeFile={activeFile}
                renamingPath={renamingPath}
                renameValue={renameValue}
                onToggleDir={onToggleDir}
                onOpenFile={onOpenFile}
                onRenameChange={onRenameChange}
                onRenameCommit={onRenameCommit}
                onRenameCancel={onRenameCancel}
                onContextMenu={onContextMenu}
              />
            ))}
          </>
        )}
      </>
    );
  }

  // File node
  return (
    <div
      className={`file-tree-item ${activeFile === node.path ? "file-active" : ""}`}
      style={{ paddingLeft: indent + 18 }} // extra for no-chevron alignment
      onClick={() => onOpenFile(node.path)}
      onContextMenu={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onContextMenu(node.path, false, e.clientX, e.clientY);
      }}
    >
      <span className="file-item-icon">{getFileIcon(node.path)}</span>
      {renamingPath === node.path ? (
        <input
          ref={renameRef}
          className="inline-input"
          value={renameValue}
          onChange={(e) => onRenameChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") onRenameCommit(node.path);
            if (e.key === "Escape") onRenameCancel();
          }}
          onBlur={() => onRenameCommit(node.path)}
          onClick={(e) => e.stopPropagation()}
        />
      ) : (
        <span className="file-item-name">{node.name}</span>
      )}
    </div>
  );
}
