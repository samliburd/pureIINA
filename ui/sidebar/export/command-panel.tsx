import React, { memo, useState } from 'react';
import { copyTextToClipboard } from '../lib/clipboard-copy';

/** How long the Copy button says "Copied!". */
const COPIED_LABEL_MS = 1800;

/** The FFmpeg command (one card per pass for two-pass WebM) with a Copy button. */
export const CommandPanel = memo(function CommandPanel({ command }: { command: string }) {
  // Local: hiding the command unmounts the panel, which resets this.
  const [commandCopied, setCommandCopied] = useState(false);

  const handleCopyCommand = () => {
    void copyTextToClipboard(command).then(() => {
      setCommandCopied(true);
      window.setTimeout(() => setCommandCopied(false), COPIED_LABEL_MS);
    });
  };

  return (
    <div className="command-display">
      <div className="command-header">
        <span>FFmpeg Command</span>
        <button
          type="button"
          onClick={handleCopyCommand}
          className="copy-cmd-btn"
          aria-label="Copy FFmpeg command to clipboard"
          title="Copy FFmpeg command"
        >
          {commandCopied ? 'Copied!' : 'Copy'}
        </button>
      </div>
      {command.includes(' && \\\n') ? (
        <div className="command-passes">
          {command.split(' && \\\n').map((passCmd, idx) => (
            <div key={idx} className="command-pass-card">
              <div className="command-pass-label">Pass {idx + 1}</div>
              <pre>{passCmd}</pre>
            </div>
          ))}
        </div>
      ) : (
        <pre>{command}</pre>
      )}
    </div>
  );
});
