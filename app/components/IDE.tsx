import React, { useEffect } from "react";
import Editor from "@monaco-editor/react";
import { ActivityBar } from "./ActivityBar";
import { StatusBar } from "./StatusBar";
import { EditorTabs } from "./EditorTabs";
import { PreviewPane } from "./PreviewPane";
import { FileTree } from "./FileTree";
import { useIDE } from "../contexts/IDEContext";
import { getLanguage, basename } from "../utils/file.client";
import { readFile } from "../lib/virtual-fs.client";

export function IDE() {
  const ide = useIDE();

  const {
    filePaths,
    activeFile,
    setActiveFile,
    openTabs,
    setOpenTabs,
    previewHtml,
    setPreviewHtml,
    isBuilding,
    setIsBuilding,
    buildError,
    setBuildError,
    buildTime,
    setBuildTime,
    isReady,
    setIsReady,
    sidebarWidth,
    setSidebarWidth,
    isRenaming,
    setIsRenaming,
    renameValue,
    setRenameValue,
    typesInstalled,
    setTypesInstalled,
    creatingIn,
    setCreatingIn,
    creatingType,
    setCreatingType,
    newName,
    setNewName,
    newNameInputRef,
    debounceTimer,
    monacoRef,
    editorRef,
    sidebarDragRef,
    runBuild,
    handleEditorChange,
    handleBeforeMount,
    handleMount,
    openFile,
    closeTab,
    startCreate,
    commitCreate,
    handleDelete,
    startRename,
    commitRename,
    startSidebarDrag,
  } = ide;

  useEffect(() => {
    if (creatingIn !== null)
      setTimeout(() => newNameInputRef.current?.focus(), 30);
  }, [creatingIn]);

  return (
    <div className="vsc-root" onClick={() => setCreatingIn(null)}>
      <ActivityBar />

      <div className="vsc-sidebar" style={{ width: sidebarWidth }}>
        <div className="sidebar-section-header">
          <span className="sidebar-section-title">EXPLORER</span>
          <div className="sidebar-actions">
            <button
              className="sidebar-icon-btn"
              title="New File"
              onClick={(e) => {
                e.stopPropagation();
                startCreate("/", "file");
              }}
            >
              {/* New file icon */}
              <svg
                width="14"
                height="14"
                viewBox="0 0 16 16"
                fill="currentColor"
              >
                <path d="M9 2H3.5A1.5 1.5 0 002 3.5v9A1.5 1.5 0 003.5 14H13a1.5 1.5 0 001.5-1.5V7l-5-5zm.5 1.5L13 7H9.5V3.5zM8 10h1.5v1.5h1V10H12V9h-1.5V7.5h-1V9H8v1z" />
              </svg>
            </button>
            <button
              className="sidebar-icon-btn"
              title="New Folder"
              onClick={(e) => {
                e.stopPropagation();
                startCreate("/", "folder");
              }}
            >
              {/* New folder icon */}
              <svg
                width="14"
                height="14"
                viewBox="0 0 16 16"
                fill="currentColor"
              >
                <path d="M14.5 3H7.707l-2-2H1.5A1.5 1.5 0 000 2.5v11A1.5 1.5 0 001.5 15h13a1.5 1.5 0 001.5-1.5v-9A1.5 1.5 0 0014.5 3zM8 10.5V9h1.5V7.5h1V9H12v1h-1.5v1.5h-1V10H8z" />
              </svg>
            </button>
          </div>
        </div>

        <div className="sidebar-project-header">
          <span className="project-icon">⚡</span>
          <span className="project-name">playground</span>
        </div>

        {/* Inline creation input (root level) */}
        {creatingIn !== null && (
          <div
            className="file-tree-item new-file-item"
            onClick={(e) => e.stopPropagation()}
          >
            <span className="file-item-icon">
              {creatingType === "folder" ? "📁" : "📄"}
            </span>
            <input
              ref={newNameInputRef}
              className="inline-input"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") commitCreate();
                if (e.key === "Escape") setCreatingIn(null);
              }}
              onBlur={commitCreate}
              placeholder={
                creatingType === "folder" ? "folder-name" : "filename.tsx"
              }
            />
          </div>
        )}

        <FileTree
          filePaths={filePaths}
          activeFile={activeFile}
          onOpenFile={openFile}
          onDelete={handleDelete}
          onStartRename={startRename}
          onCreateFile={(parentDir) => startCreate(parentDir, "file")}
          onCreateFolder={(parentDir) => startCreate(parentDir, "folder")}
          renamingPath={isRenaming}
          renameValue={renameValue}
          onRenameChange={setRenameValue}
          onRenameCommit={commitRename}
          onRenameCancel={() => setIsRenaming(null)}
        />

        <div className="sidebar-drag-handle" onMouseDown={startSidebarDrag} />
      </div>

      <div className="vsc-editor-area">
        <EditorTabs
          openTabs={openTabs}
          activeFile={activeFile}
          setActiveFile={setActiveFile}
          closeTab={closeTab}
          runBuild={runBuild}
          isBuilding={isBuilding}
          buildError={buildError}
          buildTime={buildTime}
        />

        <div className="editor-preview-split">
          <div className="editor-pane">
            {openTabs.length === 0 ? (
              <div className="empty-editor">
                <p>Open a file from the sidebar</p>
              </div>
            ) : isReady ? (
              <Editor
                height="100%"
                language={getLanguage(activeFile)}
                value={readFile(activeFile)}
                theme="vs-dark"
                beforeMount={handleBeforeMount}
                onMount={handleMount}
                onChange={handleEditorChange}
                path={`file:///workspace${activeFile}`}
                keepCurrentModel={true}
                options={{
                  fontSize: 14,
                  lineHeight: 22,
                  minimap: { enabled: false },
                  scrollBeyondLastLine: false,
                  fontFamily:
                    '"JetBrains Mono","Fira Code","Cascadia Code",monospace',
                  fontLigatures: true,
                  padding: { top: 12, bottom: 12 },
                  smoothScrolling: true,
                  cursorBlinking: "phase",
                  renderLineHighlight: "gutter",
                  bracketPairColorization: { enabled: true },
                  tabSize: 2,
                  insertSpaces: true,
                  wordWrap: "on",
                  suggestOnTriggerCharacters: true,
                  quickSuggestions: {
                    other: true,
                    comments: false,
                    strings: false,
                  },
                  parameterHints: { enabled: true },
                  autoClosingBrackets: "always",
                  autoClosingQuotes: "always",
                  formatOnPaste: true,
                  formatOnType: true,
                  scrollbar: { useShadows: false, verticalScrollbarSize: 8 },
                }}
              />
            ) : null}
          </div>

          <div className="pane-divider" />

          <PreviewPane
            previewHtml={previewHtml}
            isBuilding={isBuilding}
            buildError={buildError}
            onRefresh={runBuild}
          />
        </div>

        <StatusBar activeFile={activeFile} typesInstalled={typesInstalled} />
      </div>
    </div>
  );
}
