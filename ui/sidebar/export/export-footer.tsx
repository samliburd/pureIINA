import React, { memo } from 'react';
import { postToBackend } from '../../shared/webview-ipc';
import type { SidebarDispatch } from '../state/sidebar-state';

interface ExportFooterProps {
  outputDir: string;
  command: string | null;
  showCommand: boolean;
  progress: number | null;
  progressLabel: string | null;
  dispatch: SidebarDispatch;
}

/** Output folder, Show/Hide Command, Run FFmpeg, and the export progress bar. */
export const ExportFooter = memo(function ExportFooter(props: ExportFooterProps) {
  const { outputDir, command, showCommand, progress, progressLabel, dispatch } = props;

  const handleSetOutputDir = () => postToBackend('set-output-dir', {});

  const handleShowCommand = () => {
    if (showCommand) {
      dispatch({ type: 'update', changes: { commandAutoShown: true, showCommand: false } });
      return;
    }
    dispatch({ type: 'update', changes: { commandAutoShown: true, showCommand: true } });
    postToBackend('get-command', {});
  };

  const handleRunFFmpeg = () => postToBackend('run-ffmpeg', {});

  return (
    <>
      <div className="sidebar-footer">
        <div className="button-row">
          <button
            type="button"
            onClick={handleSetOutputDir}
            className="action-btn"
            aria-label="Set output directory"
            title="Choose folder for exported videos"
          >
            Set Output Dir
          </button>
          <button
            type="button"
            onClick={handleShowCommand}
            className="action-btn"
            aria-pressed={Boolean(showCommand && command)}
            aria-label={showCommand && command ? 'Hide FFmpeg command' : 'Show FFmpeg command'}
            title={showCommand && command ? 'Hide the FFmpeg command' : 'Generate and display the FFmpeg command'}
          >
            {showCommand && command ? 'Hide Command' : 'Show Command'}
          </button>
        </div>
        <div className="output-dir-hint" title={outputDir || 'Default (same folder as video)'}>
          Output: {outputDir || 'Default (video folder)'}
        </div>
        <button
          type="button"
          onClick={handleRunFFmpeg}
          className="primary-btn run-ffmpeg-btn"
          disabled={progress !== null}
          aria-label="Run FFmpeg export"
          title="Export clip using the current settings"
        >
          {progress !== null ? 'Running...' : 'Run FFmpeg'}
        </button>
      </div>

      {progress !== null && (
        <div className="progress-container">
          <div className="progress-bar-bg">
            <div
              className="progress-bar-fill"
              style={{ width: `${progress}%` }}
            ></div>
          </div>
          <span className="progress-text">
            {progressLabel ? `${progressLabel} · ` : ''}
            {progress.toFixed(1)}%
          </span>
        </div>
      )}
    </>
  );
});
