/**
 * Subtitle burn-in: picks the subtitle track selected in mpv and builds the FFmpeg
 * filters that render it into the video. Pure functions (no iina calls) so the
 * command builder and tests share one implementation.
 */
import { BURNED_SUBTITLE_FORCE_STYLE } from "./constants";
import { SubtitleBurnTrackSummary } from "./types";

/** One entry of mpv's `track-list` property (only the fields used here). */
export interface MpvTrackListEntry {
  id?: number;
  type?: string;
  title?: string;
  lang?: string;
  codec?: string;
  external?: boolean;
  selected?: boolean;
  "external-filename"?: string;
  "ff-index"?: number;
}

/** Where FFmpeg reads the selected subtitle from, or why it can't be burned. */
export interface SelectedSubtitleTrack {
  /** Label for the sidebar, e.g. "English (subrip, external)". */
  label: string;
  /** mpv codec name, e.g. "subrip", "ass", "hdmv_pgs_subtitle". */
  codec: string;
  /** File the `subtitles` filter opens: the external subtitle file or the video itself. */
  sourcePath: string;
  /** Index among the subtitle streams of `sourcePath` (the filter's `si` option). */
  subtitleStreamIndex: number;
  /** True for ASS/SSA, which keep their own styling (like mpv's default sub-ass-override). */
  keepsOwnStyle: boolean;
  /** Why this track can't be burned, or null when it can. */
  blockedReason: string | null;
}

/** Bitmap subtitle codecs. libass (the `subtitles` filter) only renders text subtitles. */
const IMAGE_SUBTITLE_CODECS = new Set([
  "hdmv_pgs_subtitle",
  "pgssub",
  "dvd_subtitle",
  "dvdsub",
  "dvb_subtitle",
  "dvbsub",
  "xsub",
]);

const STYLED_SUBTITLE_CODECS = new Set(["ass", "ssa"]);

function isRemoteOrVirtualPath(path: string): boolean {
  return /^[a-z][a-z0-9+.-]*:\/\//i.test(path) && !path.toLowerCase().startsWith("file://");
}

function toLocalPath(path: string): string {
  if (!path.toLowerCase().startsWith("file://")) return path;
  try {
    return decodeURIComponent(path.slice("file://".length));
  } catch {
    return path.slice("file://".length);
  }
}

function describeTrack(track: MpvTrackListEntry, codec: string): string {
  const name = track.title || track.lang || `Track ${track.id ?? "?"}`;
  return `${name} (${codec || "unknown"}, ${track.external ? "external" : "embedded"})`;
}

/**
 * Resolves the subtitle track mpv is showing (`sid`) into a burn source.
 *
 * @param tracks mpv `track-list`
 * @param selectedSubtitleId mpv `sid` as a string ("no" or "" when subtitles are off)
 * @param videoInputPath the input passed to FFmpeg's `-i` (local path or URL)
 * @returns null when no subtitle track is selected
 */
export function resolveSelectedSubtitleTrack(
  tracks: MpvTrackListEntry[],
  selectedSubtitleId: string,
  videoInputPath: string,
): SelectedSubtitleTrack | null {
  const sid = Number(selectedSubtitleId);
  if (!Number.isInteger(sid) || sid <= 0) return null;

  const track = tracks.find((t) => t && t.type === "sub" && t.id === sid);
  if (!track) return null;

  const codec = (track.codec || "").toLowerCase();
  const selected: SelectedSubtitleTrack = {
    label: describeTrack(track, codec),
    codec,
    sourcePath: "",
    subtitleStreamIndex: 0,
    keepsOwnStyle: STYLED_SUBTITLE_CODECS.has(codec),
    blockedReason: null,
  };

  if (IMAGE_SUBTITLE_CODECS.has(codec)) {
    selected.blockedReason = "Image-based subtitles (PGS/VobSub/DVB) can't be burned in; pick a text subtitle track";
    return selected;
  }

  if (track.external) {
    const externalPath = (track["external-filename"] || "").trim();
    if (!externalPath || isRemoteOrVirtualPath(externalPath) || externalPath.startsWith("memory://")) {
      selected.blockedReason = "Only local subtitle files can be burned in";
      return selected;
    }
    selected.sourcePath = toLocalPath(externalPath);
    return selected;
  }

  if (!videoInputPath || isRemoteOrVirtualPath(videoInputPath)) {
    selected.blockedReason = "Embedded subtitles can only be burned in from a local file";
    return selected;
  }

  // The filter's `si` counts subtitle streams in file order; mpv's ff-index is the
  // demuxer stream index, so count embedded subtitle tracks that come before this one.
  const ffIndex = track["ff-index"] ?? 0;
  selected.sourcePath = toLocalPath(videoInputPath);
  selected.subtitleStreamIndex = tracks.filter(
    (t) => t && t.type === "sub" && !t.external && (t["ff-index"] ?? 0) < ffIndex,
  ).length;
  return selected;
}

/** Summary sent to the sidebar for the Burn subtitles control. */
export function summarizeSubtitleTrack(track: SelectedSubtitleTrack | null): SubtitleBurnTrackSummary | null {
  if (!track) return null;
  return track.blockedReason
    ? { label: track.label, burnable: false, reason: track.blockedReason }
    : { label: track.label, burnable: true };
}

/**
 * Escapes a value for use as a filter option inside `-vf`. FFmpeg parses it twice:
 * once as a filter option (`\`, `'`, `:` are special) and once as part of the
 * filtergraph (`\`, `'`, `[`, `]`, `,`, `;` are special).
 */
export function escapeFilterOptionValue(value: string): string {
  const optionEscaped = value.replace(/[\\':]/g, (c) => `\\${c}`);
  return optionEscaped.replace(/[\\'[\],;]/g, (c) => `\\${c}`);
}

/**
 * Builds the filters that burn `track` into a clip trimmed with input seeking.
 *
 * `-ss` before `-i` restarts video timestamps at 0, but the `subtitles` filter reads
 * the subtitle file from its beginning, so timestamps are shifted forward by the trim
 * start while subtitles are rendered and shifted back afterwards.
 */
export function buildSubtitleBurnFilters(track: SelectedSubtitleTrack, trimStartSeconds: number): string[] {
  const options = [
    `filename=${escapeFilterOptionValue(track.sourcePath)}`,
    `si=${track.subtitleStreamIndex}`,
  ];
  if (!track.keepsOwnStyle) {
    options.push(`force_style=${escapeFilterOptionValue(BURNED_SUBTITLE_FORCE_STYLE)}`);
  }
  const subtitlesFilter = `subtitles=${options.join(":")}`;

  const start = Math.max(0, Math.round(trimStartSeconds * 1000) / 1000);
  if (start === 0) return [subtitlesFilter];
  return [`setpts=PTS+${start}/TB`, subtitlesFilter, "setpts=PTS-STARTPTS"];
}
