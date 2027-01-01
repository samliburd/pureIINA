import { DEFAULT_OUTPUT_FORMAT, DEFAULT_START_TIME } from "./constants";
import {
  loadExportSettingsFromPreferences,
  readCropModeDefaultPreference,
  readOnlineOutputDirPreference,
  readOutputDirPreference,
} from "./plugin-preferences";
import { buildDefaultOutputFilename } from "./output-filename";
import { TimeUtils } from "./utils";
import { TrimRange, mergeTrimSegments, sortTrimSegments } from "./trim-segments";
import { MpvTrackListEntry, SelectedSubtitleTrack, resolveSelectedSubtitleTrack } from "./subtitle-burn";
import {
  Dimensions,
  Rect,
  VideoCodec,
  AudioCodec,
  OutputFormat,
  QualityPreset,
  ScalePreset,
  TrimSegment,
} from "./types";

const { core, mpv } = iina;

/**
 * Holds per-window plugin state, crop geometry, cached media properties, and export settings.
 */
export class AppState {
  dimensions: Dimensions | null = null;
  frame: Rect | null = null;
  scale: number | null = null;
  offsetX: number = 0;
  offsetY: number = 0;
  normalizedCoordinates: Rect | null = null;
  /** Trim segments in video order; always at least one. Window-only, never persisted. */
  segments: TrimSegment[] = [];
  /** The segment that Set Start, Set End and the skip actions use. */
  selectedSegmentId: number = 0;
  private nextSegmentId: number = 1;
  /** Output folder chosen in the sidebar for this window; null uses the preferences. */
  outputDir: string | null = null;
  outputFilename: string = "";
  useCrop: boolean = false;
  showHud: boolean = false;
  previewCrop: boolean = false;
  previewLoop: boolean = false;
  /** Whether the keyboard shortcuts list is shown over the video. */
  showKeybindsOverlay: boolean = false;
  isHDR: boolean = false;
  cachedVideoAspect: number | null = null;
  videoParamsLoaded: boolean = false;
  codec: VideoCodec;
  audioCodec: AudioCodec;
  outputFormat: OutputFormat;
  qualityPreset: QualityPreset;
  scalePreset: ScalePreset;
  gifFps: number;
  gifSpeed: number;
  gifMaxDimension: number;
  webmTargetSizeKb: number;
  tlsVerify: boolean = true;
  /** Burn the subtitle track selected in mpv into the export. Window-only, never persisted. */
  burnSubtitles: boolean = false;

  constructor() {
    this.resetSegments();

    const cropModeDefault = readCropModeDefaultPreference();
    this.useCrop = cropModeDefault;
    this.showHud = cropModeDefault;

    const exportSettings = loadExportSettingsFromPreferences();
    this.codec = exportSettings.codec;
    this.audioCodec = exportSettings.audioCodec;
    this.outputFormat = DEFAULT_OUTPUT_FORMAT; // never persisted: each window starts on MP4
    this.qualityPreset = exportSettings.qualityPreset;
    this.scalePreset = exportSettings.scalePreset;
    this.gifFps = exportSettings.gifFps;
    this.gifSpeed = exportSettings.gifSpeed;
    this.gifMaxDimension = exportSettings.gifMaxDimension;
    this.webmTargetSizeKb = exportSettings.webmTargetSizeKb;
  }

  /** Goes back to one segment covering the whole file. */
  resetSegments(): void {
    this.segments = [];
    this.addSegment(DEFAULT_START_TIME, this.getFormattedDuration());
  }

  /** Adds a segment and selects it. */
  addSegment(start: string, end: string): void {
    const id = this.nextSegmentId++;
    this.segments = sortTrimSegments([...this.segments, { id, start, end }]);
    this.selectedSegmentId = id;
  }

  getSelectedSegment(): TrimSegment {
    return this.segments.find((segment) => segment.id === this.selectedSegmentId) ?? this.segments[0];
  }

  /** Changes the selected segment's start or end, keeping the list in video order. */
  setSelectedSegmentTime(type: "start" | "end", time: string): void {
    const selectedId = this.getSelectedSegment().id;
    this.segments = sortTrimSegments(
      this.segments.map((segment) => (segment.id === selectedId ? { ...segment, [type]: time } : segment)),
    );
  }

  /** Removes a segment, selecting its neighbour if it was selected. The last one can't be removed. */
  removeSegment(id: number): boolean {
    const index = this.segments.findIndex((segment) => segment.id === id);
    if (index === -1 || this.segments.length === 1) return false;
    this.segments = this.segments.filter((segment) => segment.id !== id);
    if (this.selectedSegmentId === id) {
      this.selectedSegmentId = this.segments[Math.min(index, this.segments.length - 1)].id;
    }
    return true;
  }

  /** Ranges to export, in order. More than one means FFmpeg joins them. Never empty. */
  getExportRanges(): TrimRange[] {
    const ranges = mergeTrimSegments(this.segments);
    return ranges.length > 0 ? ranges : [this.getSelectedSegment()];
  }

  /**
   * Invalidates cached per-file mpv video parameters so the next update re-reads aspect ratio and HDR metadata.
   */
  invalidateMediaCache(): void {
    this.videoParamsLoaded = false;
    this.cachedVideoAspect = null;
  }

  /**
   * Output folder from the sidebar, else the preference for this kind of input: online content
   * has its own (home folder by default). Null means "next to the input file".
   */
  getConfiguredOutputDir(): string | null {
    if (this.outputDir && this.outputDir.trim().length > 0) {
      return this.outputDir.trim();
    }
    return this.isNetworkUrl() ? readOnlineOutputDirPreference() : readOutputDirPreference();
  }

  getResolvedOutputDir(): string | null {
    return this.getConfiguredOutputDir() ?? this.getInputFileDirectory();
  }

  getFormattedDuration(): string {
    return TimeUtils.secondsToISO(core.status.duration || 0);
  }

  getCurrentFilename(): string {
    return decodeURIComponent(core.status.url.replace("file://", ""));
  }

  getResolvedStreamInput(): string {
    const fallback = this.getCurrentFilename();
    try {
      const streamOpen = mpv.getString("stream-open-filename");
      if (
        streamOpen &&
        typeof streamOpen === "string" &&
        streamOpen.trim().length > 0 &&
        !streamOpen.startsWith("edl://")
      ) {
        const trimmed = streamOpen.trim();
        return trimmed.startsWith("file://")
          ? decodeURIComponent(trimmed.replace("file://", ""))
          : trimmed;
      }
    } catch {
      // Fallback to core.status.url
    }
    return fallback;
  }

  /** The subtitle track mpv is currently showing, resolved for burn-in, or null when subtitles are off. */
  getSelectedSubtitleTrack(): SelectedSubtitleTrack | null {
    try {
      const tracks = mpv.getNative<MpvTrackListEntry[]>("track-list");
      if (!Array.isArray(tracks)) return null;
      return resolveSelectedSubtitleTrack(tracks, mpv.getString("sid") || "", this.getResolvedStreamInput());
    } catch {
      return null;
    }
  }

  /** Whether the video file itself has audio (not counting separately loaded audio files). */
  hasEmbeddedAudio(): boolean {
    try {
      const tracks = mpv.getNative<MpvTrackListEntry[]>("track-list");
      if (Array.isArray(tracks)) {
        return tracks.some((track) => track && track.type === "audio" && !track.external);
      }
    } catch {}
    return (core.audio.tracks?.length ?? 1) > 0;
  }

  getExternalAudioStreamUrl(): string | null {
    if (this.audioCodec === "none" || this.outputFormat === "gif") return null;
    try {
      const tracks = mpv.getNative<MpvTrackListEntry[]>("track-list");
      if (!Array.isArray(tracks)) return null;
      const extAudio = tracks.find(
        (t) =>
          t &&
          t.type === "audio" &&
          t.selected === true &&
          t.external === true &&
          typeof t["external-filename"] === "string" &&
          t["external-filename"].trim().length > 0 &&
          !t["external-filename"].startsWith("edl://"),
      );
      return extAudio?.["external-filename"] ? extAudio["external-filename"].trim() : null;
    } catch {
      return null;
    }
  }

  getInputUrl(): string {
    return core.status.url || mpv.getString("path") || "";
  }

  /** Whether the input is online content: any URL scheme except file:// (http, https, rtsp, ...). */
  isNetworkUrl(): boolean {
    return /^(?!file:)[a-z][a-z0-9+.-]*:\/\//i.test(this.getInputUrl());
  }

  /**
   * Default output filename (name only) when the user hasn't typed one:
   * `<input name without extension>_<YYYYMMDD_HHMMSS>.<format extension>`.
   * The timestamp is the current local time, so each export gets a new name.
   */
  getDefaultOutputFilename(): string {
    const extension = this.outputFormat || DEFAULT_OUTPUT_FORMAT;
    return buildDefaultOutputFilename(this.getCurrentFilename(), extension, new Date());
  }
  getInputFileDirectory(): string | null {
    const url = core.status.url;
    if (!url || !url.startsWith("file://")) return null;

    const decodedPath = decodeURIComponent(url.replace("file://", ""));
    return decodedPath.substring(0, decodedPath.lastIndexOf("/"));
  }

}
