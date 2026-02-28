import React, {
  createContext,
  useContext,
  useState,
  useCallback,
  useRef,
  useEffect,
  useSyncExternalStore,
} from "react";
import type * as Monaco from "monaco-editor";
import { bundle } from "../lib/bundler.client";
import {
  getAllFilePaths,
  getOnlyFilePaths,
  onFsChange,
  writeFile,
  readFile,
  deleteFile,
  deleteDir,
  rename,
  mkdir,
  isDirectory,
} from "../lib/virtual-fs.client";
import { getLanguage, basename, dirname } from "../utils/file.client";
import {
  installReactTypes,
  registerImportDefinitionProvider,
} from "../utils/monaco.client";
import type { BeforeMount, OnMount } from "@monaco-editor/react";

const DEBOUNCE_MS = 800;

function useFilePaths() {
  return useSyncExternalStore(onFsChange, getAllFilePaths, getAllFilePaths);
}

export function useIDEState() {
  const filePaths = useFilePaths();

  const [activeFile, setActiveFile] = useState("/App.tsx");
  const [openTabs, setOpenTabs] = useState<string[]>([
    "/App.tsx",
    "/index.tsx",
  ]);
  const [previewHtml, setPreviewHtml] = useState("");
  const [isBuilding, setIsBuilding] = useState(false);
  const [buildError, setBuildError] = useState<string | null>(null);
  const [buildTime, setBuildTime] = useState<number | null>(null);
  const [isReady, setIsReady] = useState(false);
  const [sidebarWidth, setSidebarWidth] = useState(220);
  const [isRenaming, setIsRenaming] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [typesInstalled, setTypesInstalled] = useState(false);

  // New file / folder creation state
  const [creatingIn, setCreatingIn] = useState<string | null>(null); // parent dir path
  const [creatingType, setCreatingType] = useState<"file" | "folder">("file");
  const [newName, setNewName] = useState("");
  const newNameInputRef = useRef<HTMLInputElement>(null);

  // Pane divider state
  const [editorFlex, setEditorFlex] = useState(55);
  const paneDragRef = useRef<{
    startX: number;
    startFlex: number;
    containerWidth: number;
  } | null>(null);

  const debounceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const monacoRef = useRef<typeof Monaco | null>(null);
  const editorRef = useRef<Monaco.editor.IStandaloneCodeEditor | null>(null);
  const sidebarDragRef = useRef<{ startX: number; startWidth: number } | null>(
    null,
  );

  const runBuild = useCallback(async () => {
    setIsBuilding(true);
    setBuildError(null);
    const start = performance.now();
    const result = await bundle();
    const elapsed = Math.round(performance.now() - start);
    setIsBuilding(false);
    setBuildTime(elapsed);
    if (result.error) setBuildError(result.error);
    else setPreviewHtml(result.html);
  }, []);

  useEffect(() => {
    setIsReady(true);
    runBuild();
  }, [runBuild]);

  // Sync Monaco models from virtual-fs whenever file list changes
  useEffect(() => {
    if (!monacoRef.current) return;
    const monaco = monacoRef.current;
    const activeURIs = new Set<string>();

    // Only sync actual files (not directory-slash entries)
    for (const path of getOnlyFilePaths()) {
      const uriStr = `file:///workspace${path}`;
      activeURIs.add(uriStr);
      const uri = monaco.Uri.parse(uriStr);
      const model = monaco.editor.getModel(uri);
      const content = readFile(path);

      if (!model) {
        monaco.editor.createModel(content, getLanguage(path), uri);
      } else if (path !== activeFile) {
        if (model.getValue() !== content) {
          model.setValue(content);
        }
      }
    }

    // Remove models for deleted files
    monaco.editor.getModels().forEach((model) => {
      if (
        model.uri.scheme === "file" &&
        model.uri.path.startsWith("/workspace/")
      ) {
        if (!activeURIs.has(model.uri.toString())) {
          model.dispose();
        }
      }
    });
  }, [filePaths, activeFile]);

  const handleEditorChange = useCallback(
    (value: string | undefined) => {
      if (value === undefined) return;
      writeFile(activeFile, value);
      if (debounceTimer.current) clearTimeout(debounceTimer.current);
      debounceTimer.current = setTimeout(runBuild, DEBOUNCE_MS);
    },
    [activeFile, runBuild],
  );

  const openFile = useCallback((path: string) => {
    setActiveFile(path);
    setOpenTabs((prev) => (prev.includes(path) ? prev : [...prev, path]));
  }, []);

  const handleBeforeMount: BeforeMount = useCallback(
    (monaco) => {
      monacoRef.current = monaco;
      installReactTypes(monaco).then(() => setTypesInstalled(true));
      registerImportDefinitionProvider(monaco);

      monaco.editor.registerEditorOpener({
        openCodeEditor(
          source: Monaco.editor.ICodeEditor,
          resource: Monaco.Uri,
          selectionOrPosition?: Monaco.IRange | Monaco.IPosition,
        ) {
          if (
            resource.scheme === "file" &&
            resource.path.startsWith("/workspace/")
          ) {
            const path = resource.path.replace("/workspace", "");
            openFile(path);

            if (selectionOrPosition) {
              setTimeout(() => {
                if (editorRef.current) {
                  if ("startLineNumber" in selectionOrPosition) {
                    editorRef.current.setSelection(selectionOrPosition);
                    editorRef.current.revealRangeInCenter(selectionOrPosition);
                  } else {
                    editorRef.current.setPosition(selectionOrPosition);
                    editorRef.current.revealPositionInCenter(
                      selectionOrPosition,
                    );
                  }
                  editorRef.current.focus();
                }
              }, 50);
            }
            return true;
          }
          return false;
        },
      });
    },
    [openFile],
  );

  const handleMount: OnMount = useCallback((editor) => {
    editorRef.current = editor;
    editor.focus();

    editor.onDidChangeModel(() => {
      const newModel = editor.getModel();
      if (newModel && newModel.uri.path.startsWith("/workspace/")) {
        const path = newModel.uri.path.replace("/workspace", "");
        setActiveFile(path);
        setOpenTabs((prev) => (prev.includes(path) ? prev : [...prev, path]));
      }
    });
  }, []);

  const closeTab = useCallback(
    (path: string, e: React.MouseEvent) => {
      e.stopPropagation();
      setOpenTabs((prev) => {
        const next = prev.filter((p) => p !== path);
        if (activeFile === path && next.length > 0) {
          setActiveFile(next[next.length - 1]);
        }
        return next;
      });
    },
    [activeFile],
  );

  // ─── File/folder creation ─────────────────────────────────────────────────

  const startCreate = useCallback(
    (parentDir: string, type: "file" | "folder") => {
      setCreatingIn(parentDir);
      setCreatingType(type);
      setNewName("");
      setTimeout(() => newNameInputRef.current?.focus(), 30);
    },
    [],
  );

  const commitCreate = useCallback(() => {
    if (!creatingIn || !newName.trim()) {
      setCreatingIn(null);
      return;
    }
    const name = newName.trim();
    const fullPath = creatingIn === "/" ? `/${name}` : `${creatingIn}/${name}`;

    if (creatingType === "folder") {
      mkdir(fullPath);
    } else {
      writeFile(fullPath, "");
      openFile(fullPath);
    }
    setCreatingIn(null);
    setNewName("");
    runBuild();
  }, [creatingIn, creatingType, newName, openFile, runBuild]);

  // ─── Delete ───────────────────────────────────────────────────────────────

  const handleDelete = useCallback(
    (path: string, dir: boolean) => {
      const label = basename(path);
      if (!confirm(`Delete ${label}?`)) return;
      if (dir) {
        deleteDir(path);
        // Close any tabs under this dir
        setOpenTabs((prev) => {
          const next = prev.filter(
            (p) => !p.startsWith(path + "/") && p !== path,
          );
          if (!next.includes(activeFile)) {
            setActiveFile(next[next.length - 1] ?? "");
          }
          return next;
        });
      } else {
        deleteFile(path);
        setOpenTabs((prev) => {
          const next = prev.filter((p) => p !== path);
          if (activeFile === path) {
            setActiveFile(next[next.length - 1] ?? "");
          }
          return next;
        });
      }
      runBuild();
    },
    [activeFile, runBuild],
  );

  // ─── Rename ───────────────────────────────────────────────────────────────

  const startRename = useCallback((path: string) => {
    setIsRenaming(path);
    setRenameValue(basename(path));
  }, []);

  const commitRename = useCallback(
    (oldPath: string) => {
      const newBasename = renameValue.trim();
      if (!newBasename || newBasename === basename(oldPath)) {
        setIsRenaming(null);
        return;
      }
      const parentDir = dirname(oldPath);
      const newPath =
        parentDir === "/" ? `/${newBasename}` : `${parentDir}/${newBasename}`;

      rename(oldPath, newPath);

      setOpenTabs((prev) =>
        prev.map((p) => {
          if (isDirectory(newPath)) {
            // rename folder prefix in tabs
            return p.startsWith(oldPath + "/")
              ? newPath + p.slice(oldPath.length)
              : p;
          }
          return p === oldPath ? newPath : p;
        }),
      );
      if (activeFile === oldPath) setActiveFile(newPath);
      setIsRenaming(null);
      runBuild();
    },
    [renameValue, activeFile, runBuild],
  );

  // ─── Sidebar drag ─────────────────────────────────────────────────────────

  const startSidebarDrag = useCallback(
    (e: React.MouseEvent) => {
      e.preventDefault();
      sidebarDragRef.current = { startX: e.clientX, startWidth: sidebarWidth };
      const onMove = (ev: MouseEvent) => {
        if (!sidebarDragRef.current) return;
        const delta = ev.clientX - sidebarDragRef.current.startX;
        setSidebarWidth(
          Math.max(
            140,
            Math.min(400, sidebarDragRef.current.startWidth + delta),
          ),
        );
      };
      const onUp = () => {
        sidebarDragRef.current = null;
        window.removeEventListener("mousemove", onMove);
        window.removeEventListener("mouseup", onUp);
      };
      window.addEventListener("mousemove", onMove);
      window.addEventListener("mouseup", onUp);
    },
    [sidebarWidth],
  );

  const startPaneDrag = useCallback(
    (e: React.MouseEvent) => {
      e.preventDefault();
      const container = (e.currentTarget as HTMLElement).parentElement;
      if (!container) return;
      const containerWidth = container.clientWidth;
      paneDragRef.current = {
        startX: e.clientX,
        startFlex: editorFlex,
        containerWidth,
      };

      document.body.classList.add("dragging-pane");

      const onMove = (ev: MouseEvent) => {
        if (!paneDragRef.current) return;
        const { startX, startFlex, containerWidth } = paneDragRef.current;
        const delta = ev.clientX - startX;
        const deltaFlex = (delta / containerWidth) * 100;
        setEditorFlex(Math.max(10, Math.min(90, startFlex + deltaFlex)));
      };

      const onUp = () => {
        paneDragRef.current = null;
        document.body.classList.remove("dragging-pane");
        window.removeEventListener("mousemove", onMove);
        window.removeEventListener("mouseup", onUp);
      };

      window.addEventListener("mousemove", onMove);
      window.addEventListener("mouseup", onUp);
    },
    [editorFlex],
  );

  return {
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
    editorFlex,
    setEditorFlex,
    startPaneDrag,
  };
}

export type IDEState = ReturnType<typeof useIDEState>;

const IDEContext = createContext<IDEState | null>(null);

export function IDEProvider({ children }: { children: React.ReactNode }) {
  const ide = useIDEState();
  return <IDEContext.Provider value={ide}>{children}</IDEContext.Provider>;
}

export function useIDE() {
  const context = useContext(IDEContext);
  if (!context) throw new Error("useIDE must be used within IDEProvider");
  return context;
}
