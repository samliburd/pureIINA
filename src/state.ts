import { DEFAULT_OUTPUT_FORMAT, DEFAULT_START_TIME } from "./constants";
import {
  loadExportSettingsFromPreferences,
  readCropModeDefaultPreference,
  readOnlineOutputDirPreference,
  readOutputDirPreference,
} from "./plugin-preferences";
import { buildDefaultOutputFilename } from "./output-filename";
import { TimeUtils } from "./utils";
import { MpvTrackListEntry, SelectedSubtitleTrack, resolveSelectedSubtitleTrack } from "./subtitle-burn";
import {
  Dimensions,
  Rect,
  VideoCodec,
  AudioCodec,
  OutputFormat,
  QualityPreset,
  ScalePreset,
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
  timeArr: string[];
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
    this.timeArr = [DEFAULT_START_TIME, this.getFormattedDuration()];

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
