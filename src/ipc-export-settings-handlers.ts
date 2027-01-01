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
  refreshSubtitleBurnSupport,
} from "./plugin-window-context";
import { SidebarToBackendMessages } from "./types";
import { UserPrompts } from "./utils";

const { core, file, utils } = iina;

/** Reads one setting from a message payload into `changed` when it passes validation. */
type SettingReader = (payload: object | null | undefined, changed: Partial<ExportSettings>) => void;

/**
 * Builds a reader for the export setting `key`: it takes `payload[key]` only if `isValid` accepts
 * it (optionally normalised), and otherwise leaves `changed` alone so invalid input changes nothing.
 */
function savedSetting<Key extends keyof ExportSettings>(
  key: Key,
  isValid: (value: unknown) => value is ExportSettings[Key],
  normalize: (value: ExportSettings[Key]) => ExportSettings[Key] = (value) => value,
): SettingReader {
  return (payload, changed) => {
    const value: unknown = payload ? Reflect.get(payload, key) : undefined;
    if (isValid(value)) changed[key] = normalize(value);
  };
}

/** Opens the output folder (output directory) dialog and uses the chosen folder for this window's exports. */
export function chooseOutputDirForWindow(ctx: PluginWindowContext): void {
  // Note: IINA 1.5.2 never settles chooseFile() when the panel is cancelled.
  void UserPrompts.promptOutputDir().then((newDir) => {
    if (newDir) {
      ctx.appState.outputDir = newDir;
      core.osd(`Output directory: ${newDir}`);
      broadcastClipboardCommand(ctx);
      postSidebarSyncState(ctx);
    }
  });
}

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

  /** Registers `channel` so each listed setting in its payload that passes its guard is applied and saved. */
  const onSavedSettings = <Channel extends keyof SidebarToBackendMessages>(
    channel: Channel,
    ...readers: SettingReader[]
  ) => {
    onSidebarMessage(channel, (data) => {
      const changed: Partial<ExportSettings> = {};
      for (const read of readers) read(data, changed);
      if (Object.keys(changed).length > 0) applyExportSettings(changed);
    });
  };

  onSavedSettings("set-codec", savedSetting("codec", isValidVideoCodec));
  onSavedSettings("set-audio-codec", savedSetting("audioCodec", isValidAudioCodec));
  onSavedSettings("set-quality-preset", savedSetting("qualityPreset", isValidQualityPreset));
  onSavedSettings("set-scale-preset", savedSetting("scalePreset", isValidScalePreset));
  onSavedSettings(
    "set-gif-settings",
    savedSetting("gifFps", isValidGifFps),
    savedSetting("gifSpeed", isValidGifSpeed),
    savedSetting("gifMaxDimension", isValidGifMaxDimension),
  );
  onSavedSettings("set-webm-target-size", savedSetting("webmTargetSizeKb", isValidWebmTargetSizeKb, Math.round));

  onSidebarMessage("set-output-format", (data) => {
    // Applies to this window only; not saved, so new windows always start on MP4.
    if (isValidOutputFormat(data?.outputFormat)) {
      appState.outputFormat = data.outputFormat;
      broadcastClipboardCommand(ctx);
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
    void refreshSubtitleBurnSupport(ctx);
  });

  onSidebarMessage("set-filename", (data) => {
    appState.outputFilename = data.filename;
    broadcastClipboardCommand(ctx);
  });

  onSidebarMessage("set-output-dir", () => chooseOutputDirForWindow(ctx));

  onSidebarMessage("get-command", () => broadcastClipboardCommand(ctx));

  onSidebarMessage("run-ffmpeg", () => {
    const ffmpegPath = getActiveFFMPEGPath(ctx);
    if (!ffmpegPath) {
      core.osd("FFmpeg not found! Please set the path first.");
      return;
    }
    void runFFMPEGExport(ctx.appState, ctx.videoProcessor.commandBuilder, ffmpegPath, () =>
      refreshSubtitleBurnSupport(ctx),
    );
  });

  onSidebarMessage("reveal-output", async (data) => {
    if (data?.path && typeof data.path === "string" && file.exists(data.path)) {
      await utils.exec("/usr/bin/open", ["-R", data.path]);
    } else {
      core.osd("Output file not found");
    }
  });
}
