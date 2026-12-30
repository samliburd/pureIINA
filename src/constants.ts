import { VideoCodec, AudioCodec, OutputFormat, QualityPreset, ScalePreset } from "./types";

export const REGEX_WHITESPACE = /\s/g;
export const DEFAULT_START_TIME = "00:00:00.000";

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

export const DEFAULT_GIF_FPS = 12;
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

/**
 * ASS style applied to burned-in text subtitles (SRT, WebVTT, mov_text…), matching the
 * author's mpv.conf. ASS/SSA tracks keep their own styling, as mpv does by default.
 *
 * mpv sizes are pixels at a 720-line window; FFmpeg renders non-ASS subtitles on a
 * 288-line canvas (PlayResY 288) scaled to the frame, so sizes are multiplied by 0.4:
 *   sub-font="Helvetica"                                     FontName=Helvetica
 *   sub-font-size=32                                         FontSize=12.8
 *   sub-color="#f8f8f8"                                      PrimaryColour=&H00F8F8F8 (&HAABBGGRR, 00 = opaque)
 *   sub-border-size=0.5, sub-border-color=0/0/0/1           Outline=0.2, OutlineColour=&H00000000
 *   sub-shadow-offset=1, sub-shadow-color=0/0/0/0.7         Shadow=0.4, BackColour=&H4C000000 (0.7 opacity)
 *   sub-pos=94 (+ mpv's default sub-margin-y=22)             Alignment=2, MarginV=26 (6% of 288 + 22 × 0.4)
 *   sub-use-margins=no                                       nothing: burned subtitles are always inside the video
 */
export const BURNED_SUBTITLE_FORCE_STYLE = [
  "FontName=Helvetica",
  "FontSize=12.8",
  "PrimaryColour=&H00F8F8F8",
  "OutlineColour=&H00000000",
  "BackColour=&H4C000000",
  "BorderStyle=1",
  "Outline=0.2",
  "Shadow=0.4",
  "Alignment=2",
  "MarginV=26",
].join(",");
