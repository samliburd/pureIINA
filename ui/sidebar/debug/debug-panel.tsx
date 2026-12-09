import React, { memo, useEffect, useState } from 'react';
import type { DiagnosticsSnapshot, IPCDiagnosticsMessage } from '../../../src/types';
import { copyTextToClipboard } from '../lib/clipboard-copy';
import { onBackendMessage, postToBackend } from '../../shared/webview-ipc';
import { buildDebugSections, EMPTY_VALUE, formatDebugSectionsAsText, type DebugPanelProps } from './debug-sections';

/** Asks the backend for a fresh `diagnostics` snapshot. */
function requestDiagnostics(): void {
  postToBackend('request-diagnostics', {});
}

/**
 * Collapsible Debug panel at the bottom of the sidebar (collapsed by default). While open it
 * asks the backend for a `diagnostics` snapshot and re-asks whenever `refreshKey` changes.
 */
export const DebugPanel = memo(function DebugPanel(props: DebugPanelProps) {
  const [isCollapsed, setIsCollapsed] = useState(true);
  const [diagnostics, setDiagnostics] = useState<DiagnosticsSnapshot | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    onBackendMessage('diagnostics', (data: IPCDiagnosticsMessage) => setDiagnostics(data.diagnostics));
  }, []);

  // refreshKey isn't read here: changing it is the signal to re-request while open.
  useEffect(() => {
    if (!isCollapsed) requestDiagnostics();
  }, [isCollapsed, props.refreshKey]);

  const sections = isCollapsed ? [] : buildDebugSections(props, diagnostics);

  const handleCopy = () => {
    void copyTextToClipboard(formatDebugSectionsAsText(sections)).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    });
  };

  return (
    <>
      <button
        type="button"
        className="section-toggle"
        aria-expanded={!isCollapsed}
        aria-controls="debug-panel-body"
        aria-label="Toggle debug information"
        title={isCollapsed ? 'Show debug information' : 'Hide debug information'}
        onClick={() => setIsCollapsed(!isCollapsed)}
      >
        <span>Debug</span>
        <svg
          className={`section-chevron ${isCollapsed ? '' : 'expanded'}`}
          width="12"
          height="12"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <polyline points="6 9 12 15 18 9" />
        </svg>
      </button>

      {!isCollapsed && (
        <div id="debug-panel-body" className="debug-panel">
          <div className="debug-actions">
            <button type="button" className="debug-action-btn" onClick={requestDiagnostics} title="Read the player details again">
              Refresh
            </button>
            <button type="button" className="debug-action-btn" onClick={handleCopy} title="Copy all debug information as text">
              {copied ? 'Copied!' : 'Copy'}
            </button>
          </div>
          {!diagnostics && <div className="debug-loading">Reading player details…</div>}
          {sections.map((section) => (
            <section key={section.title} className="debug-section" aria-label={section.title}>
              <h3 className="debug-section-title">{section.title}</h3>
              <dl className="debug-rows">
                {section.rows.map((row) => (
                  <React.Fragment key={row.label}>
                    <dt>{row.label}</dt>
                    <dd className={[row.isPath ? 'is-path' : '', row.tone ?? ''].join(' ').trim() || undefined}>
                      {row.value ?? EMPTY_VALUE}
                    </dd>
                  </React.Fragment>
                ))}
              </dl>
            </section>
          ))}
        </div>
      )}
    </>
  );
});
