import { getLanguage } from "../lib/file.client";
import { useIDE } from "../contexts/IDEContext";
import { type TemplateId } from "../lib/templates.client";

interface StatusBarProps {
  activeFile: string;
  typesInstalled: boolean;
}

export function StatusBar({ activeFile, typesInstalled }: StatusBarProps) {
  const { currentTemplate, changeTemplate } = useIDE();

  return (
    <div className="status-bar">
      <span className="status-item">⚡ Rolldown Browser</span>
      <span className="status-sep">·</span>
      {/* <select
        value={currentTemplate}
        onChange={(e) => changeTemplate(e.target.value as TemplateId)}
        className="bg-transparent border border-gray-600 rounded px-1 min-w-[120px] outline-none hover:border-gray-400 focus:border-blue-400 text-sm"
        style={{ color: "inherit" }}
      >
        <option value="react-tanstack" className="bg-gray-800 text-gray-200">
          React + Tanstack
        </option>
      </select> */}
      <span className="status-sep">·</span>
      <span className="status-item">{activeFile}</span>
      <span className="status-sep">·</span>
      <span className="status-item">{getLanguage(activeFile)}</span>
      {typesInstalled && (
        <>
          <span className="status-sep">·</span>
          <span className="status-item status-green">Types ✓</span>
        </>
      )}
    </div>
  );
}
