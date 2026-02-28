import { getLanguage } from "../utils/file.client";

interface StatusBarProps {
  activeFile: string;
  typesInstalled: boolean;
}

export function StatusBar({ activeFile, typesInstalled }: StatusBarProps) {
  return (
    <div className="status-bar">
      <span className="status-item">⚡ Rolldown Browser</span>
      <span className="status-sep">·</span>
      <span className="status-item">{activeFile}</span>
      <span className="status-sep">·</span>
      <span className="status-item">{getLanguage(activeFile)}</span>
      {typesInstalled && (
        <>
          <span className="status-sep">·</span>
          <span className="status-item status-green">React types ✓</span>
        </>
      )}
    </div>
  );
}
