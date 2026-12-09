import { DEFAULT_OUTPUT_FORMAT, DEFAULT_START_TIME } from "./constants";
import {
  loadExportSettingsFromPreferences,
  readCropModeDefaultPreference,
  readOutputDirPreference,
} from "./plugin-preferences";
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
  outputDir: string | null;
  outputFilename: string = "";
  useCrop: boolean = false;
  showHud: boolean = false;
  previewCrop: boolean = false;
  previewLoop: boolean = false;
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
    this.outputDir = readOutputDirPreference();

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

  getResolvedOutputDir(): string | null {
    if (this.outputDir && this.outputDir.trim().length > 0) {
      return this.outputDir.trim();
    }
    return readOutputDirPreference() ?? this.getInputFileDirectory();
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
      const tracks = mpv.getNative<Array<Record<string, any>>>("track-list");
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
      return extAudio ? extAudio["external-filename"].trim() : null;
    } catch {
      return null;
    }
  }

  getInputUrl(): string {
    return core.status.url || mpv.getString("path") || "";
  }

  isNetworkUrl(): boolean {
    const url = this.getInputUrl().toLowerCase();
    return url.startsWith("http://") || url.startsWith("https://");
  }

  getDefaultOutputFilename(): string {
    const fn = this.getCurrentFilename();
    const ext = this.outputFormat || DEFAULT_OUTPUT_FORMAT;
    if (this.isNetworkUrl()) {
      try {
        const cleanUrl = fn.split("?")[0].split("#")[0];
        const lastPart = cleanUrl.substring(cleanUrl.lastIndexOf("/") + 1);
        if (lastPart && lastPart.includes(".")) {
          const dotIdx = lastPart.lastIndexOf(".");
          return `${lastPart.substring(0, dotIdx)}.output.${ext}`;
        }
      } catch {
        // Fallback to generic output name
      }
      return `output.${ext}`;
    }
    return `${fn}.output.${ext}`;
  }

  getInputFileDirectory(): string | null {
    const url = core.status.url;
    if (!url || !url.startsWith("file://")) return null;

    const decodedPath = decodeURIComponent(url.replace("file://", ""));
    return decodedPath.substring(0, decodedPath.lastIndexOf("/"));
  }

}
