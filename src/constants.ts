import { VideoCodec, AudioCodec, OutputFormat, QualityPreset, ScalePreset } from "./types";

export const REGEX_WHITESPACE = /\s/g;
export const DEFAULT_START_TIME = "00:00:00.000";
export const VIDEO_EXTENSIONS =
  /[-\w\s\.]+\.(mp4|webm|mkv|avi|m4v|mov|flv|ogv|3gp|wmv|mts|m2ts|ts)/gim;

export interface CodecOptionConfig {
  encoder: string;
  qualityFlag?: "-crf" | "-q:v";
  qualityValue?: number;
  preset?: string;
  tag?: string;
  isCopy?: boolean;
}

export const DEFAULT_CODEC: VideoCodec = "x264";

export const CODEC_CONFIGS: Record<VideoCodec, CodecOptionConfig> = {
  x264: {
    encoder: "libx264",
    qualityFlag: "-crf",
    qualityValue: 17,
    preset: "fast",
  },
  x265: {
    encoder: "libx265",
    qualityFlag: "-crf",
    qualityValue: 22,
    preset: "fast",
    tag: "hvc1",
  },
  h264_videotoolbox: {
    encoder: "h264_videotoolbox",
    qualityFlag: "-q:v",
    qualityValue: 75,
  },
  hevc_videotoolbox: {
    encoder: "hevc_videotoolbox",
    qualityFlag: "-q:v",
    qualityValue: 75,
    tag: "hvc1",
  },
  copy: {
    encoder: "copy",
    isCopy: true,
  },
};

export function isValidVideoCodec(value: unknown): value is VideoCodec {
  return (
    typeof value === "string" &&
    Object.prototype.hasOwnProperty.call(CODEC_CONFIGS, value)
  );
}

export interface AudioCodecOptionConfig {
  args: string[];
}

export const DEFAULT_AUDIO_CODEC: AudioCodec = "aac";

export const AUDIO_CODEC_CONFIGS: Record<AudioCodec, AudioCodecOptionConfig> = {
  aac: { args: ["-c:a", "aac", "-ac", "2"] },
  copy: { args: ["-c:a", "copy"] },
  alac: { args: ["-c:a", "alac"] },
  libopus: { args: ["-c:a", "libopus", "-b:a", "128k"] },
  libmp3lame: { args: ["-c:a", "libmp3lame", "-q:a", "2"] },
  none: { args: ["-an"] },
};

export function isValidAudioCodec(value: unknown): value is AudioCodec {
  return (
    typeof value === "string" &&
    Object.prototype.hasOwnProperty.call(AUDIO_CODEC_CONFIGS, value)
  );
}

export const DEFAULT_OUTPUT_FORMAT: OutputFormat = "mp4";
export const VALID_OUTPUT_FORMATS: OutputFormat[] = ["mp4", "mkv", "mov", "gif", "webm"];
export function isValidOutputFormat(value: unknown): value is OutputFormat {
  return typeof value === "string" && VALID_OUTPUT_FORMATS.includes(value as OutputFormat);
}

export const DEFAULT_QUALITY_PRESET: QualityPreset = "high";
export const QUALITY_VALUES: Record<Exclude<VideoCodec, "copy">, Record<QualityPreset, number>> = {
  x264: { high: 17, balanced: 21, compact: 25 },
  x265: { high: 22, balanced: 26, compact: 30 },
  h264_videotoolbox: { high: 75, balanced: 60, compact: 45 },
  hevc_videotoolbox: { high: 75, balanced: 60, compact: 45 },
};
export function isValidQualityPreset(value: unknown): value is QualityPreset {
  return value === "high" || value === "balanced" || value === "compact";
}

export const DEFAULT_SCALE_PRESET: ScalePreset = "original";
export const SCALE_FILTERS: Record<ScalePreset, string | null> = {
  original: null,
  "1080p": "scale=-2:1080",
  "720p": "scale=-2:720",
  "480p": "scale=-2:480",
  "50%": "scale=trunc(iw/4)*2:trunc(ih/4)*2",
};
export function isValidScalePreset(value: unknown): value is ScalePreset {
  return (
    typeof value === "string" &&
    Object.prototype.hasOwnProperty.call(SCALE_FILTERS, value)
  );
}

export const DEFAULT_GIF_FPS = 15;
export const DEFAULT_GIF_SPEED = 1;
export const DEFAULT_GIF_MAX_DIMENSION = 540;

export function isValidGifFps(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value > 0 && value <= 60;
}

export function isValidGifSpeed(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value > 0 && value <= 10;
}

export function isValidGifMaxDimension(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 4320;
}

export const DEFAULT_WEBM_TARGET_SIZE_KB = 4000;
export const WEBM_AUDIO_BITRATE_KBPS = 64;

export function isValidWebmTargetSizeKb(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 100 && value <= 10_000_000;
}

export const FFMPEG_DEFAULTS = {
  codec: "libx264",
  crf: 17,
  preset: "fast",
  audioCodec: "aac",
  container: "mp4",
};
