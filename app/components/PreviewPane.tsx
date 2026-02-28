import React from "react";

interface PreviewPaneProps {
  previewHtml: string;
  isBuilding: boolean;
  buildError: string | null;
  onRefresh: () => void;
  style?: React.CSSProperties;
}

export function PreviewPane({
  previewHtml,
  isBuilding,
  buildError,
  onRefresh,
  style,
}: PreviewPaneProps) {
  return (
    <div className="preview-pane" style={style}>
      <div className="preview-header">
        <span className="preview-grain" />
        <span className="preview-label">PREVIEW</span>
        <button
          className="preview-refresh-btn"
          title="Refresh"
          onClick={onRefresh}
        >
          ↻
        </button>
      </div>
      <div className="preview-frame-wrap">
        {buildError ? (
          <div className="error-panel">
            <h3 className="error-title">⚠ Build Error</h3>
            <pre className="error-pre">{buildError}</pre>
          </div>
        ) : (
          <iframe
            id="preview-iframe"
            className="preview-iframe"
            srcDoc={previewHtml}
            sandbox="allow-scripts"
            title="Preview"
          />
        )}
        {isBuilding && (
          <div className="preview-loading">
            <div className="preview-spinner" />
          </div>
        )}
      </div>
    </div>
  );
}
