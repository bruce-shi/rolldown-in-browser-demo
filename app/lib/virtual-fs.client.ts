/**
 * virtual-fs.ts
 *
 * Single source of truth for the playground's virtual filesystem.
 */

import { Volume, createFsFromVolume } from "memfs";

// ─── Default file content ─────────────────────────────────────────────────────

export const DEFAULT_FILES: Record<string, string> = {
  "/App.tsx": `import React, { useState } from 'react';

export default function App() {
  const [count, setCount] = useState(0);
  return (
    <div style={{
      fontFamily: 'system-ui, sans-serif',
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      minHeight: '100vh',
      background: '#0f0f1a',
      color: '#e2e8f0',
    }}>
      <h1 style={{ fontSize: '2rem', marginBottom: '1rem', color: '#818cf8' }}>
        ⚡ Rolldown Browser POC
      </h1>
      <p style={{ color: '#94a3b8', marginBottom: '1.5rem' }}>
        Edit the code in the editor on the left!
      </p>
      <button
        onClick={() => setCount(c => c + 1)}
        style={{
          padding: '0.6rem 1.4rem',
          fontSize: '1rem',
          background: '#4f46e5',
          color: '#fff',
          border: 'none',
          borderRadius: '8px',
          cursor: 'pointer',
          transition: 'transform 0.1s',
        }}
      >
        Count: {count}
      </button>
    </div>
  );
}
`,
  "/index.tsx": `import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';

const root = createRoot(document.getElementById('root')!);
root.render(<App />);
`,
};

// ─── Volume initialisation ────────────────────────────────────────────────────

/** The underlying memfs Volume — exposed for serialisation / inspection. */
export const vol = Volume.fromJSON(DEFAULT_FILES, "/");

/** The memfs `fs` object (Node fs-compatible API). */
export const vfs = createFsFromVolume(vol);

// ─── Snapshot cache (for useSyncExternalStore) ────────────────────────────────
//
// useSyncExternalStore requires getSnapshot to return the SAME reference when
// nothing has changed. If we return a new array every call React loops forever.
// We cache the result here and only replace it when emit() fires.

type FsChangeListener = () => void;
const structureListeners = new Set<FsChangeListener>(); // path list changed → useSyncExternalStore
const contentListeners = new Set<FsChangeListener>();   // content changed → build trigger

let _filePathsSnapshot: string[] = _buildFilePaths();

function _buildFilePaths(): string[] {
  const paths: string[] = [];
  function walk(dir: string) {
    let entries: string[];
    try {
      entries = vfs.readdirSync(dir) as string[];
    } catch {
      return;
    }
    for (const entry of entries) {
      const full = dir === "/" ? `/${entry}` : `${dir}/${entry}`;
      try {
        if ((vfs.statSync(full) as { isDirectory(): boolean }).isDirectory()) {
          paths.push(full + "/"); // mark as directory with trailing slash
          walk(full);
        } else {
          paths.push(full);
        }
      } catch { /* skip */ }
    }
  }
  walk("/");
  return paths;
}

/** Subscribe to file-tree structure changes (used by useSyncExternalStore). */
export function onFsChange(cb: FsChangeListener): () => void {
  structureListeners.add(cb);
  return () => structureListeners.delete(cb);
}

/** Subscribe to any FS change (structure OR content). Used to trigger builds. */
export function onAnyFsChange(cb: FsChangeListener): () => void {
  structureListeners.add(cb);
  contentListeners.add(cb);
  return () => {
    structureListeners.delete(cb);
    contentListeners.delete(cb);
  };
}

/** Emit a structural change (file added/removed/renamed). Updates path snapshot. */
function emitStructure() {
  _filePathsSnapshot = _buildFilePaths();
  structureListeners.forEach((cb) => cb());
}

/** Emit a content-only change (file written). Does NOT update path snapshot. */
function emitContent() {
  contentListeners.forEach((cb) => cb());
}

function emit() {
  emitStructure();
  emitContent();
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

/** Read a file as utf-8 string. Returns "" if not found. */
export function readFile(path: string): string {
  try {
    return vfs.readFileSync(path, "utf8") as string;
  } catch {
    return "";
  }
}

/** Write (or overwrite) a file, creating parent directories as needed. */
export function writeFile(path: string, content: string): void {
  const isNew = !vfs.existsSync(path);
  ensureDir(dirname(path));
  vfs.writeFileSync(path, content, { encoding: "utf8" });
  // Only update the path-list snapshot when a new file was created
  if (isNew) emitStructure();
  emitContent();
}

/** Create a directory (and any missing parents). No-op if already exists. */
export function mkdir(path: string): void {
  try {
    vfs.mkdirSync(path, { recursive: true });
  } catch {
    // ignore EEXIST
  }
  emit();
}

/** Delete a file. No-op if not found. */
export function deleteFile(path: string): void {
  try {
    vfs.unlinkSync(path);
  } catch {
    // ignore ENOENT
  }
  emit();
}

/** Delete a directory and all its contents recursively. */
export function deleteDir(path: string): void {
  try {
    vfs.rmSync(path, { recursive: true, force: true });
  } catch {
    // ignore
  }
  emit();
}

/** Rename / move a file or directory. */
export function rename(oldPath: string, newPath: string): void {
  ensureDir(dirname(newPath));
  vfs.renameSync(oldPath, newPath);
  emit();
}

/** Check whether a path exists. */
export function exists(path: string): boolean {
  return vfs.existsSync(path);
}

/** Check whether a path is a directory. */
export function isDirectory(path: string): boolean {
  try {
    return (vfs.statSync(path) as { isDirectory(): boolean }).isDirectory();
  } catch {
    return false;
  }
}

/** Return all file paths (no directories) — filters out trailing-slash dir entries. */
export function getOnlyFilePaths(): string[] {
  return _filePathsSnapshot.filter((p) => !p.endsWith("/"));
}

/** Return all file paths + dir paths — stable reference for useSyncExternalStore. */
export function getAllFilePaths(): string[] {
  return _filePathsSnapshot;
}

/** Return all files as a flat {path → content} map */
export function getAllFiles(): Record<string, string> {
  const result: Record<string, string> = {};
  for (const path of getAllFilePaths()) {
    result[path] = readFile(path);
  }
  return result;
}

/** List immediate children of a directory. Returns [] if not a dir. */
export function listDir(path: string): Array<{ name: string; isDir: boolean }> {
  try {
    const entries = vfs.readdirSync(path) as string[];
    return entries.map((name) => {
      const full = path === "/" ? `/${name}` : `${path}/${name}`;
      return { name, isDir: isDirectory(full) };
    });
  } catch {
    return [];
  }
}

// ─── Internal path utilities ──────────────────────────────────────────────────

function dirname(path: string): string {
  const parts = path.split("/").filter(Boolean);
  parts.pop();
  return parts.length === 0 ? "/" : "/" + parts.join("/");
}

function ensureDir(path: string): void {
  if (path && path !== "/") {
    try {
      vfs.mkdirSync(path, { recursive: true });
    } catch {
      // ignore
    }
  }
}
