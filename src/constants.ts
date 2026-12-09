import { VideoCodec, AudioCodec } from "./types";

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

export const FFMPEG_DEFAULTS = {
  codec: "libx264",
  crf: 17,
  preset: "fast",
  audioCodec: "aac",
  container: "mp4",
};
