import React, { memo, type MouseEvent } from 'react';
import { mergeTrimSegments, totalTrimSeconds, trimRangeSeconds } from '../../../src/trim-segments';
import type { TrimSegment } from '../../../src/types';
import { postToBackend } from '../../shared/webview-ipc';

interface SegmentListProps {
  segments: TrimSegment[];
  selectedSegmentId: number;
  /** Whether the chosen MP4/MKV/MOV codecs include Copy, which can't join segments. */
  usesStreamCopy: boolean;
}

/** Drops the hours when they are zero, so a row fits the sidebar's width. */
function shortenTime(time: string): string {
  return time.replace(/^00:/, '');
}

/**
 * Add Segment, and once there are several, the list to select and remove them. Set Start and Set
 * End change the selected one. Preview Loop and the export use them all.
 */
export const SegmentList = memo(function SegmentList({ segments, selectedSegmentId, usesStreamCopy }: SegmentListProps) {
  const ranges = mergeTrimSegments(segments);
  const validCount = segments.filter((segment) => trimRangeSeconds(segment) > 0).length;

  const handleSelect = (event: MouseEvent, id: number) => {
    postToBackend('select-segment', { id, seekTo: event.metaKey || event.shiftKey ? 'end' : 'start' });
  };

  return (
    <div className="segments">
      {segments.length > 1 && (
        <>
          <ul className="segment-list" aria-label="Segments">
            {segments.map((segment, index) => {
              const seconds = trimRangeSeconds(segment);
              const isSelected = segment.id === selectedSegmentId;
              return (
                <li key={segment.id} className={`segment-item ${isSelected ? 'selected' : ''}`}>
                  <button
                    type="button"
                    className="segment-select"
                    aria-pressed={isSelected}
                    aria-label={`Segment ${index + 1}, ${segment.start} to ${segment.end}`}
                    title="Click to go to its start, or ⌘-click or ⇧-click to go to its end"
                    onClick={(event) => handleSelect(event, segment.id)}
                  >
                    <span className="segment-number">{index + 1}</span>
                    <span className="segment-times">
                      {shortenTime(segment.start)} – {shortenTime(segment.end)}
                    </span>
                    {seconds > 0 ? (
                      <span className="segment-length">{seconds.toFixed(1)}s</span>
                    ) : (
                      <span className="segment-length invalid">End must be after start</span>
                    )}
                  </button>
                  <button
                    type="button"
                    className="segment-remove"
                    aria-label={`Remove segment ${index + 1}`}
                    title="Remove segment"
                    onClick={() => postToBackend('remove-segment', { id: segment.id })}
                  >
                    ×
                  </button>
                </li>
              );
            })}
          </ul>
          <p className="segment-hint">
            {`${totalTrimSeconds(ranges).toFixed(1)}s in total, joined into one file. `}
            Click a segment to go to its start, or ⌘-click for its end.
            {ranges.length < validCount && ' Segments that overlap or touch play as one.'}
          </p>
          {usesStreamCopy && ranges.length > 1 && (
            <div className="warning-banner">
              Joining segments needs re-encoding. Choose video and audio codecs other than Copy.
            </div>
          )}
        </>
      )}
      <button
        type="button"
        className="action-btn"
        onClick={() => postToBackend('add-segment', {})}
        disabled={segments.length === 0}
        title="Add a segment that starts at the current playback position"
      >
        Add Segment
      </button>
    </div>
  );
});
