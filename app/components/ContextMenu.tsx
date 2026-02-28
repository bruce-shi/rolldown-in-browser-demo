import React from "react";

interface ContextMenuProps {
  contextMenu: { path: string; x: number; y: number } | null;
  openFile: (path: string) => void;
  startRename: (path: string) => void;
  deleteFile: (path: string) => void;
}

export function ContextMenu({
  contextMenu,
  openFile,
  startRename,
  deleteFile,
}: ContextMenuProps) {
  if (!contextMenu) return null;

  return (
    <div
      className="context-menu"
      style={{ top: contextMenu.y, left: contextMenu.x }}
      onClick={(e) => e.stopPropagation()}
    >
      <button className="ctx-item" onClick={() => openFile(contextMenu.path)}>
        Open
      </button>
      <button
        className="ctx-item"
        onClick={() => startRename(contextMenu.path)}
      >
        Rename
      </button>
      <div className="ctx-separator" />
      <button
        className="ctx-item ctx-danger"
        onClick={() => deleteFile(contextMenu.path)}
      >
        Delete
      </button>
    </div>
  );
}
