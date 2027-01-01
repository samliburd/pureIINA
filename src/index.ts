/**
 * pureIINA plugin entry (one instance per player window, compiled to dist/index.js).
 * Wires window lifecycle events, menu items and the IPC handler modules together;
 * behaviour lives in the modules imported below.
 */
import { TimeUtils } from "./utils";
import { trimRangeSeconds } from "./trim-segments";
import { readCropModeDefaultPreference } from "./plugin-preferences";
import { invalidateVideoTrackInfoCache } from "./video-info";
import { isLocalNetworkUrl } from "./local-network-url";
import {
  SIDEBAR_PAGE_PATH,
  onSidebarMessage,
  setSidebarViewSyncBuilder,
} from "./plugin-ipc-bridge";
import { closeStandaloneSidebarWindow } from "./standalone-window";
import { registerPluginMenuItems } from "./plugin-menu-items";
import {
  PluginWindowContext,
  broadcastClipboardCommand,
  broadcastSegments,
  broadcastVideoState,
  buildSidebarSyncState,
  createPluginWindowContext,
  postSidebarSyncState,
} from "./plugin-window-context";
import { registerOverlayCropHandlers, registerPlaybackAndCropHandlers } from "./ipc-playback-crop-handlers";
import { registerExportSettingsHandlers } from "./ipc-export-settings-handlers";
import { registerSidebarViewHandlers } from "./ipc-sidebar-view-handlers";
import { registerDiagnosticsHandlers } from "./ipc-diagnostics-handlers";
import { initializeFFMPEGPathForWindow, registerFFMPEGSetupHandlers } from "./ipc-ffmpeg-setup-handlers";

const { core, event, sidebar, mpv, overlay } = iina;

const ctx = createPluginWindowContext();

/** Resets trim points, crop mode, loop preview and TLS verification for a newly loaded file. */
function resetStateForLoadedFile(ctx: PluginWindowContext): void {
  const { appState, videoProcessor } = ctx;
  appState.invalidateMediaCache();
  invalidateVideoTrackInfoCache();

  appState.resetSegments();
  // LAN servers (e.g. Plex) usually have certificates FFmpeg can't verify by IP address.
  appState.tlsVerify = !isLocalNetworkUrl(appState.getResolvedStreamInput());
  appState.previewCrop = false;
  videoProcessor.resetPreviewLoop();

  const cropModeDefault = readCropModeDefaultPreference();
  appState.useCrop = cropModeDefault;
  appState.showHud = cropModeDefault;
  ctx.syncCropMenuItem();

  broadcastSegments(ctx);
  broadcastVideoState(ctx);
  postSidebarSyncState(ctx);
  broadcastClipboardCommand(ctx);
}

/** Restarts playback at the trim start when loop preview is on and playback hits EOF. */
function restartLoopPreviewAtEof(ctx: PluginWindowContext): void {
  const { appState } = ctx;
  if (mpv.getFlag("eof-reached") && appState.previewLoop) {
    const [firstRange] = appState.getExportRanges();
    if (trimRangeSeconds(firstRange) > 0) {
      core.seekTo(TimeUtils.isoToSeconds(firstRange.start));
      core.resume();
    }
  }
}

event.on("iina.window-loaded", () => {
  sidebar.loadFile(SIDEBAR_PAGE_PATH);
  overlay.loadFile("dist/ui/overlay/index.html");

  event.on("iina.window-will-close", () => {
    ctx.isWindowClosing = true;
    closeStandaloneSidebarWindow();
  });

  initializeFFMPEGPathForWindow(ctx);
  registerPluginMenuItems(ctx);

  event.on("iina.file-loaded", () => {
    // IINA reuses a closed player window for the next file without emitting iina.window-loaded again.
    ctx.isWindowClosing = false;
    resetStateForLoadedFile(ctx);
  });

  setSidebarViewSyncBuilder(() => buildSidebarSyncState(ctx));
  onSidebarMessage("request-sync", () => postSidebarSyncState(ctx));
  registerPlaybackAndCropHandlers(ctx);
  registerExportSettingsHandlers(ctx);
  registerFFMPEGSetupHandlers(ctx);
  registerDiagnosticsHandlers(ctx);
  registerSidebarViewHandlers();

  event.on("iina.plugin-overlay-loaded", () => {
    registerOverlayCropHandlers(ctx);
    broadcastVideoState(ctx);
  });

  const rebroadcastVideoState = () => broadcastVideoState(ctx);
  event.on("iina.window-resized", rebroadcastVideoState);
  event.on("iina.window-moved", rebroadcastVideoState);
  event.on("iina.window-size-adjusted", rebroadcastVideoState);
  event.on("iina.window-fs.changed", rebroadcastVideoState);
  event.on("mpv.pause.changed", rebroadcastVideoState);
  event.on("mpv.eof-reached.changed", () => restartLoopPreviewAtEof(ctx));
  // Subtitle selection or tracks changed: refresh the sidebar's burn control and the command.
  const refreshSubtitleBurnState = () => {
    postSidebarSyncState(ctx);
    broadcastClipboardCommand(ctx);
  };
  event.on("mpv.sid.changed", refreshSubtitleBurnState);
  event.on("mpv.track-list.changed", refreshSubtitleBurnState);
});
