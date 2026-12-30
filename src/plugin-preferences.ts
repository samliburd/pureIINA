import {
  DEFAULT_AUDIO_CODEC,
  DEFAULT_CODEC,
  DEFAULT_GIF_FPS,
  DEFAULT_GIF_MAX_DIMENSION,
  DEFAULT_GIF_SPEED,
  DEFAULT_QUALITY_PRESET,
  DEFAULT_SCALE_PRESET,
  DEFAULT_WEBM_TARGET_SIZE_KB,
  isValidAudioCodec,
  isValidGifFps,
  isValidGifMaxDimension,
  isValidGifSpeed,
  isValidQualityPreset,
  isValidScalePreset,
  isValidVideoCodec,
  isValidWebmTargetSizeKb,
} from "./constants";
import { AudioCodec, QualityPreset, ScalePreset, VideoCodec } from "./types";

const { preferences, file, utils } = iina;

/**
 * IINA plugin preference keys. Each must match a key in Info.json `preferenceDefaults`
 * (and the `data-pref-key` attribute in preferences.html where the setting is exposed there).
 * Preferences are shared by every player window's plugin instance.
 */
export const PLUGIN_PREFERENCE_KEYS = {
  ffmpegPath: "ffmpeg_path",
  ffmpegSetupPrompted: "ffmpeg_setup_prompted",
  outputDir: "output_dir",
  onlineOutputDir: "online_output_dir",
  cropModeDefault: "crop_mode_default",
  debugMode: "debug_mode",
  debugCmdFind: "debug_cmd_find",
  debugCmdReplace: "debug_cmd_replace",
  codec: "codec",
  audioCodec: "audio_codec",
  qualityPreset: "quality_preset",
  scalePreset: "scale_preset",
  gifFps: "gif_fps",
  gifSpeed: "gif_speed",
  gifMaxDimension: "gif_max_dimension",
  webmTargetSizeKb: "webm_target_size_kb",
} as const;

/**
 * Export choices made in the sidebar that persist across player windows and launches.
 * The output format is deliberately not persisted: every new window starts on MP4
 * (DEFAULT_OUTPUT_FORMAT) and a format chosen in the sidebar lasts only for that window.
 */
export interface ExportSettings {
  codec: VideoCodec;
  audioCodec: AudioCodec;
  qualityPreset: QualityPreset;
  scalePreset: ScalePreset;
  gifFps: number;
  gifSpeed: number;
  gifMaxDimension: number;
  webmTargetSizeKb: number;
}

function flushPluginPreferences(): void {
  if (typeof preferences.sync === "function") {
    preferences.sync();
  }
}

function readTrimmedStringPreference(key: string): string | null {
  const value = preferences.get(key);
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function readValidatedPreference<T>(key: string, isValid: (value: unknown) => value is T, fallback: T): T {
  const value = preferences.get(key);
  return isValid(value) ? value : fallback;
}

function readValidatedNumberPreference(key: string, isValid: (value: unknown) => value is number, fallback: number): number {
  const value = Number(preferences.get(key));
  return isValid(value) ? value : fallback;
}

/** Loads the persisted export settings, falling back to defaults for missing or invalid values. */
export function loadExportSettingsFromPreferences(): ExportSettings {
  const keys = PLUGIN_PREFERENCE_KEYS;
  return {
    codec: readValidatedPreference(keys.codec, isValidVideoCodec, DEFAULT_CODEC),
    audioCodec: readValidatedPreference(keys.audioCodec, isValidAudioCodec, DEFAULT_AUDIO_CODEC),
    qualityPreset: readValidatedPreference(keys.qualityPreset, isValidQualityPreset, DEFAULT_QUALITY_PRESET),
    scalePreset: readValidatedPreference(keys.scalePreset, isValidScalePreset, DEFAULT_SCALE_PRESET),
    gifFps: readValidatedNumberPreference(keys.gifFps, isValidGifFps, DEFAULT_GIF_FPS),
    gifSpeed: readValidatedNumberPreference(keys.gifSpeed, isValidGifSpeed, DEFAULT_GIF_SPEED),
    gifMaxDimension: readValidatedNumberPreference(keys.gifMaxDimension, isValidGifMaxDimension, DEFAULT_GIF_MAX_DIMENSION),
    webmTargetSizeKb: readValidatedNumberPreference(keys.webmTargetSizeKb, isValidWebmTargetSizeKb, DEFAULT_WEBM_TARGET_SIZE_KB),
  };
}

/** Persists the given (already validated) export settings and flushes preferences once. */
export function saveExportSettingsToPreferences(changed: Partial<ExportSettings>): void {
  for (const name of Object.keys(changed) as Array<keyof ExportSettings>) {
    const value = changed[name];
    if (value !== undefined) {
      preferences.set(PLUGIN_PREFERENCE_KEYS[name], value);
    }
  }
  flushPluginPreferences();
}

/**
 * Reads the saved FFmpeg binary path, or null when unset or the file no longer exists.
 * Read at use time (not cached) so a path saved in another player window takes effect here.
 */
export function readFFMPEGPathPreference(): string | null {
  const path = readTrimmedStringPreference(PLUGIN_PREFERENCE_KEYS.ffmpegPath);
  return path && file.exists(path) ? path : null;
}

/**
 * Validates that the FFmpeg binary exists, then saves it as the FFmpeg path preference and
 * marks first-run setup as done. Returns false (saving nothing) when the file is missing.
 */
export function saveFFMPEGPathPreference(newPath: string): boolean {
  const trimmedPath = typeof newPath === "string" ? newPath.trim() : "";
  if (!trimmedPath || !file.exists(trimmedPath)) {
    return false;
  }
  preferences.set(PLUGIN_PREFERENCE_KEYS.ffmpegPath, trimmedPath);
  preferences.set(PLUGIN_PREFERENCE_KEYS.ffmpegSetupPrompted, true);
  flushPluginPreferences();
  return true;
}

/** Whether the first-run FFmpeg setup card has been completed or dismissed. */
export function isFFMPEGSetupPrompted(): boolean {
  return Boolean(preferences.get(PLUGIN_PREFERENCE_KEYS.ffmpegSetupPrompted));
}

/** Marks the first-run FFmpeg setup card as completed or dismissed. */
export function markFFMPEGSetupPrompted(): void {
  preferences.set(PLUGIN_PREFERENCE_KEYS.ffmpegSetupPrompted, true);
  flushPluginPreferences();
}

/** Expands a leading `~` to the home folder and drops trailing slashes. FFmpeg runs without a shell, so `~` is never expanded for it. */
function expandHomeFolderPath(path: string): string {
  // IINA's resolvePath only accepts the "~/" form, not a bare "~".
  const expanded = path === "~" || path.startsWith("~/") ? utils.resolvePath(path === "~" ? "~/" : path) : path;
  return expanded.replace(/(.)\/+$/, "$1");
}

/** Reads the default output directory for local files, or null when unset. */
export function readOutputDirPreference(): string | null {
  const path = readTrimmedStringPreference(PLUGIN_PREFERENCE_KEYS.outputDir);
  return path ? expandHomeFolderPath(path) : null;
}

/** Reads the default output directory for online content (network streams, including LAN servers). The home folder when unset. */
export function readOnlineOutputDirPreference(): string {
  return expandHomeFolderPath(readTrimmedStringPreference(PLUGIN_PREFERENCE_KEYS.onlineOutputDir) ?? "~");
}

/** Whether crop mode should start enabled for each newly loaded file. */
export function readCropModeDefaultPreference(): boolean {
  return Boolean(preferences.get(PLUGIN_PREFERENCE_KEYS.cropModeDefault));
}

/**
 * Applies the hidden debug find/replace rewrite to the displayed command
 * (only when debug_mode is on and debug_cmd_find is non-empty).
 */
export function applyDebugCommandRewrite(command: string): string {
  if (!preferences.get(PLUGIN_PREFERENCE_KEYS.debugMode)) return command;
  const findStr = preferences.get(PLUGIN_PREFERENCE_KEYS.debugCmdFind);
  if (typeof findStr !== "string" || findStr.length === 0) return command;
  const replaceVal = preferences.get(PLUGIN_PREFERENCE_KEYS.debugCmdReplace);
  const replaceStr = typeof replaceVal === "string" ? replaceVal : "";
  return command.split(findStr).join(replaceStr);
}
