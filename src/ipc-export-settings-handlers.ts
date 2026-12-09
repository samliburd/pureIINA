import {
  isValidAudioCodec,
  isValidGifFps,
  isValidGifMaxDimension,
  isValidGifSpeed,
  isValidOutputFormat,
  isValidQualityPreset,
  isValidScalePreset,
  isValidVideoCodec,
  isValidWebmTargetSizeKb,
} from "./constants";
import { ExportSettings, saveExportSettingsToPreferences } from "./plugin-preferences";
import { runFFMPEGExport } from "./ffmpeg-export";
import { onSidebarMessage } from "./plugin-ipc-bridge";
import {
  PluginWindowContext,
  broadcastClipboardCommand,
  getActiveFFMPEGPath,
  postSidebarSyncState,
} from "./plugin-window-context";
import { UserPrompts } from "./utils";

const { core, file, utils } = iina;

/**
 * Registers sidebar handlers for export settings (codec, format, presets, GIF/WebM options,
 * filename, output folder, TLS), the command preview, running FFmpeg and revealing the output.
 * Valid export settings (except the output format) are saved to plugin preferences;
 * invalid values are ignored.
 */
export function registerExportSettingsHandlers(ctx: PluginWindowContext): void {
  const { appState } = ctx;

  /** Applies validated export settings to this window and saves them for future windows. */
  const applyExportSettings = (changed: Partial<ExportSettings>) => {
    Object.assign(appState, changed);
    saveExportSettingsToPreferences(changed);
    broadcastClipboardCommand(ctx);
  };

  onSidebarMessage("set-codec", (data) => {
    if (isValidVideoCodec(data?.codec)) applyExportSettings({ codec: data.codec });
  });

  onSidebarMessage("set-audio-codec", (data) => {
    if (isValidAudioCodec(data?.audioCodec)) applyExportSettings({ audioCodec: data.audioCodec });
  });

  onSidebarMessage("set-output-format", (data) => {
    // Applies to this window only; not saved, so new windows always start on MP4.
    if (isValidOutputFormat(data?.outputFormat)) {
      appState.outputFormat = data.outputFormat;
      broadcastClipboardCommand(ctx);
    }
  });

  onSidebarMessage("set-quality-preset", (data) => {
    if (isValidQualityPreset(data?.qualityPreset)) applyExportSettings({ qualityPreset: data.qualityPreset });
  });

  onSidebarMessage("set-scale-preset", (data) => {
    if (isValidScalePreset(data?.scalePreset)) applyExportSettings({ scalePreset: data.scalePreset });
  });

  onSidebarMessage("set-gif-settings", (data) => {
    const changed: Partial<ExportSettings> = {};
    if (isValidGifFps(data?.gifFps)) changed.gifFps = data.gifFps;
    if (isValidGifSpeed(data?.gifSpeed)) changed.gifSpeed = data.gifSpeed;
    if (isValidGifMaxDimension(data?.gifMaxDimension)) changed.gifMaxDimension = data.gifMaxDimension;
    if (Object.keys(changed).length > 0) applyExportSettings(changed);
  });

  onSidebarMessage("set-webm-target-size", (data) => {
    if (isValidWebmTargetSizeKb(data?.webmTargetSizeKb)) {
      applyExportSettings({ webmTargetSizeKb: Math.round(data.webmTargetSizeKb) });
    }
  });

  onSidebarMessage("set-tls-verify", (data) => {
    appState.tlsVerify = Boolean(data?.tlsVerify);
    broadcastClipboardCommand(ctx);
  });

  onSidebarMessage("set-burn-subtitles", (data) => {
    if (typeof data?.burnSubtitles !== "boolean") return;
    appState.burnSubtitles = data.burnSubtitles;
    broadcastClipboardCommand(ctx);
  });

  onSidebarMessage("set-filename", (data) => {
    appState.outputFilename = data.filename;
    broadcastClipboardCommand(ctx);
  });

  onSidebarMessage("set-output-dir", () => {
    // Note: IINA 1.5.2 never settles chooseFile() when the panel is cancelled.
    void UserPrompts.promptOutputDir().then((newDir) => {
      if (newDir) {
        appState.outputDir = newDir;
        core.osd(`Output directory: ${newDir}`);
        broadcastClipboardCommand(ctx);
        postSidebarSyncState(ctx);
      }
    });
  });

  onSidebarMessage("get-command", () => broadcastClipboardCommand(ctx));

  onSidebarMessage("run-ffmpeg", () => {
    const ffmpegPath = getActiveFFMPEGPath(ctx);
    if (!ffmpegPath) {
      core.osd("FFmpeg not found! Please set the path first.");
      return;
    }
    void runFFMPEGExport(ctx.appState, ctx.videoProcessor.commandBuilder, ffmpegPath);
  });

  onSidebarMessage("reveal-output", async (data) => {
    if (data?.path && typeof data.path === "string" && file.exists(data.path)) {
      await utils.exec("/usr/bin/open", ["-R", data.path]);
    } else {
      core.osd("Output file not found");
    }
  });
}
