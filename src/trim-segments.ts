/**
 * Trim segments: the start/end ranges the user keeps. Pure functions shared by the backend and
 * the sidebar, so this module must stay free of the `iina` global.
 */
import { TrimSegment } from "./types";

/** A start/end pair in HH:MM:SS.mmm, without a segment's identity. */
export type TrimRange = Pick<TrimSegment, "start" | "end">;

/** Parses HH:MM:SS.mmm into seconds; 0 when it isn't three colon-separated parts. */
export function isoTimeToSeconds(iso: string): number {
  const parts = iso.split(":");
  if (parts.length !== 3) return 0;
  return parseFloat(parts[0]) * 3600 + parseFloat(parts[1]) * 60 + parseFloat(parts[2]);
}

/** Length in seconds; zero or negative when the end isn't after the start. */
export function trimRangeSeconds(range: TrimRange): number {
  return isoTimeToSeconds(range.end) - isoTimeToSeconds(range.start);
}

export function totalTrimSeconds(ranges: TrimRange[]): number {
  return ranges.reduce((total, range) => total + trimRangeSeconds(range), 0);
}

/** Segments in video order. */
export function sortTrimSegments(segments: TrimSegment[]): TrimSegment[] {
  return segments
    .slice()
    .sort((a, b) => isoTimeToSeconds(a.start) - isoTimeToSeconds(b.start) || a.id - b.id);
}

/**
 * The ranges to play and export: video order, with overlapping or touching segments merged so
 * nothing plays twice, and without segments whose end isn't after their start.
 */
export function mergeTrimSegments(segments: TrimSegment[]): TrimRange[] {
  const merged: TrimRange[] = [];
  for (const segment of sortTrimSegments(segments)) {
    if (!(trimRangeSeconds(segment) > 0)) continue;
    const last = merged[merged.length - 1];
    if (last && isoTimeToSeconds(segment.start) <= isoTimeToSeconds(last.end)) {
      if (isoTimeToSeconds(segment.end) > isoTimeToSeconds(last.end)) last.end = segment.end;
    } else {
      merged.push({ start: segment.start, end: segment.end });
    }
  }
  return merged;
}
