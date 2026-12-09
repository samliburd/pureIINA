import React, { memo } from 'react';
import type { IPCFFMPEGDownloadProgressMessage } from '../../../src/types';

interface DownloadProgressProps {
  downloadProgress: IPCFFMPEGDownloadProgressMessage | null;
  downloadSteps: IPCFFMPEGDownloadProgressMessage[];
}

/** The Evermeet download's progress bar and step log (shown in the setup card or FFmpeg Settings). */
export const DownloadProgress = memo(function DownloadProgress({ downloadProgress, downloadSteps }: DownloadProgressProps) {
  if (!downloadProgress) return null;
  const isComplete = Boolean(downloadProgress.done && !downloadProgress.error);
  return (
    <div className={`setup-progress ${downloadProgress.error ? 'error' : isComplete ? 'success' : ''}`}>
      {typeof downloadProgress.step === 'number' &&
        typeof downloadProgress.totalSteps === 'number' &&
        downloadProgress.totalSteps > 0 && (
          <div className="progress-bar-bg">
            <div
              className="progress-bar-fill"
              style={{
                width: `${Math.min(100, Math.round((downloadProgress.step / downloadProgress.totalSteps) * 100))}%`,
              }}
            />
          </div>
        )}
      <ul className="setup-steps-list" aria-live="polite">
        {downloadSteps.map((item, idx) => {
          const isLast = idx === downloadSteps.length - 1;
          const stateClass = item.error
            ? 'error'
            : !isLast || isComplete
              ? 'done'
              : 'active';
          const icon = item.error ? '✕' : stateClass === 'done' ? '✓' : '•';
          return (
            <li key={`${idx}-${item.status}`} className={`setup-step-item ${stateClass}`}>
              <span className="setup-step-icon" aria-hidden="true">{icon}</span>
              <span className="setup-step-text">{item.status}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
});
