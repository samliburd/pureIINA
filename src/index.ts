import { AppState } from "./state";
import { VideoProcessor } from "./processor";
import { TimeUtils, UserPrompts } from "./utils";
import { formatCropString } from "./crop-geometry";
import { IPCUpdateMessage, IPCCropUpdateMessage, IPCTimeUpdateMessage, IPCSyncStateMessage, IPCSetFilenameMessage, IPCSetCropStringMessage, IPCSetFFMPEGPathMessage, IPCSetCodecMessage, IPCSetAudioCodecMessage, IPCSetOutputFormatMessage, IPCSetQualityPresetMessage, IPCSetScalePresetMessage, IPCSetGifSettingsMessage, IPCSetWebmTargetSizeMessage, IPCRevealOutputMessage, IPCSetTLSVerifyMessage, IPCSeekMessage, IPCFrameStepMessage, IPCFFMPEGDownloadProgressMessage, IPCFFMPEGPathsFoundMessage, IPCFFMPEGTestResultMessage } from "./types";
import { findFFMPEGPath, findAllFFMPEGPaths, setFFMPEGPath } from "./ffmpeg-discovery";
import { downloadAndVerifyEvermeetFFMPEG } from "./ffmpeg-installer";
import { getVideoTrackInfo, invalidateVideoTrackInfoCache } from "./video-info";
import { isValidVideoCodec, isValidAudioCodec, isValidOutputFormat, isValidQualityPreset, isValidScalePreset, isValidGifFps, isValidGifSpeed, isValidGifMaxDimension, isValidWebmTargetSizeKb } from "./constants";

const { core, event, utils, file, console, sidebar, mpv, overlay, preferences, menu } = iina;


// Initialize Core Logic
const appState = new AppState();
const videoProcessor = new VideoProcessor(appState);

let currentFFMPEGPath: string | null = null;

function broadcastVideoState(): void {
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
        inputFileUrl: appState.getInputUrl()
    };
    
    sidebar.postMessage("video-update", payload);
    overlay.postMessage("video-update", payload);
    
    sendCropState();
}

function sendCropState(): void {
    const payload: IPCCropUpdateMessage = {
        cropBox: appState.normalizedCoordinates,
    };

    sidebar.postMessage("crop-update", payload);
    overlay.postMessage("crop-update", payload);

    if (appState.useCrop || appState.showHud) {
        overlay.show();
        overlay.setClickable(true);
    } else {
        overlay.hide();
        overlay.setClickable(false);
    }
}

event.on("iina.window-loaded", () => {
    sidebar.loadFile("dist/ui/sidebar/index.html");
    overlay.loadFile("dist/ui/overlay/index.html");
    
    let isWindowClosing = false;
    event.on("iina.window-will-close", () => {
        isWindowClosing = true;
    });

    const prefFFmpegPath = preferences.get("ffmpeg_path");
    const setupPrompted = Boolean(preferences.get("ffmpeg_setup_prompted"));

    if (typeof prefFFmpegPath === "string" && prefFFmpegPath.trim().length > 0 && file.exists(prefFFmpegPath.trim())) {
        currentFFMPEGPath = prefFFmpegPath.trim();
        sidebar.postMessage("ffmpeg-path-update", { path: currentFFMPEGPath });
    } else if (setupPrompted) {
        findFFMPEGPath().then((path) => {
            if (isWindowClosing) return;
            if (path) {
                currentFFMPEGPath = path;
                sidebar.postMessage("ffmpeg-path-update", { path: currentFFMPEGPath });
            }
        });
    }

    const buildSyncState = (): IPCSyncStateMessage => ({
        startTime: appState.timeArr[0],
        endTime: appState.timeArr[1],
        filename: appState.outputFilename,
        useCrop: appState.useCrop,
        cropString: appState.normalizedCoordinates ? formatCropString(appState.normalizedCoordinates) : "",
        showHud: appState.showHud,
        previewCrop: appState.previewCrop,
        previewLoop: appState.previewLoop,
        ffmpegPath: currentFFMPEGPath,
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
        outputDir: appState.outputDir ?? undefined,
        tlsVerify: appState.tlsVerify,
        ffmpegSetupPrompted: Boolean(preferences.get("ffmpeg_setup_prompted")),
    });

    const openSidebarMenuItem = menu.item("Open pureIINA Sidebar", () => {
        sidebar.show();
    });
    menu.addItem(openSidebarMenuItem);

    let lastCropMenuSelected = appState.useCrop;
    const cropMenuItem = menu.item(
        "Toggle Crop Mode",
        () => {
            videoProcessor.toggleCrop();
            syncCropMenuItem();
            broadcastVideoState();
            broadcastCommand();
            sidebar.postMessage("sync-state", buildSyncState());
        },
        { selected: appState.useCrop }
    );
    menu.addItem(cropMenuItem);

    const syncCropMenuItem = () => {
        if (isWindowClosing || lastCropMenuSelected === appState.useCrop) {
            return;
        }
        lastCropMenuSelected = appState.useCrop;
        cropMenuItem.selected = appState.useCrop;
        menu.forceUpdate();
    };

    event.on("iina.file-loaded", () => {
        if (isWindowClosing) return;

        appState.invalidateMediaCache();
        invalidateVideoTrackInfoCache();

        const duration = appState.getFormattedDuration();
        appState.startTime = "00:00:00.000";
        appState.timeArr[0] = "00:00:00.000";
        appState.endTime = duration;
        appState.timeArr[1] = duration;
        appState.tlsVerify = true;
        appState.previewCrop = false;
        videoProcessor.resetPreviewLoop();

        // Respect default crop mode preference (defaults to false)
        const defaultCrop = preferences.get("crop_mode_default");
        appState.useCrop = Boolean(defaultCrop);
        appState.showHud = Boolean(defaultCrop);
        syncCropMenuItem();

        sidebar.postMessage("time-update", { type: "start", time: appState.timeArr[0] } as IPCTimeUpdateMessage);
        sidebar.postMessage("time-update", { type: "end", time: duration } as IPCTimeUpdateMessage);
        broadcastVideoState();
    });

    const applyDebugCommandRewrite = (cmd: string): string => {
        if (!Boolean(preferences.get("debug_mode"))) return cmd;
        const findStr = preferences.get("debug_cmd_find");
        if (typeof findStr !== "string" || findStr.length === 0) return cmd;
        const replaceVal = preferences.get("debug_cmd_replace");
        const replaceStr = typeof replaceVal === "string" ? replaceVal : "";
        return cmd.split(findStr).join(replaceStr);
    };

    const broadcastCommand = () => {
        const fn = appState.getResolvedStreamInput();
        const cmd = applyDebugCommandRewrite(videoProcessor.commandBuilder._buildClipboardCommand(fn));
        sidebar.postMessage("command-result", { command: cmd });
    };

    sidebar.onMessage("toggle-pause", () => {
        if (core.status.paused) {
            core.resume();
        } else {
            core.pause();
        }
    });

    sidebar.onMessage("seek", (data: IPCSeekMessage) => {
        if (typeof data?.seconds === "number" && Number.isFinite(data.seconds)) {
            core.seek(data.seconds, true);
        }
    });

    sidebar.onMessage("frame-step", (data: IPCFrameStepMessage) => {
        if (data?.direction === "forward") {
            mpv.command("frame-step", []);
        } else if (data?.direction === "backward") {
            mpv.command("frame-back-step", []);
        }
    });

    sidebar.onMessage("set-start-time", () => {
        const t = videoProcessor.setTimePosition(0);
        core.osd(`Start time: ${t}`);
        const payload: IPCTimeUpdateMessage = { type: "start", time: t };
        sidebar.postMessage("time-update", payload);
        if (appState.previewLoop) {
            videoProcessor.applyPreviewLoop(false);
            broadcastVideoState();
        }
        broadcastCommand();
    });

    sidebar.onMessage("set-end-time", () => {
        const t = videoProcessor.setTimePosition(1);
        core.osd(`End time: ${t}`);
        const payload: IPCTimeUpdateMessage = { type: "end", time: t };
        sidebar.postMessage("time-update", payload);
        if (appState.previewLoop) {
            videoProcessor.applyPreviewLoop(false);
            broadcastVideoState();
        }
        broadcastCommand();
    });

    sidebar.onMessage("toggle-preview-loop", () => {
        videoProcessor.togglePreviewLoop();
        broadcastVideoState();
    });

    sidebar.onMessage("request-sync", () => {
        sidebar.postMessage("sync-state", buildSyncState());
    });

    sidebar.onMessage("set-tls-verify", (data: IPCSetTLSVerifyMessage) => {
        appState.tlsVerify = Boolean(data.tlsVerify);
        broadcastCommand();
    });

    sidebar.onMessage("set-filename", (data: IPCSetFilenameMessage) => {
        appState.outputFilename = data.filename;
        broadcastCommand();
    });

    const syncPreferences = () => {
        if (typeof preferences.sync === "function") {
            preferences.sync();
        }
    };

    sidebar.onMessage("set-codec", (data: IPCSetCodecMessage) => {
        if (isValidVideoCodec(data.codec)) {
            appState.codec = data.codec;
            preferences.set("codec", data.codec);
            preferences.set("video_codec", data.codec);
            syncPreferences();
            broadcastCommand();
        }
    });

    sidebar.onMessage("set-audio-codec", (data: IPCSetAudioCodecMessage) => {
        if (isValidAudioCodec(data.audioCodec)) {
            appState.audioCodec = data.audioCodec;
            preferences.set("audio_codec", data.audioCodec);
            syncPreferences();
            broadcastCommand();
        }
    });

    sidebar.onMessage("set-output-format", (data: IPCSetOutputFormatMessage) => {
        if (isValidOutputFormat(data.outputFormat)) {
            appState.outputFormat = data.outputFormat;
            broadcastCommand();
        }
    });

    sidebar.onMessage("set-quality-preset", (data: IPCSetQualityPresetMessage) => {
        if (isValidQualityPreset(data.qualityPreset)) {
            appState.qualityPreset = data.qualityPreset;
            broadcastCommand();
        }
    });

    sidebar.onMessage("set-scale-preset", (data: IPCSetScalePresetMessage) => {
        if (isValidScalePreset(data.scalePreset)) {
            appState.scalePreset = data.scalePreset;
            broadcastCommand();
        }
    });

    sidebar.onMessage("set-gif-settings", (data: IPCSetGifSettingsMessage) => {
        let changed = false;
        if (isValidGifFps(data?.gifFps)) {
            appState.gifFps = data.gifFps;
            preferences.set("gif_fps", data.gifFps);
            changed = true;
        }
        if (isValidGifSpeed(data?.gifSpeed)) {
            appState.gifSpeed = data.gifSpeed;
            preferences.set("gif_speed", data.gifSpeed);
            changed = true;
        }
        if (isValidGifMaxDimension(data?.gifMaxDimension)) {
            appState.gifMaxDimension = data.gifMaxDimension;
            preferences.set("gif_max_dimension", data.gifMaxDimension);
            changed = true;
        }
        if (changed) {
            syncPreferences();
            broadcastCommand();
        }
    });

    sidebar.onMessage("set-webm-target-size", (data: IPCSetWebmTargetSizeMessage) => {
        if (isValidWebmTargetSizeKb(data?.webmTargetSizeKb)) {
            appState.webmTargetSizeKb = Math.round(data.webmTargetSizeKb);
            preferences.set("webm_target_size_kb", appState.webmTargetSizeKb);
            syncPreferences();
            broadcastCommand();
        }
    });

    sidebar.onMessage("reveal-output", async (data: IPCRevealOutputMessage) => {
        if (data?.path && typeof data.path === "string" && file.exists(data.path)) {
            await utils.exec("/usr/bin/open", ["-R", data.path]);
        } else {
            core.osd("Output file not found");
        }
    });

    sidebar.onMessage("set-ffmpeg-path", (data: IPCSetFFMPEGPathMessage) => {
        const trimmedPath = typeof data.path === "string" ? data.path.trim() : "";
        const success = setFFMPEGPath(trimmedPath);
        if (success) {
            currentFFMPEGPath = trimmedPath;
            core.osd(`FFMPEG Path set successfully`);
            sidebar.postMessage("ffmpeg-path-update", { path: currentFFMPEGPath, valid: true });
            sidebar.postMessage("sync-state", buildSyncState());
        } else {
            core.osd(`Invalid FFMPEG path`);
            sidebar.postMessage("ffmpeg-path-update", { path: currentFFMPEGPath, valid: false });
        }
    });

    sidebar.onMessage("set-output-dir", () => {
        void UserPrompts.promptOutputDir().then((newDir) => {
            if (newDir) {
                appState.outputDir = newDir;
                core.osd(`Output directory: ${newDir}`);
                broadcastCommand();
                sidebar.postMessage("sync-state", buildSyncState());
            }
        });
    });

    sidebar.onMessage("toggle-crop", () => {
        videoProcessor.toggleCrop();
        syncCropMenuItem();
        broadcastVideoState();
        broadcastCommand();
    });

    sidebar.onMessage("toggle-preview-crop", () => {
        videoProcessor.togglePreviewCrop();
        syncCropMenuItem();
        broadcastVideoState();
    });

    sidebar.onMessage("reset-crop", () => {
        videoProcessor.resetCrop();
        broadcastVideoState();
        broadcastCommand();
    });

    const handleSetCropString = (data: IPCSetCropStringMessage) => {
        if (videoProcessor.setCropFromString(data.cropString)) {
            sendCropState();
            broadcastCommand();
        }
    };

    sidebar.onMessage("set-crop-string", handleSetCropString);
    event.on("iina.plugin-overlay-loaded", () => {
        overlay.onMessage("set-crop-string", handleSetCropString);
        overlay.onMessage("overlay-ready", () => {
            broadcastVideoState();
        });
        broadcastVideoState();
    });

    sidebar.onMessage("get-command", () => {
        broadcastCommand();
    });

    sidebar.onMessage("run-ffmpeg", () => {
        if (!currentFFMPEGPath) {
            core.osd("FFmpeg not found! Please set the path first.");
            return;
        }
        void videoProcessor.executeFFMPEG(currentFFMPEGPath);
    });

    const handleFindFFmpeg = async (fromSetup: boolean) => {
        try {
            const paths = await findAllFFMPEGPaths();
            let autoSelected: string | null = null;

            if (fromSetup && paths.length > 0 && setFFMPEGPath(paths[0])) {
                currentFFMPEGPath = paths[0];
                autoSelected = paths[0];
                sidebar.postMessage("ffmpeg-path-update", { path: currentFFMPEGPath });
                sidebar.postMessage("sync-state", buildSyncState());
            }

            const payload: IPCFFMPEGPathsFoundMessage = {
                paths,
                autoSelected,
                fromSetup,
            };
            sidebar.postMessage("ffmpeg-paths-found", payload);
        } catch (error) {
            core.osd(`Error finding FFmpeg: ${error}`);
            sidebar.postMessage("ffmpeg-paths-found", {
                paths: [],
                autoSelected: null,
                fromSetup,
            } as IPCFFMPEGPathsFoundMessage);
        }
    };

    sidebar.onMessage("test-find-ffmpeg", async () => {
        await handleFindFFmpeg(false);
    });

    sidebar.onMessage("search-ffmpeg-setup", async () => {
        await handleFindFFmpeg(true);
    });

    sidebar.onMessage("test-ffmpeg", async (data: { path?: string }) => {
        const targetPath =
            (typeof data?.path === "string" && data.path.trim()) ||
            currentFFMPEGPath ||
            "";
        if (!targetPath) {
            sidebar.postMessage("ffmpeg-test-result", {
                success: false,
                message: "No FFmpeg binary selected.",
            } as IPCFFMPEGTestResultMessage);
            return;
        }
        if (!file.exists(targetPath)) {
            sidebar.postMessage("ffmpeg-test-result", {
                success: false,
                message: `Binary not found at ${targetPath}`,
            } as IPCFFMPEGTestResultMessage);
            return;
        }
        try {
            const { status, stdout, stderr } = await utils.exec(targetPath, ["-version"]);
            if (isWindowClosing) return;
            if (status === 0) {
                const firstLine = (stdout || "").trim().split("\n")[0] || "FFmpeg executed successfully";
                sidebar.postMessage("ffmpeg-test-result", {
                    success: true,
                    message: firstLine,
                } as IPCFFMPEGTestResultMessage);
            } else {
                const errLine = (stderr || "Unknown execution error").trim().split("\n")[0];
                sidebar.postMessage("ffmpeg-test-result", {
                    success: false,
                    message: `Failed (exit ${status}): ${errLine}`,
                } as IPCFFMPEGTestResultMessage);
            }
        } catch (error: any) {
            if (isWindowClosing) return;
            sidebar.postMessage("ffmpeg-test-result", {
                success: false,
                message: `Failed: ${error?.message || error}`,
            } as IPCFFMPEGTestResultMessage);
        }
    });

    sidebar.onMessage("dismiss-ffmpeg-setup", () => {
        preferences.set("ffmpeg_setup_prompted", true);
        syncPreferences();
        sidebar.postMessage("sync-state", buildSyncState());
    });

    sidebar.onMessage("download-ffmpeg", async () => {
        const result = await downloadAndVerifyEvermeetFFMPEG((status, step, totalSteps) => {
            const payload: IPCFFMPEGDownloadProgressMessage = { status, step, totalSteps };
            sidebar.postMessage("ffmpeg-download-progress", payload);
        });

        if (result.success && result.path) {
            currentFFMPEGPath = result.path;
            preferences.set("ffmpeg_setup_prompted", true);
            syncPreferences();
            sidebar.postMessage("ffmpeg-download-progress", {
                status: `FFmpeg ${result.version || ""} verified (PGP + xattr) and installed!`.replace(/\s+/g, " "),
                step: 6,
                totalSteps: 6,
                done: true,
            } as IPCFFMPEGDownloadProgressMessage);
            sidebar.postMessage("ffmpeg-path-update", { path: result.path });
            sidebar.postMessage("sync-state", buildSyncState());
            core.osd(`FFmpeg ${result.version || ""} ready`);
        } else {
            sidebar.postMessage("ffmpeg-download-progress", {
                status: `Failed: ${result.error || "Unknown error"}`,
                done: true,
                error: true,
            } as IPCFFMPEGDownloadProgressMessage);
        }
    });

    event.on("iina.window-resized", broadcastVideoState);
    event.on("iina.window-moved", broadcastVideoState);
    event.on("iina.window-size-adjusted", broadcastVideoState);
    event.on("iina.window-fs.changed", broadcastVideoState);
    
    // MPV properties mapped to IINA events
    event.on("mpv.pause.changed", broadcastVideoState);
    event.on("mpv.eof-reached.changed", () => {
        if (mpv.getFlag("eof-reached") && appState.previewLoop) {
            const startSec = TimeUtils.isoToSeconds(appState.timeArr[0]);
            const endSec = TimeUtils.isoToSeconds(appState.timeArr[1]);
            if (endSec > startSec) {
                core.seekTo(startSec);
                core.resume();
            }
        }
    });
});
