import { AppState } from "./state";
import { VideoProcessor } from "./processor";
import { ffmpegSupportsSubtitleBurn } from "./ffmpeg-subtitle-support";
import { formatCropString } from "./crop-geometry";
import { getVideoTrackInfo } from "./video-info";
import { summarizeSubtitleTrack } from "./subtitle-burn";
import { applyDebugCommandRewrite, isFFMPEGSetupPrompted, readFFMPEGPathPreference } from "./plugin-preferences";
import { postToOverlay, postToSidebar } from "./plugin-ipc-bridge";
import { IPCCropUpdateMessage, IPCSyncStateMessage, IPCUpdateMessage } from "./types";

const { core, overlay } = iina;

/**
 * Per-player-window plugin context shared by the IPC handler modules.
 * IINA creates one plugin instance per player window, so each window gets its own context.
 */
export interface PluginWindowContext {
  appState: AppState;
  videoProcessor: VideoProcessor;
  /** True once `iina.window-will-close` fired; async work must stop posting to webviews. */
  isWindowClosing: boolean;
  /** FFmpeg auto-discovered in this window; not saved, so only used when no path preference exists. */
  discoveredFFMPEGPath: string | null;
  /** Changes when an FFmpeg download or update check starts, so an overtaken check stops reporting. */
  ffmpegSetupTaskId: number;
  /** Last check of whether an FFmpeg can burn subtitles, and which binary it was for. */
  subtitleBurnSupport: { ffmpegPath: string; isSupported: boolean | null } | null;
  /** Updates the "Toggle Crop Mode" menu tick; replaced by registerPluginMenuItems. */
  syncCropMenuItem: () => void;
}

/** Creates the plugin context for this player window. */
export function createPluginWindowContext(): PluginWindowContext {
  const appState = new AppState();
  return {
    appState,
    videoProcessor: new VideoProcessor(appState),
    isWindowClosing: false,
    discoveredFFMPEGPath: null,
    ffmpegSetupTaskId: 0,
    subtitleBurnSupport: null,
    syncCropMenuItem: () => {},
  };
}

/**
 * The FFmpeg binary to use now: the saved path preference (shared by all windows, read at use
 * time so a path saved in another window applies here) or this window's discovered path.
 */
export function getActiveFFMPEGPath(ctx: PluginWindowContext): string | null {
  return readFFMPEGPathPreference() ?? ctx.discoveredFFMPEGPath;
}

/** The last check's answer, if it was for the FFmpeg in use now; otherwise null (unknown). */
export function getKnownSubtitleBurnSupport(ctx: PluginWindowContext): boolean | null {
  const support = ctx.subtitleBurnSupport;
  return support && support.ffmpegPath === getActiveFFMPEGPath(ctx) ? support.isSupported : null;
}

/**
 * While Burn subtitles is on, checks that the FFmpeg in use can do it and tells the sidebar, which
 * warns when it can't. Call it when the option is turned on, the FFmpeg changes, or before an export.
 */
export async function refreshSubtitleBurnSupport(ctx: PluginWindowContext): Promise<boolean | null> {
  const ffmpegPath = getActiveFFMPEGPath(ctx);
  if (!ctx.appState.burnSubtitles || !ffmpegPath) return null;
  const isSupported = await ffmpegSupportsSubtitleBurn(ffmpegPath);
  // The user may have chosen another FFmpeg meanwhile, which starts its own check.
  if (ctx.isWindowClosing || ffmpegPath !== getActiveFFMPEGPath(ctx)) return isSupported;
  ctx.subtitleBurnSupport = { ffmpegPath, isSupported };
  postToSidebar("subtitle-burn-support", { ffmpegCanBurnSubtitles: isSupported });
  return isSupported;
}

/**
 * Sends the crop box to both webviews and shows the overlay (clickable) only while crop mode
 * or the HUD is on, or the keybinds list is open; otherwise hides it so clicks pass through to IINA.
 */
export function broadcastCropState(ctx: PluginWindowContext): void {
  const payload: IPCCropUpdateMessage = { cropBox: ctx.appState.normalizedCoordinates };
  postToSidebar("crop-update", payload);
  postToOverlay("crop-update", payload);

  if (ctx.appState.useCrop || ctx.appState.showHud || ctx.appState.showKeybindsOverlay) {
    overlay.show();
    overlay.setClickable(true);
  } else {
    overlay.hide();
    overlay.setClickable(false);
  }
}

/** Shows or hides the keyboard shortcuts (keybinds) list over the video. */
export function setKeybindsOverlayVisible(ctx: PluginWindowContext, visible: boolean): void {
  ctx.appState.showKeybindsOverlay = visible;
  postToOverlay("keybinds-overlay-update", { visible });
  broadcastCropState(ctx);
}

/** Recomputes video display geometry and sends video + crop state to both webviews. */
export function broadcastVideoState(ctx: PluginWindowContext): void {
  const { appState, videoProcessor } = ctx;
  videoProcessor.updateVideoVariables();

  const payload: IPCUpdateMessage = {
    videoFrame: core.window.frame,
    videoWidth: core.status.videoWidth || 0,
    videoHeight: core.status.videoHeight || 0,
    scale: appState.scale || 1,
    offsetX: appState.offsetX || 0,
    offsetY: appState.offsetY || 0,
    useCrop: appState.useCrop,
    showHud: appState.showHud,
    previewCrop: appState.previewCrop,
    previewLoop: appState.previewLoop,
    videoTrack: getVideoTrackInfo(),
    isPaused: core.status.paused,
    inputFileUrl: appState.getInputUrl(),
  };

  postToSidebar("video-update", payload);
  postToOverlay("video-update", payload);
  broadcastCropState(ctx);
}

/** Sends the trim segments and which one is selected to the sidebar. */
export function broadcastSegments(ctx: PluginWindowContext): void {
  const { segments, selectedSegmentId } = ctx.appState;
  postToSidebar("segments-update", { segments, selectedSegmentId });
}

/** Rebuilds the copy-paste FFmpeg command and sends it to the sidebar. */
export function broadcastClipboardCommand(ctx: PluginWindowContext): void {
  const input = ctx.appState.getResolvedStreamInput();
  const command = applyDebugCommandRewrite(ctx.videoProcessor.commandBuilder.buildClipboardCommand(input));
  postToSidebar("command-result", { command });
}

/** Builds the full sidebar state snapshot used by the request-sync -> sync-state handshake. */
export function buildSidebarSyncState(ctx: PluginWindowContext): IPCSyncStateMessage {
  const { appState } = ctx;
  return {
    startTime: appState.getSelectedSegment().start,
    endTime: appState.getSelectedSegment().end,
    segments: appState.segments,
    selectedSegmentId: appState.selectedSegmentId,
    filename: appState.outputFilename,
    useCrop: appState.useCrop,
    cropString: appState.normalizedCoordinates ? formatCropString(appState.normalizedCoordinates) : "",
    showHud: appState.showHud,
    previewCrop: appState.previewCrop,
    previewLoop: appState.previewLoop,
    ffmpegPath: getActiveFFMPEGPath(ctx),
    isPaused: core.status.paused,
    codec: appState.codec,
    audioCodec: appState.audioCodec,
    outputFormat: appState.outputFormat,
    qualityPreset: appState.qualityPreset,
    scalePreset: appState.scalePreset,
    gifFps: appState.gifFps,
    gifSpeed: appState.gifSpeed,
    gifMaxDimension: appState.gifMaxDimension,
    webmTargetSizeKb: appState.webmTargetSizeKb,
    inputFileUrl: appState.getInputUrl(),
    outputDir: appState.getConfiguredOutputDir() ?? "",
    tlsVerify: appState.tlsVerify,
    ffmpegSetupPrompted: isFFMPEGSetupPrompted(),
    burnSubtitles: appState.burnSubtitles,
    ffmpegCanBurnSubtitles: getKnownSubtitleBurnSupport(ctx),
    subtitleTrack: summarizeSubtitleTrack(appState.getSelectedSubtitleTrack()),
  };
}

/** Sends the full state snapshot to the sidebar. */
export function postSidebarSyncState(ctx: PluginWindowContext): void {
  postToSidebar("sync-state", buildSidebarSyncState(ctx));
}
