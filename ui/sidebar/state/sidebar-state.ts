import type { Dispatch } from 'react';
import type {
  AudioCodec,
  IPCCommandResultMessage,
  IPCCropUpdateMessage,
  IPCFFMPEGDownloadProgressMessage,
  IPCFFMPEGPathsFoundMessage,
  IPCFFMPEGPathUpdateMessage,
  IPCFFMPEGProgressMessage,
  IPCFFMPEGResultMessage,
  IPCFFMPEGTestResultMessage,
  IPCSegmentsUpdateMessage,
  IPCSidebarPageViewMessage,
  IPCSubtitleBurnSupportMessage,
  IPCSyncStateMessage,
  IPCUpdateMessage,
  OutputFormat,
  QualityPreset,
  ScalePreset,
  SidebarPageView,
  SubtitleBurnTrackSummary,
  TrimSegment,
  VideoCodec,
} from '../../../src/types';
import { keepIfUnchanged } from '../../shared/keep-if-unchanged';

/** Size of the source video in video pixels. */
export interface VideoDimensions {
  width: number;
  height: number;
}

/** Where the video is drawn in the player window, in CSS pixels. */
export interface VideoFrameRect {
  width: number;
  height: number;
  x: number;
  y: number;
}

/** The last export's outcome, shown under the export controls. */
export interface ExportResultMessage {
  text: string;
  error: boolean;
  outputPath?: string;
}

/** Whether the typed FFmpeg path was found, shown under the path field. */
export interface FFmpegPathStatus {
  valid: boolean;
  message: string;
}

/** Everything the sidebar shows. The backend owns most of it and sends it in messages. */
export interface SidebarState {
  /** Whether this page is the sidebar or the standalone window; null until the backend says. */
  view: SidebarPageView | null;
  // Trim and playback
  /** Trim segments in video order; empty until the first sync-state. */
  segments: TrimSegment[];
  selectedSegmentId: number;
  /** Start and end of the selected segment. */
  startTime: string;
  endTime: string;
  isPaused: boolean;
  previewLoop: boolean;
  // Output settings
  filename: string;
  outputFormat: OutputFormat;
  codec: VideoCodec;
  audioCodec: AudioCodec;
  qualityPreset: QualityPreset;
  scalePreset: ScalePreset;
  gifFps: number;
  gifSpeed: number;
  gifMaxDimension: number;
  webmTargetSizeKb: number;
  burnSubtitles: boolean;
  /** Whether the chosen FFmpeg can burn subtitles; null until the backend has checked. */
  ffmpegCanBurnSubtitles: boolean | null;
  subtitleTrack: SubtitleBurnTrackSummary | null;
  outputDir: string;
  inputFileUrl: string;
  tlsVerify: boolean;
  // Crop
  useCrop: boolean;
  previewCrop: boolean;
  cropString: string;
  selectedAspect: string;
  // Video geometry (from video-update)
  videoDimensions: VideoDimensions | null;
  videoFrame: VideoFrameRect | null;
  videoScale: number;
  videoOffset: { x: number; y: number };
  // Command and export
  command: string | null;
  showCommand: boolean;
  /** Set once the command panel has been opened, automatically or by the user. */
  commandAutoShown: boolean;
  progress: number | null;
  progressLabel: string | null;
  resultMessage: ExportResultMessage | null;
  // FFmpeg setup
  ffmpegPath: string;
  ffmpegPathStatus: FFmpegPathStatus | null;
  isFFMPEGSectionCollapsed: boolean;
  /** Set by the first sync-state, which decides whether FFmpeg Settings starts collapsed. */
  ffmpegSectionInitialized: boolean;
  ffmpegSetupPrompted: boolean;
  keepSetupCardOpen: boolean;
  isSearchingFFmpeg: boolean;
  setupSearchMessage: string | null;
  foundFFMPEGPaths: string[] | null;
  isTestingFFmpeg: boolean;
  ffmpegTestResult: IPCFFMPEGTestResultMessage | null;
  downloadProgress: IPCFFMPEGDownloadProgressMessage | null;
  downloadSteps: IPCFFMPEGDownloadProgressMessage[];
}

/** The sidebar before the backend's first sync-state arrives. */
export const INITIAL_SIDEBAR_STATE: SidebarState = {
  view: null,
  segments: [],
  selectedSegmentId: 0,
  startTime: '00:00:00.000',
  endTime: '-',
  isPaused: true,
  previewLoop: false,
  filename: '',
  outputFormat: 'mp4',
  codec: 'x264',
  audioCodec: 'aac',
  qualityPreset: 'high',
  scalePreset: 'original',
  gifFps: 12,
  gifSpeed: 1,
  gifMaxDimension: 540,
  webmTargetSizeKb: 4000,
  burnSubtitles: false,
  ffmpegCanBurnSubtitles: null,
  subtitleTrack: null,
  outputDir: '',
  inputFileUrl: '',
  tlsVerify: true,
  useCrop: false,
  previewCrop: false,
  cropString: '',
  selectedAspect: '',
  videoDimensions: null,
  videoFrame: null,
  videoScale: 1,
  videoOffset: { x: 0, y: 0 },
  command: null,
  showCommand: false,
  commandAutoShown: false,
  progress: null,
  progressLabel: null,
  resultMessage: null,
  ffmpegPath: '',
  ffmpegPathStatus: null,
  isFFMPEGSectionCollapsed: true,
  ffmpegSectionInitialized: false,
  ffmpegSetupPrompted: true,
  keepSetupCardOpen: false,
  isSearchingFFmpeg: false,
  setupSearchMessage: null,
  foundFFMPEGPaths: null,
  isTestingFFmpeg: false,
  ffmpegTestResult: null,
  downloadProgress: null,
  downloadSteps: [],
};

/** A backend message (named after its channel), or `update` for a change made in the sidebar. */
export type SidebarAction =
  | { type: 'sidebar-page-view'; data: IPCSidebarPageViewMessage }
  | { type: 'sync-state'; data: IPCSyncStateMessage }
  | { type: 'segments-update'; data: IPCSegmentsUpdateMessage }
  | { type: 'video-update'; data: IPCUpdateMessage }
  | { type: 'crop-update'; data: IPCCropUpdateMessage }
  | { type: 'ffmpeg-path-update'; data: IPCFFMPEGPathUpdateMessage }
  | { type: 'subtitle-burn-support'; data: IPCSubtitleBurnSupportMessage }
  | { type: 'command-result'; data: IPCCommandResultMessage }
  | { type: 'ffmpeg-progress'; data: IPCFFMPEGProgressMessage }
  | { type: 'ffmpeg-result'; data: IPCFFMPEGResultMessage }
  | { type: 'ffmpeg-paths-found'; data: IPCFFMPEGPathsFoundMessage }
  | { type: 'ffmpeg-download-progress'; data: IPCFFMPEGDownloadProgressMessage }
  | { type: 'ffmpeg-test-result'; data: IPCFFMPEGTestResultMessage }
  | { type: 'update'; changes: Partial<SidebarState> };

export type SidebarDispatch = Dispatch<SidebarAction>;

/** Merges `changes` into `state`, or returns `state` itself when nothing differs (no re-render). */
function applyChanges(state: SidebarState, changes: Partial<SidebarState>): SidebarState {
  const keys = Object.keys(changes) as (keyof SidebarState)[];
  return keys.some((key) => state[key] !== changes[key]) ? { ...state, ...changes } : state;
}

/** Keeps the current list when nothing in it changed, so repeated syncs don't re-render it. */
function segmentChanges(state: SidebarState, data: IPCSegmentsUpdateMessage): Partial<SidebarState> {
  const isUnchanged =
    state.segments.length === data.segments.length &&
    state.segments.every((segment, index) => keepIfUnchanged(segment, data.segments[index]) === segment);
  return {
    segments: isUnchanged ? state.segments : data.segments,
    selectedSegmentId: data.selectedSegmentId,
  };
}

function syncStateChanges(state: SidebarState, data: IPCSyncStateMessage): Partial<SidebarState> {
  const changes: Partial<SidebarState> = {
    ...segmentChanges(state, data),
    startTime: data.startTime,
    endTime: data.endTime,
    filename: data.filename,
    useCrop: data.useCrop,
    cropString: data.cropString,
    isPaused: data.isPaused,
  };
  if (data.previewCrop !== undefined) changes.previewCrop = data.previewCrop;
  if (data.previewLoop !== undefined) changes.previewLoop = data.previewLoop;
  if (data.ffmpegPath) changes.ffmpegPath = data.ffmpegPath;
  // Only the first sync decides: open FFmpeg Settings when no FFmpeg path is known yet.
  if (!state.ffmpegSectionInitialized) {
    changes.ffmpegSectionInitialized = true;
    changes.isFFMPEGSectionCollapsed = Boolean(data.ffmpegPath);
  }
  if (data.codec) changes.codec = data.codec;
  if (data.audioCodec) changes.audioCodec = data.audioCodec;
  if (data.outputFormat) changes.outputFormat = data.outputFormat;
  if (data.qualityPreset) changes.qualityPreset = data.qualityPreset;
  if (data.scalePreset) changes.scalePreset = data.scalePreset;
  if (typeof data.gifFps === 'number') changes.gifFps = data.gifFps;
  if (typeof data.gifSpeed === 'number') changes.gifSpeed = data.gifSpeed;
  if (typeof data.gifMaxDimension === 'number') changes.gifMaxDimension = data.gifMaxDimension;
  if (typeof data.webmTargetSizeKb === 'number') changes.webmTargetSizeKb = data.webmTargetSizeKb;
  if (data.tlsVerify !== undefined) changes.tlsVerify = data.tlsVerify;
  if (typeof data.burnSubtitles === 'boolean') changes.burnSubtitles = data.burnSubtitles;
  if (data.ffmpegCanBurnSubtitles !== undefined) changes.ffmpegCanBurnSubtitles = data.ffmpegCanBurnSubtitles;
  if (data.subtitleTrack !== undefined) changes.subtitleTrack = data.subtitleTrack;
  if (data.inputFileUrl !== undefined) changes.inputFileUrl = data.inputFileUrl;
  if (data.outputDir !== undefined) changes.outputDir = data.outputDir;
  if (data.ffmpegSetupPrompted !== undefined) changes.ffmpegSetupPrompted = data.ffmpegSetupPrompted;
  return changes;
}

function videoUpdateChanges(state: SidebarState, data: IPCUpdateMessage): Partial<SidebarState> {
  const changes: Partial<SidebarState> = {};
  // Window moves and resizes repeat this message often: keep unchanged geometry objects so
  // applyChanges finds nothing new and React skips the re-render.
  if (data.videoWidth > 0 && data.videoHeight > 0) {
    changes.videoDimensions = keepIfUnchanged(state.videoDimensions, {
      width: data.videoWidth,
      height: data.videoHeight,
    });
  }
  if (data.videoFrame) changes.videoFrame = keepIfUnchanged(state.videoFrame, data.videoFrame);
  if (data.scale) changes.videoScale = data.scale;
  if (data.offsetX !== undefined && data.offsetY !== undefined) {
    changes.videoOffset = keepIfUnchanged(state.videoOffset, { x: data.offsetX, y: data.offsetY });
  }
  if (data.useCrop !== undefined) changes.useCrop = data.useCrop;
  if (data.isPaused !== undefined) changes.isPaused = data.isPaused;
  if (data.inputFileUrl !== undefined) changes.inputFileUrl = data.inputFileUrl;
  if (data.previewCrop !== undefined) changes.previewCrop = data.previewCrop;
  if (data.previewLoop !== undefined) changes.previewLoop = data.previewLoop;
  return changes;
}

/** Adds a download step to the log, unless it repeats the last step's status. */
function appendDownloadStep(
  steps: IPCFFMPEGDownloadProgressMessage[],
  step: IPCFFMPEGDownloadProgressMessage,
): IPCFFMPEGDownloadProgressMessage[] {
  const last = steps[steps.length - 1];
  if (last && last.status === step.status && Boolean(last.done) === Boolean(step.done)) return steps;
  return [...steps, step];
}

/** Applies a backend message or a sidebar edit. The backend's messages are authoritative. */
export function sidebarReducer(state: SidebarState, action: SidebarAction): SidebarState {
  switch (action.type) {
    case 'sidebar-page-view':
      return applyChanges(state, { view: action.data.view });
    case 'sync-state':
      return applyChanges(state, syncStateChanges(state, action.data));
    case 'segments-update': {
      const changes = segmentChanges(state, action.data);
      const selected = action.data.segments.find(({ id }) => id === action.data.selectedSegmentId);
      return applyChanges(
        state,
        selected ? { ...changes, startTime: selected.start, endTime: selected.end } : changes,
      );
    }
    case 'video-update':
      return applyChanges(state, videoUpdateChanges(state, action.data));
    case 'crop-update': {
      const box = action.data.cropBox;
      return box
        ? applyChanges(state, { cropString: `${box.width}:${box.height}:${box.x}:${box.y}` })
        : applyChanges(state, { cropString: '', selectedAspect: '' });
    }
    case 'ffmpeg-path-update': {
      const changes: Partial<SidebarState> = { ffmpegPath: action.data.path || '' };
      if (action.data.valid === true) {
        changes.ffmpegPathStatus = { valid: true, message: 'FFmpeg binary verified & saved' };
      } else if (action.data.valid === false) {
        changes.ffmpegPathStatus = { valid: false, message: 'FFmpeg binary not found at that path' };
      }
      return applyChanges(state, changes);
    }
    case 'subtitle-burn-support':
      return applyChanges(state, { ffmpegCanBurnSubtitles: action.data.ffmpegCanBurnSubtitles });
    case 'command-result':
      // The first command opens the panel. After that, the user's Show/Hide choice sticks.
      return applyChanges(
        state,
        state.commandAutoShown
          ? { command: action.data.command }
          : { command: action.data.command, commandAutoShown: true, showCommand: true },
      );
    case 'ffmpeg-progress': {
      const { progress, label } = action.data;
      const changes: Partial<SidebarState> = {
        progress,
        progressLabel: progress === null ? null : label || null,
      };
      if (progress === 0) changes.resultMessage = null;
      return applyChanges(state, changes);
    }
    case 'ffmpeg-result':
      return applyChanges(state, {
        resultMessage: {
          text: action.data.message,
          error: action.data.error,
          outputPath: action.data.outputPath,
        },
      });
    case 'ffmpeg-paths-found': {
      const { paths, fromSetup, autoSelected } = action.data;
      const changes: Partial<SidebarState> = { isSearchingFFmpeg: false, foundFFMPEGPaths: paths };
      if (fromSetup) {
        changes.setupSearchMessage = autoSelected
          ? `Found & selected FFmpeg: ${autoSelected}`
          : 'No existing FFmpeg found in Homebrew, /usr/local, ~/.local/bin, or ~/bin. You can download a verified release from Evermeet.';
      }
      return applyChanges(state, changes);
    }
    case 'ffmpeg-download-progress':
      return applyChanges(state, {
        downloadProgress: action.data,
        downloadSteps: appendDownloadStep(state.downloadSteps, action.data),
      });
    case 'ffmpeg-test-result':
      return applyChanges(state, { isTestingFFmpeg: false, ffmpegTestResult: action.data });
    case 'update':
      return applyChanges(state, action.changes);
  }
}
