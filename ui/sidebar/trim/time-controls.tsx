import React, { memo } from 'react';
import { postToBackend } from '../../shared/webview-ipc';

interface TimeControlsProps {
  startTime: string;
  endTime: string;
  isPaused: boolean;
  previewLoop: boolean;
  /** Which segment Start and End belong to, or null when there is only one. */
  segmentNumber: number | null;
}

/** Trim start/end, seek and frame-step buttons, play/pause, the preview loop toggle, and skip to start/end. */
export const TimeControls = memo(function TimeControls({ startTime, endTime, isPaused, previewLoop, segmentNumber }: TimeControlsProps) {
  const handleSetStart = () => postToBackend('set-start-time', {});
  const handleSetEnd = () => postToBackend('set-end-time', {});
  const handleTogglePause = () => postToBackend('toggle-pause', {});
  const handleSeek = (seconds: number) => postToBackend('seek', { seconds });
  const handleFrameStep = (direction: 'forward' | 'backward') => postToBackend('frame-step', { direction });
  const handleSeekToTrimPoint = (type: 'start' | 'end') => postToBackend('seek-to-trim-point', { type });
  const handleTogglePreviewLoop = () => postToBackend('toggle-preview-loop', {});

  const labelSuffix = segmentNumber === null ? '' : ` ${segmentNumber}`;

  return (
    <div className="time-controls">
      <div className="time-bounds">
        <div className="time-bound-card">
          <span className="time-bound-label">Start{labelSuffix}</span>
          <span className="time-value">{startTime}</span>
          <button type="button" onClick={handleSetStart} className="action-btn start-end" aria-label="Set start time to current playback position" title="Set start time to current playback position">
            Set Start
          </button>
        </div>
        <div className="time-bound-card">
          <span className="time-bound-label">End{labelSuffix}</span>
          <span className={`time-value ${endTime === '-' ? 'placeholder' : ''}`}>
            {endTime === '-' ? '--:--:--.---' : endTime}
          </span>
          <button type="button" onClick={handleSetEnd} className="action-btn start-end" aria-label="Set end time to current playback position" title="Set end time to current playback position">
            Set End
          </button>
        </div>
      </div>
      <div className="playback-row">
        <div className="seek-group">
          <button
            type="button"
            onClick={() => handleSeek(-5)}
            className="action-btn seek-btn"
            aria-label="Go back 5 seconds"
            title="Go back 5 seconds"
          >
            -5s
          </button>
          <button
            type="button"
            onClick={() => handleSeek(-1)}
            className="action-btn seek-btn"
            aria-label="Go back 1 second"
            title="Go back 1 second"
          >
            -1s
          </button>
          <button
            type="button"
            onClick={() => handleFrameStep('backward')}
            className="action-btn seek-btn"
            aria-label="Go back 1 frame"
            title="Go back 1 frame"
          >
            -1f
          </button>
        </div>
        <button
          type="button"
          onClick={handleTogglePause}
          className={`action-btn play-btn ${!isPaused ? 'playing' : ''}`}
          aria-label={isPaused ? 'Play' : 'Pause'}
          title={isPaused ? 'Play' : 'Pause'}
        >
          {isPaused ? (
            <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <polygon points="6 4 20 12 6 20 6 4" />
            </svg>
          ) : (
            <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <rect x="6" y="4" width="4" height="16" rx="1" />
              <rect x="14" y="4" width="4" height="16" rx="1" />
            </svg>
          )}
        </button>
        <div className="seek-group">
          <button
            type="button"
            onClick={() => handleFrameStep('forward')}
            className="action-btn seek-btn"
            aria-label="Go forward 1 frame"
            title="Go forward 1 frame"
          >
            +1f
          </button>
          <button
            type="button"
            onClick={() => handleSeek(1)}
            className="action-btn seek-btn"
            aria-label="Go forward 1 second"
            title="Go forward 1 second"
          >
            +1s
          </button>
          <button
            type="button"
            onClick={() => handleSeek(5)}
            className="action-btn seek-btn"
            aria-label="Go forward 5 seconds"
            title="Go forward 5 seconds"
          >
            +5s
          </button>
        </div>
      </div>
      <button
        type="button"
        onClick={handleTogglePreviewLoop}
        aria-pressed={previewLoop}
        disabled={endTime === '-' || (segmentNumber === null && startTime === endTime)}
        className={`preview-loop-btn ${previewLoop ? 'primary-btn' : 'action-btn'}`}
        aria-label={previewLoop ? 'Disable preview loop' : 'Enable preview loop'}
        title={segmentNumber === null ? 'Loop playback between the selected start and end times' : 'Play every segment in a loop'}
      >
        {previewLoop ? 'Preview Loop: ON' : 'Preview Loop: OFF'}
      </button>
      <div className="trim-skip-row">
        <button
          type="button"
          onClick={() => handleSeekToTrimPoint('start')}
          className="action-btn"
          title="Move playback to the selected start time"
        >
          Skip to Start
        </button>
        <button
          type="button"
          onClick={() => handleSeekToTrimPoint('end')}
          disabled={endTime === '-'}
          className="action-btn"
          title="Move playback to the selected end time"
        >
          Skip to End
        </button>
      </div>
    </div>
  );
});
