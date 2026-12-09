import {
  DEFAULT_START_TIME,
  DEFAULT_CODEC,
  isValidVideoCodec,
  DEFAULT_AUDIO_CODEC,
  isValidAudioCodec,
  DEFAULT_OUTPUT_FORMAT,
  DEFAULT_QUALITY_PRESET,
  DEFAULT_SCALE_PRESET,
  DEFAULT_GIF_FPS,
  DEFAULT_GIF_SPEED,
  DEFAULT_GIF_MAX_DIMENSION,
  isValidGifFps,
  isValidGifSpeed,
  isValidGifMaxDimension,
  DEFAULT_WEBM_TARGET_SIZE_KB,
  isValidWebmTargetSizeKb,
} from "./constants";
import { TimeUtils } from "./utils";
import {
  Dimensions,
  Rect,
  VideoCodec,
  AudioCodec,
  OutputFormat,
  QualityPreset,
  ScalePreset,
} from "./types";

const { core, preferences, mpv } = iina;

/**
 * Holds per-window plugin state, crop geometry, cached media properties, and export settings.
 */
export class AppState {
  dimensions: Dimensions | null = null;
  frame: Rect | null = null;
  scale: number | null = null;
  offsetX: number = 0;
  offsetY: number = 0;
  rectangleCoordinates: Rect | null = null;
  normalizedCoordinates: Rect | null = null;
  isHidden: boolean = true;
  timeArr: string[];
  outputDir: string | null;
  outputFilename: string = "";
  useCrop: boolean = false;
  showHud: boolean = false;
  previewCrop: boolean = false;
  previewLoop: boolean = false;
  startTime: string;
  endTime: string;
  isHDR: boolean = false;
  cachedVideoAspect: number | null = null;
  videoParamsLoaded: boolean = false;
  codec: VideoCodec = DEFAULT_CODEC;
  audioCodec: AudioCodec = DEFAULT_AUDIO_CODEC;
  outputFormat: OutputFormat = DEFAULT_OUTPUT_FORMAT;
  qualityPreset: QualityPreset = DEFAULT_QUALITY_PRESET;
  scalePreset: ScalePreset = DEFAULT_SCALE_PRESET;
  gifFps: number = DEFAULT_GIF_FPS;
  gifSpeed: number = DEFAULT_GIF_SPEED;
  gifMaxDimension: number = DEFAULT_GIF_MAX_DIMENSION;
  webmTargetSizeKb: number = DEFAULT_WEBM_TARGET_SIZE_KB;
  tlsVerify: boolean = true;

  constructor() {
    this.dimensions = null;
    this.frame = null;
    this.scale = null;
    this.rectangleCoordinates = null;
    this.normalizedCoordinates = null;
    this.isHidden = true;
    this.timeArr = [DEFAULT_START_TIME, this.getFormattedDuration()];

    const prefOutputDir = preferences.get("output_dir");
    if (prefOutputDir && typeof prefOutputDir === "string" && prefOutputDir.trim().length > 0) {
      this.outputDir = prefOutputDir.trim();
    } else {
      this.outputDir = null;
    }

    this.outputFilename = "";

    const defaultCrop = preferences.get("crop_mode_default");
    this.useCrop = Boolean(defaultCrop);
    this.showHud = Boolean(defaultCrop);

    this.startTime = DEFAULT_START_TIME;
    this.endTime = this.getFormattedDuration();

    const savedCodec = preferences.get("codec") || preferences.get("video_codec");
    if (isValidVideoCodec(savedCodec)) {
      this.codec = savedCodec;
    } else {
      this.codec = DEFAULT_CODEC;
    }

    const savedAudioCodec = preferences.get("audio_codec");
    if (isValidAudioCodec(savedAudioCodec)) {
      this.audioCodec = savedAudioCodec;
    } else {
      this.audioCodec = DEFAULT_AUDIO_CODEC;
    }

    this.outputFormat = DEFAULT_OUTPUT_FORMAT;
    this.qualityPreset = DEFAULT_QUALITY_PRESET;
    this.scalePreset = DEFAULT_SCALE_PRESET;

    const savedGifFps = Number(preferences.get("gif_fps"));
    this.gifFps = isValidGifFps(savedGifFps) ? savedGifFps : DEFAULT_GIF_FPS;

    const savedGifSpeed = Number(preferences.get("gif_speed"));
    this.gifSpeed = isValidGifSpeed(savedGifSpeed) ? savedGifSpeed : DEFAULT_GIF_SPEED;

    const savedGifMaxDim = Number(preferences.get("gif_max_dimension"));
    this.gifMaxDimension = isValidGifMaxDimension(savedGifMaxDim)
      ? savedGifMaxDim
      : DEFAULT_GIF_MAX_DIMENSION;

    const savedWebmTarget = Number(preferences.get("webm_target_size_kb"));
    this.webmTargetSizeKb = isValidWebmTargetSizeKb(savedWebmTarget)
      ? savedWebmTarget
      : DEFAULT_WEBM_TARGET_SIZE_KB;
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
    const prefOutputDir = preferences.get("output_dir");
    if (prefOutputDir && typeof prefOutputDir === "string" && prefOutputDir.trim().length > 0) {
      return prefOutputDir.trim();
    }
    return this.getInputFileDirectory();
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

  reset(): void {
    // Legacy reset properties removed
  }
}
