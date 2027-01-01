import { findAllFFMPEGPaths, findFFMPEGPath } from "./ffmpeg-discovery";
import { downloadAndVerifyEvermeetFFMPEG } from "./ffmpeg-installer";
import {
  isFFMPEGSetupPrompted,
  markFFMPEGSetupPrompted,
  readFFMPEGPathPreference,
  saveFFMPEGPathPreference,
} from "./plugin-preferences";
import { onSidebarMessage, postToSidebar } from "./plugin-ipc-bridge";
import { describeCaughtError } from "./plugin-logger";
import {
  PluginWindowContext,
  getActiveFFMPEGPath,
  postSidebarSyncState,
  refreshSubtitleBurnSupport,
} from "./plugin-window-context";

const { core, file, utils } = iina;

/**
 * Resolves the FFmpeg path when the window opens: reports the saved path, or (once first-run
 * setup is done) auto-discovers one for this window without saving it.
 */
export function initializeFFMPEGPathForWindow(ctx: PluginWindowContext): void {
  const savedFFMPEGPath = readFFMPEGPathPreference();
  if (savedFFMPEGPath) {
    postToSidebar("ffmpeg-path-update", { path: savedFFMPEGPath });
  } else if (isFFMPEGSetupPrompted()) {
    void findFFMPEGPath().then((path) => {
      if (ctx.isWindowClosing || !path) return;
      ctx.discoveredFFMPEGPath = path;
      postToSidebar("ffmpeg-path-update", { path });
      void refreshSubtitleBurnSupport(ctx);
    });
  }
}

/** Searches for FFmpeg binaries; from the setup card, also saves the first match. */
async function searchForFFMPEGBinaries(ctx: PluginWindowContext, fromSetup: boolean): Promise<void> {
  try {
    const paths = await findAllFFMPEGPaths();
    let autoSelected: string | null = null;

    if (fromSetup && paths.length > 0 && saveFFMPEGPathPreference(paths[0])) {
      autoSelected = paths[0];
      postToSidebar("ffmpeg-path-update", { path: paths[0] });
      postSidebarSyncState(ctx);
      void refreshSubtitleBurnSupport(ctx);
    }

    postToSidebar("ffmpeg-paths-found", { paths, autoSelected, fromSetup });
  } catch (error) {
    core.osd(`Error finding FFmpeg: ${error}`);
    postToSidebar("ffmpeg-paths-found", { paths: [], autoSelected: null, fromSetup });
  }
}

/** Runs `ffmpeg -version` on the given path (or the active path) and reports the first line. */
async function testFFMPEGBinary(ctx: PluginWindowContext, requestedPath: string | undefined): Promise<void> {
  const targetPath =
    (typeof requestedPath === "string" && requestedPath.trim()) || getActiveFFMPEGPath(ctx) || "";
  if (!targetPath) {
    postToSidebar("ffmpeg-test-result", { success: false, message: "No FFmpeg binary selected." });
    return;
  }
  if (!file.exists(targetPath)) {
    postToSidebar("ffmpeg-test-result", { success: false, message: `Binary not found at ${targetPath}` });
    return;
  }
  try {
    const { status, stdout, stderr } = await utils.exec(targetPath, ["-version"]);
    if (ctx.isWindowClosing) return;
    if (status === 0) {
      const firstLine = (stdout || "").trim().split("\n")[0] || "FFmpeg executed successfully";
      postToSidebar("ffmpeg-test-result", { success: true, message: firstLine });
    } else {
      const errLine = (stderr || "Unknown execution error").trim().split("\n")[0];
      postToSidebar("ffmpeg-test-result", { success: false, message: `Failed (exit ${status}): ${errLine}` });
    }
  } catch (error) {
    if (ctx.isWindowClosing) return;
    postToSidebar("ffmpeg-test-result", { success: false, message: `Failed: ${describeCaughtError(error)}` });
  }
}

/** Downloads, PGP-verifies and installs Evermeet FFmpeg, streaming step progress to the sidebar. */
async function downloadFFMPEGWithProgress(ctx: PluginWindowContext): Promise<void> {
  const result = await downloadAndVerifyEvermeetFFMPEG((status, step, totalSteps) => {
    postToSidebar("ffmpeg-download-progress", { status, step, totalSteps });
  });

  if (result.success && result.path) {
    // downloadAndVerifyEvermeetFFMPEG already saved result.path as the FFmpeg path preference
    markFFMPEGSetupPrompted();
    postToSidebar("ffmpeg-download-progress", {
      status: `FFmpeg ${result.version || ""} verified (PGP + xattr) and installed!`.replace(/\s+/g, " "),
      step: 6,
      totalSteps: 6,
      done: true,
    });
    postToSidebar("ffmpeg-path-update", { path: result.path });
    postSidebarSyncState(ctx);
    void refreshSubtitleBurnSupport(ctx);
    core.osd(`FFmpeg ${result.version || ""} ready`);
  } else {
    postToSidebar("ffmpeg-download-progress", {
      status: `Failed: ${result.error || "Unknown error"}`,
      done: true,
      error: true,
    });
  }
}

/**
 * Registers sidebar handlers for FFmpeg setup: entering a path, searching, testing,
 * downloading the verified Evermeet build, and dismissing the first-run setup card.
 */
export function registerFFMPEGSetupHandlers(ctx: PluginWindowContext): void {
  onSidebarMessage("set-ffmpeg-path", (data) => {
    const trimmedPath = typeof data?.path === "string" ? data.path.trim() : "";
    if (saveFFMPEGPathPreference(trimmedPath)) {
      core.osd(`FFMPEG Path set successfully`);
      postToSidebar("ffmpeg-path-update", { path: trimmedPath, valid: true });
      postSidebarSyncState(ctx);
      void refreshSubtitleBurnSupport(ctx);
    } else {
      core.osd(`Invalid FFMPEG path`);
      postToSidebar("ffmpeg-path-update", { path: getActiveFFMPEGPath(ctx), valid: false });
    }
  });

  onSidebarMessage("test-find-ffmpeg", () => searchForFFMPEGBinaries(ctx, false));
  onSidebarMessage("search-ffmpeg-setup", () => searchForFFMPEGBinaries(ctx, true));
  onSidebarMessage("test-ffmpeg", (data) => testFFMPEGBinary(ctx, data?.path));
  onSidebarMessage("download-ffmpeg", () => downloadFFMPEGWithProgress(ctx));

  onSidebarMessage("dismiss-ffmpeg-setup", () => {
    markFFMPEGSetupPrompted();
    postSidebarSyncState(ctx);
  });
}
