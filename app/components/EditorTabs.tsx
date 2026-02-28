import React from "react";
import { getFileIcon, basename } from "../utils/file.client";

interface EditorTabsProps {
  openTabs: string[];
  activeFile: string;
  setActiveFile: (path: string) => void;
  closeTab: (path: string, e: React.MouseEvent) => void;
  runBuild: () => void;
  isBuilding: boolean;
  buildError: string | null;
  buildTime: number | null;
}

export function EditorTabs({
  openTabs,
  activeFile,
  setActiveFile,
  closeTab,
  runBuild,
  isBuilding,
  buildError,
  buildTime,
}: EditorTabsProps) {
  return (
    <div className="editor-tabs">
      {openTabs.map((tab) => (
        <div
          key={tab}
          className={`editor-tab ${activeFile === tab ? "tab-active" : ""}`}
          onClick={() => setActiveFile(tab)}
        >
          <span className="tab-file-icon">{getFileIcon(tab)}</span>
          <span className="tab-file-name">{basename(tab)}</span>
          <button
            className="tab-close-btn"
            onClick={(e) => closeTab(tab, e)}
            title="Close"
          >
            ×
          </button>
        </div>
      ))}
      <div className="tab-spacer" />
      <div className="editor-toolbar-right">
        <button
          className="build-btn"
          onClick={runBuild}
          disabled={isBuilding}
          id="build-button"
        >
          {isBuilding ? (
            <>
              <span className="spinner" /> Building…
            </>
          ) : (
            <>▶ Run</>
          )}
        </button>
        <div className="build-status">
          {isBuilding && <span className="status-dot building" />}
          {!isBuilding && buildError && (
            <span className="status-dot error" title={buildError} />
          )}
          {!isBuilding && !buildError && buildTime !== null && (
            <span className="status-ok">✓ {buildTime}ms</span>
          )}
        </div>
      </div>
    </div>
  );
}
