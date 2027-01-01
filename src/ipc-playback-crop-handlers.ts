import { onOverlayMessage, onSidebarMessage } from "./plugin-ipc-bridge";
import {
  PluginWindowContext,
  broadcastClipboardCommand,
  broadcastCropState,
  broadcastSegments,
  broadcastVideoState,
  setKeybindsOverlayVisible,
} from "./plugin-window-context";
import { IPCSetCropStringMessage } from "./types";

const { core, mpv } = iina;

/** Applies a `width:height:x:y` crop string from the sidebar or overlay, then rebroadcasts. */
function handleSetCropString(ctx: PluginWindowContext, data: IPCSetCropStringMessage): void {
  if (ctx.videoProcessor.setCropFromString(data.cropString)) {
    broadcastCropState(ctx);
    broadcastClipboardCommand(ctx);
  }
}

/** Sends changed trim segments to the sidebar, the loop preview and the copy-paste command. */
function applySegmentChange(ctx: PluginWindowContext): void {
  broadcastSegments(ctx);
  if (ctx.appState.previewLoop) {
    ctx.videoProcessor.applyPreviewLoop(false);
    broadcastVideoState(ctx);
  }
  broadcastClipboardCommand(ctx);
}

/** Sets the selected segment's start or end at the current playback position. */
export function handleSetTrimPoint(ctx: PluginWindowContext, type: "start" | "end"): void {
  const time = ctx.videoProcessor.setSelectedSegmentTimeToPlayhead(type);
  core.osd(type === "start" ? `Start time: ${time}` : `End time: ${time}`);
  applySegmentChange(ctx);
}

/**
 * Registers sidebar handlers for playback control (pause, seek, frame step), trim points
 * (set and skip to), trim segments, loop preview and crop mode.
 */
export function registerPlaybackAndCropHandlers(ctx: PluginWindowContext): void {
  const { appState, videoProcessor } = ctx;

  onSidebarMessage("toggle-pause", () => {
    if (core.status.paused) {
      core.resume();
    } else {
      core.pause();
    }
  });

  onSidebarMessage("seek", (data) => {
    if (typeof data?.seconds === "number" && Number.isFinite(data.seconds)) {
      core.seek(data.seconds, true);
    }
  });

  onSidebarMessage("frame-step", (data) => {
    if (data?.direction === "forward") {
      mpv.command("frame-step", []);
    } else if (data?.direction === "backward") {
      mpv.command("frame-back-step", []);
    }
  });

  onSidebarMessage("set-start-time", () => handleSetTrimPoint(ctx, "start"));
  onSidebarMessage("set-end-time", () => handleSetTrimPoint(ctx, "end"));

  onSidebarMessage("toggle-preview-loop", () => {
    videoProcessor.togglePreviewLoop();
    broadcastVideoState(ctx);
  });

  onSidebarMessage("seek-to-trim-point", (data) => {
    if (data?.type === "start" || data?.type === "end") {
      videoProcessor.seekToTrimPoint(data.type);
    }
  });

  onSidebarMessage("add-segment", () => {
    if (videoProcessor.addSegmentAtPlayhead()) applySegmentChange(ctx);
  });

  onSidebarMessage("select-segment", (data) => {
    if (data?.seekTo !== "start" && data?.seekTo !== "end") return;
    if (!appState.segments.some((segment) => segment.id === data.id)) return;
    appState.selectedSegmentId = data.id;
    broadcastSegments(ctx);
    videoProcessor.seekToTrimPoint(data.seekTo);
  });

  onSidebarMessage("remove-segment", (data) => {
    if (appState.removeSegment(data?.id)) applySegmentChange(ctx);
  });

  onSidebarMessage("toggle-crop", () => {
    videoProcessor.toggleCrop();
    ctx.syncCropMenuItem();
    broadcastVideoState(ctx);
    broadcastClipboardCommand(ctx);
  });

  onSidebarMessage("toggle-preview-crop", () => {
    videoProcessor.togglePreviewCrop();
    ctx.syncCropMenuItem();
    broadcastVideoState(ctx);
  });

  onSidebarMessage("reset-crop", () => {
    videoProcessor.resetCrop();
    broadcastVideoState(ctx);
    broadcastClipboardCommand(ctx);
  });

  onSidebarMessage("set-crop-string", (data) => handleSetCropString(ctx, data));
}

/**
 * Registers overlay handlers (drag-to-crop, closing the keybinds list and the ready handshake).
 * Call inside the `iina.plugin-overlay-loaded` event.
 */
export function registerOverlayCropHandlers(ctx: PluginWindowContext): void {
  onOverlayMessage("set-crop-string", (data) => handleSetCropString(ctx, data));
  onOverlayMessage("close-keybinds-overlay", () => setKeybindsOverlayVisible(ctx, false));
  onOverlayMessage("overlay-ready", () => broadcastVideoState(ctx));
}
