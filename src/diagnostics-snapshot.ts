import pluginManifest from "../Info.json";
import { MISSING_OUTPUT_DIRECTORY_ERROR } from "./command-builder";
import { readFFMPEGPathPreference } from "./plugin-preferences";
import { MISSING_SUBTITLES_FILTER_ERROR } from "./ffmpeg-subtitle-support";
import { PluginWindowContext, getKnownSubtitleBurnSupport } from "./plugin-window-context";
import { DiagnosticsSnapshot, FFMPEGPathSource } from "./types";
import { getVideoTrackInfo } from "./video-info";

const { core, mpv } = iina;

/** Reads an mpv string property; empty, missing or unreadable values become null. */
function readMpvString(name: string): string | null {
  try {
    const value = mpv.getString(name);
    return value ? value : null;
  } catch {
    return null;
  }
}

/**
 * Reads an mpv number property that is only meaningful when positive (sizes, durations, rates).
 * mpv reports unavailable numbers as 0, so zero, negative, non-finite or unreadable become null.
 */
function readPositiveMpvNumber(name: string): number | null {
  try {
    const value = mpv.getNumber(name);
    return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : null;
  } catch {
    return null;
  }
}

/**
 * Builds the debug diagnostics snapshot for this window: versions, input, video, audio, and
 * where/whether the next export would run. Read-only: never changes state or shows an OSD.
 */
export function buildDiagnosticsSnapshot(ctx: PluginWindowContext): DiagnosticsSnapshot {
  const { appState, videoProcessor } = ctx;
  const versions = core.getVersion();

  const preferencePath = readFFMPEGPathPreference();
  const ffmpegPath = preferencePath ?? ctx.discoveredFFMPEGPath;
  const ffmpegPathSource: FFMPEGPathSource = preferencePath
    ? "preference"
    : ctx.discoveredFFMPEGPath
      ? "discovered"
      : "none";

  const width = core.status.videoWidth || 0;
  const height = core.status.videoHeight || 0;
  const videoTrack = width > 0 ? getVideoTrackInfo() : null;
  const audioCodec = readMpvString("audio-codec-name");
  const audioTrackCount = core.audio.tracks?.length ?? 0;

  // The checks run-ffmpeg (FFmpeg path) and prepareExecutionTarget (validate, output folder) make.
  const outputPath = videoProcessor.commandBuilder.previewOutputPath();
  const problems = videoProcessor.commandBuilder.validate();
  if (!outputPath) problems.push(MISSING_OUTPUT_DIRECTORY_ERROR);
  if (!ffmpegPath) problems.push("No FFmpeg path is set");
  if (appState.burnSubtitles && getKnownSubtitleBurnSupport(ctx) === false) problems.push(MISSING_SUBTITLES_FILTER_ERROR);

  return {
    versions: {
      plugin: String(pluginManifest.version),
      iina: versions.iina,
      iinaBuild: versions.build,
      mpv: versions.mpv,
      mpvFFmpeg: readMpvString("ffmpeg-version"),
    },
    input: {
      url: appState.getInputUrl(),
      isNetwork: appState.isNetworkUrl(),
      container: readMpvString("file-format"),
      fileSizeBytes: readPositiveMpvNumber("file-size"),
      durationSeconds: readPositiveMpvNumber("duration"),
    },
    video:
      width > 0
        ? {
            ...(videoTrack ?? {}),
            width,
            height,
            rotation: readPositiveMpvNumber("video-params/rotate"),
            sigPeak: readPositiveMpvNumber("video-params/sig-peak"),
            isHDR: appState.isHDR,
          }
        : null,
    audio:
      audioTrackCount > 0 || audioCodec
        ? {
            trackCount: audioTrackCount,
            codec: audioCodec,
            channels: readMpvString("audio-params/hr-channels"),
            sampleRateHz: readPositiveMpvNumber("audio-params/samplerate"),
          }
        : null,
    exportTarget: {
      ffmpegPath,
      ffmpegPathSource,
      outputPath,
      problems,
    },
  };
}
