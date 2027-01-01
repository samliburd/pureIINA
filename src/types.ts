export type VideoCodec =
    | "x264"
    | "x265"
    | "h264_videotoolbox"
    | "hevc_videotoolbox"
    | "copy";

export type AudioCodec =
    | "aac"
    | "copy"
    | "alac"
    | "libopus"
    | "libmp3lame"
    | "none";

export type OutputFormat = "mp4" | "mkv" | "mov" | "gif" | "webm";

export type QualityPreset = "high" | "balanced" | "compact";

export type ScalePreset = "original" | "1080p" | "720p" | "480p" | "50%";

export interface Dimensions {
    videoWidth: number;
    videoHeight: number;
}

export interface Rect {
    x: number;
    y: number;
    width: number;
    height: number;
}

/** The mpv `video-params` fields the plugin reads (all optional: mpv omits unknown ones). */
export interface MpvVideoParams {
    aspect?: number;
    pixelformat?: string;
    colormatrix?: string;
    primaries?: string;
    gamma?: string;
    colorlevels?: string;
    "plane-depth"?: number;
    "average-bpp"?: number;
    "sig-peak"?: number;
}

export interface VideoTrackInfo {
    trackTitle?: string;
    codec?: string;
    pixelFormat?: string;
    colorSpace?: string;
    primaries?: string;
    gamma?: string;
    colorLevels?: string;
    bitDepth?: number;
    fps?: number;
    bitrate?: number;
    hwdec?: string;
    hdr?: string;
}

export interface IPCUpdateMessage {
    videoFrame: Rect;
    videoWidth: number;
    videoHeight: number;
    scale: number;
    offsetX?: number;
    offsetY?: number;
    useCrop?: boolean;
    showHud: boolean;
    previewCrop?: boolean;
    previewLoop?: boolean;
    videoTrack?: VideoTrackInfo | null;
    isPaused: boolean;
    inputFileUrl?: string;
}

export interface IPCSeekMessage {
    seconds: number;
}

/** Sidebar -> backend: skip playback to the trim start or trim end point. */
export interface IPCSeekToTrimPointMessage {
    type: "start" | "end";
}

export interface IPCCropUpdateMessage {
    cropBox: Rect | null;
}

/** Backend -> overlay: show or hide the keyboard shortcuts (keybinds) list. */
export interface IPCKeybindsOverlayUpdateMessage {
    visible: boolean;
}

/** One start/end range (HH:MM:SS.mmm) the user keeps. The id stays the same while times change. */
export interface TrimSegment {
    id: number;
    start: string;
    end: string;
}

/** Backend -> sidebar: every trim segment in video order, and the one being edited. */
export interface IPCSegmentsUpdateMessage {
    segments: TrimSegment[];
    selectedSegmentId: number;
}

/** Sidebar -> backend: edit this segment and move playback to its start or end. */
export interface IPCSelectSegmentMessage {
    id: number;
    seekTo: "start" | "end";
}

export interface IPCRemoveSegmentMessage {
    id: number;
}

export interface IPCSyncStateMessage extends IPCSegmentsUpdateMessage {
    /** Start and end of the selected segment. */
    startTime: string;
    endTime: string;
    filename: string;
    useCrop: boolean;
    cropString: string;
    showHud: boolean;
    previewCrop?: boolean;
    previewLoop?: boolean;
    ffmpegPath: string | null;
    isPaused: boolean;
    codec: VideoCodec;
    audioCodec?: AudioCodec;
    outputFormat?: OutputFormat;
    qualityPreset?: QualityPreset;
    scalePreset?: ScalePreset;
    gifFps?: number;
    gifSpeed?: number;
    gifMaxDimension?: number;
    webmTargetSizeKb?: number;
    inputFileUrl?: string;
    outputDir?: string;
    tlsVerify?: boolean;
    ffmpegSetupPrompted?: boolean;
    burnSubtitles?: boolean;
    /** Whether the chosen FFmpeg can burn subtitles; null until checked (only while the option is on). */
    ffmpegCanBurnSubtitles?: boolean | null;
    /** Selected subtitle track, or null when subtitles are off. */
    subtitleTrack?: SubtitleBurnTrackSummary | null;
}

export interface IPCSetTLSVerifyMessage {
    tlsVerify: boolean;
}

export interface IPCSetCodecMessage {
    codec: VideoCodec;
}

export interface IPCSetAudioCodecMessage {
    audioCodec: AudioCodec;
}

export interface IPCSetOutputFormatMessage {
    outputFormat: OutputFormat;
}

export interface IPCSetQualityPresetMessage {
    qualityPreset: QualityPreset;
}

export interface IPCSetScalePresetMessage {
    scalePreset: ScalePreset;
}

export interface IPCSetGifSettingsMessage {
    gifFps?: number;
    gifSpeed?: number;
    gifMaxDimension?: number;
}

export interface IPCSetWebmTargetSizeMessage {
    webmTargetSizeKb: number;
}

export interface IPCRevealOutputMessage {
    path: string;
}

export interface IPCSetFilenameMessage {
    filename: string;
}

/** Backend -> sidebar: whether the chosen FFmpeg can burn subtitles; null when unknown. */
export interface IPCSubtitleBurnSupportMessage {
    ffmpegCanBurnSubtitles: boolean | null;
}

export interface IPCSetBurnSubtitlesMessage {
    burnSubtitles: boolean;
}

/** The subtitle track mpv is showing, as offered for burn-in in the sidebar. */
export interface SubtitleBurnTrackSummary {
    label: string;
    burnable: boolean;
    /** Why the track can't be burned (only when burnable is false). */
    reason?: string;
}

export interface IPCSetFFMPEGPathMessage {
    path: string;
}

export interface IPCSetCropStringMessage {
    cropString: string;
}

export interface IPCCommandResultMessage {
    command: string;
}

export interface IPCFFMPEGProgressMessage {
    progress: number | null;
    label?: string;
}

export interface IPCFFMPEGResultMessage {
    message: string;
    error: boolean;
    outputPath?: string;
}

export interface IPCFFMPEGDownloadProgressMessage {
    status: string;
    step?: number;
    totalSteps?: number;
    done?: boolean;
    error?: boolean;
    /** This step belongs to an update check, which shares the download's progress log. */
    isUpdateCheck?: boolean;
    /** The newer release an update check found, which the sidebar offers to download. */
    updateVersion?: string;
}

export interface IPCFFMPEGPathsFoundMessage {
    paths: string[];
    autoSelected?: string | null;
    fromSetup?: boolean;
}

export interface IPCFFMPEGTestResultMessage {
    success: boolean;
    message: string;
}

export interface IPCFrameStepMessage {
    direction: "forward" | "backward";
}

/** Payload for channels that carry no data (the webviews send `{}`). */
export type EmptyIPCMessage = Record<string, never>;

/** Backend -> sidebar: the active FFmpeg path, plus whether a path the user just entered was valid. */
export interface IPCFFMPEGPathUpdateMessage {
    path: string | null;
    valid?: boolean;
}

/** Sidebar -> backend: run `ffmpeg -version` on this path (or the active path when omitted). */
export interface IPCTestFFMPEGMessage {
    path?: string;
}

/** Where the FFmpeg path in use came from: the saved preference, this window's search, or nowhere. */
export type FFMPEGPathSource = "preference" | "discovered" | "none";

/**
 * Read-only player, media and export details for the sidebar's Debug panel
 * (`diagnostics` channel). Values the player can't report are `null`.
 */
export interface DiagnosticsSnapshot {
    versions: {
        plugin: string;
        iina: string;
        iinaBuild: string;
        mpv: string;
        /** FFmpeg libraries linked into mpv (playback), not the FFmpeg binary used for export. */
        mpvFFmpeg: string | null;
    };
    input: {
        url: string;
        isNetwork: boolean;
        /** mpv demuxer name, e.g. "mov,mp4,m4a,3gp,3g2,mj2" or "matroska,webm". */
        container: string | null;
        fileSizeBytes: number | null;
        durationSeconds: number | null;
    };
    video: (VideoTrackInfo & {
        width: number;
        height: number;
        /** Rotation metadata in degrees (mpv `video-params/rotate`). */
        rotation: number | null;
        /** Peak signal level relative to SDR white; above 1 means HDR. */
        sigPeak: number | null;
        /** Whether exports get the HDR to SDR tonemap chain. */
        isHDR: boolean;
    }) | null;
    audio: {
        trackCount: number;
        codec: string | null;
        channels: string | null;
        sampleRateHz: number | null;
    } | null;
    exportTarget: {
        ffmpegPath: string | null;
        ffmpegPathSource: FFMPEGPathSource;
        /** Path the next export writes to, or null when there's no output folder (remote input). */
        outputPath: string | null;
        /** Reasons Run FFmpeg would refuse to export right now (empty when it would run). */
        problems: string[];
    };
}

/** Backend -> sidebar: answer to `request-diagnostics`. */
export interface IPCDiagnosticsMessage {
    diagnostics: DiagnosticsSnapshot;
}

/** Where a copy of the sidebar page is running. */
export type SidebarPageView = "sidebar" | "standaloneWindow";

/** Tells a copy of the sidebar page which view it is, so it can offer to switch to the other one. */
export interface IPCSidebarPageViewMessage {
    view: SidebarPageView;
}

/** Sidebar page -> backend: its webview was shown (sidebar opened on this tab) or hidden. */
export interface IPCSidebarPageVisibilityMessage {
    visible: boolean;
}

/**
 * IPC channel map: messages the sidebar webview sends to the backend (`window.iina.postMessage`
 * in ui/sidebar, `onSidebarMessage` in src). Add a channel here before handling it.
 */
export interface SidebarToBackendMessages {
    "request-sync": EmptyIPCMessage;
    "toggle-pause": EmptyIPCMessage;
    "seek": IPCSeekMessage;
    "frame-step": IPCFrameStepMessage;
    "set-start-time": EmptyIPCMessage;
    "set-end-time": EmptyIPCMessage;
    "toggle-preview-loop": EmptyIPCMessage;
    "seek-to-trim-point": IPCSeekToTrimPointMessage;
    "add-segment": EmptyIPCMessage;
    "select-segment": IPCSelectSegmentMessage;
    "remove-segment": IPCRemoveSegmentMessage;
    "toggle-crop": EmptyIPCMessage;
    "toggle-preview-crop": EmptyIPCMessage;
    "reset-crop": EmptyIPCMessage;
    "set-crop-string": IPCSetCropStringMessage;
    "set-tls-verify": IPCSetTLSVerifyMessage;
    "set-burn-subtitles": IPCSetBurnSubtitlesMessage;
    "set-filename": IPCSetFilenameMessage;
    "set-codec": IPCSetCodecMessage;
    "set-audio-codec": IPCSetAudioCodecMessage;
    "set-output-format": IPCSetOutputFormatMessage;
    "set-quality-preset": IPCSetQualityPresetMessage;
    "set-scale-preset": IPCSetScalePresetMessage;
    "set-gif-settings": IPCSetGifSettingsMessage;
    "set-webm-target-size": IPCSetWebmTargetSizeMessage;
    "set-output-dir": EmptyIPCMessage;
    "reveal-output": IPCRevealOutputMessage;
    "get-command": EmptyIPCMessage;
    "run-ffmpeg": EmptyIPCMessage;
    "set-ffmpeg-path": IPCSetFFMPEGPathMessage;
    "test-find-ffmpeg": EmptyIPCMessage;
    "search-ffmpeg-setup": EmptyIPCMessage;
    "test-ffmpeg": IPCTestFFMPEGMessage;
    "dismiss-ffmpeg-setup": EmptyIPCMessage;
    "download-ffmpeg": EmptyIPCMessage;
    "check-ffmpeg-update": EmptyIPCMessage;
    "request-diagnostics": EmptyIPCMessage;
    "open-standalone-window": EmptyIPCMessage;
    "open-sidebar": EmptyIPCMessage;
    "sidebar-page-visibility": IPCSidebarPageVisibilityMessage;
}

/** IPC channel map: messages the backend sends to the sidebar webview (`postToSidebar`). */
export interface BackendToSidebarMessages {
    "video-update": IPCUpdateMessage;
    "crop-update": IPCCropUpdateMessage;
    "segments-update": IPCSegmentsUpdateMessage;
    "sync-state": IPCSyncStateMessage;
    "command-result": IPCCommandResultMessage;
    "ffmpeg-path-update": IPCFFMPEGPathUpdateMessage;
    "subtitle-burn-support": IPCSubtitleBurnSupportMessage;
    "ffmpeg-progress": IPCFFMPEGProgressMessage;
    "ffmpeg-result": IPCFFMPEGResultMessage;
    "ffmpeg-download-progress": IPCFFMPEGDownloadProgressMessage;
    "ffmpeg-paths-found": IPCFFMPEGPathsFoundMessage;
    "ffmpeg-test-result": IPCFFMPEGTestResultMessage;
    "diagnostics": IPCDiagnosticsMessage;
    "sidebar-page-view": IPCSidebarPageViewMessage;
}

/** IPC channel map: messages the overlay webview sends to the backend (`onOverlayMessage`). */
export interface OverlayToBackendMessages {
    "overlay-ready": EmptyIPCMessage;
    "close-keybinds-overlay": EmptyIPCMessage;
    "set-crop-string": IPCSetCropStringMessage;
}

/** IPC channel map: messages the backend sends to the overlay webview (`postToOverlay`). */
export interface BackendToOverlayMessages {
    "video-update": IPCUpdateMessage;
    "crop-update": IPCCropUpdateMessage;
    "keybinds-overlay-update": IPCKeybindsOverlayUpdateMessage;
}
