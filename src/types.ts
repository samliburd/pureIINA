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

export interface Point {
    x: number;
    y: number;
}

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

export interface IPCCropUpdateMessage {
    cropBox: Rect | null;
}

export interface FFMPEGCommandResult {
    args: string[];
    outputFilename: string;
}

export interface IPCTimeUpdateMessage {
    type: "start" | "end";
    time: string;
}

export interface IPCSyncStateMessage {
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
    inputFileUrl?: string;
    outputDir?: string;
    tlsVerify?: boolean;
    ffmpegSetupPrompted?: boolean;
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

export interface IPCSetFilenameMessage {
    filename: string;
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
}

export interface IPCFFMPEGResultMessage {
    message: string;
    error: boolean;
}

export interface IPCFFMPEGDownloadProgressMessage {
    status: string;
    step?: number;
    totalSteps?: number;
    done?: boolean;
    error?: boolean;
}

export interface IPCFFMPEGPathsFoundMessage {
    paths: string[];
    autoSelected?: string | null;
    fromSetup?: boolean;
}

export interface IPCFrameStepMessage {
    direction: "forward" | "backward";
}
