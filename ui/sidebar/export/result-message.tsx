import React, { memo } from 'react';
import { postToBackend } from '../../shared/webview-ipc';
import type { ExportResultMessage } from '../state/sidebar-state';

/** The last export's success or error message, with Reveal in Finder after a successful export. */
export const ResultMessage = memo(function ResultMessage({ resultMessage }: { resultMessage: ExportResultMessage }) {
  const handleRevealOutput = () => {
    if (resultMessage.outputPath) {
      postToBackend('reveal-output', { path: resultMessage.outputPath });
    }
  };

  return (
    <div
      className={`result-message ${resultMessage.error ? 'error' : 'success'}`}
    >
      <div className="result-text">{resultMessage.text}</div>
      {!resultMessage.error && resultMessage.outputPath && (
        <button
          type="button"
          onClick={handleRevealOutput}
          className="action-btn reveal-btn"
          aria-label="Reveal output file in Finder"
          title="Reveal exported file in Finder"
        >
          Reveal in Finder
        </button>
      )}
    </div>
  );
});
