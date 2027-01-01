import { TimeUtils } from "./utils";
import {
  alignCropRectToEvenBounds,
  computeVideoFrameMapping,
  describeInvalidCrop,
  formatCropString,
  parseCropString,
} from "./crop-geometry";
import { AppState } from "./state";
import { mergeTrimSegments } from "./trim-segments";
import { MpvVideoParams } from "./types";
import { FFMPEGCommandBuilder } from "./command-builder";

const { core, event, mpv } = iina;

/** Seconds to stay before the end of the file or loop, so a seek doesn't trigger EOF or leave the loop. */
const TRIM_END_SEEK_MARGIN_SECONDS = 0.05;
/** How long to wait for a jump between segments before trying it again. */
const GAP_SEEK_RETRY_MS = 1000;

/**
 * Coordinates geometry updates and crop/loop controls. Export execution lives in `ffmpeg-export.ts`.
 */
export class VideoProcessor {
  state: AppState;
  commandBuilder: FFMPEGCommandBuilder;
  /** Ranges the loop preview is playing, in seconds; empty while it's off. */
  private previewLoopRanges: { startSec: number; endSec: number }[] = [];
  private isWatchingPlaybackPosition = false;
  private gapSeekTargetSec = -1;
  private gapSeekTime = 0;

  constructor(state: AppState) {
    this.state = state;
    this.commandBuilder = new FFMPEGCommandBuilder(state);
  }

  updateVideoVariables(): void {
    if (!core.window.frame || !core.status.videoWidth || !core.status.videoHeight) return;

    this.state.dimensions = {
      videoWidth: core.status.videoWidth,
      videoHeight: core.status.videoHeight,
    };
    this.state.frame = core.window.frame;

    const windowWidth = this.state.frame.width;
    const windowHeight = this.state.frame.height;

    if (!this.state.videoParamsLoaded) {
      try {
        const videoParams = mpv.getNative<MpvVideoParams>("video-params");
        if (videoParams && typeof videoParams === "object" && Object.keys(videoParams).length > 0) {
          this.state.cachedVideoAspect =
            videoParams.aspect && Number(videoParams.aspect) > 0
              ? Number(videoParams.aspect)
              : null;
          const gamma = videoParams["gamma"] || mpv.getString("video-params/gamma");
          const sigPeak = videoParams["sig-peak"];
          this.state.isHDR = Boolean(
            gamma === "smpte2084" ||
              gamma === "pq" ||
              gamma === "arib-std-b67" ||
              gamma === "hlg" ||
              (sigPeak && Number(sigPeak) > 1),
          );
          this.state.videoParamsLoaded = true;
        }
      } catch {
        this.state.cachedVideoAspect = null;
        this.state.isHDR = false;
      }
    }

    const { scale, offsetX, offsetY } = computeVideoFrameMapping(
      windowWidth,
      windowHeight,
      this.state.dimensions,
      this.state.cachedVideoAspect,
    );
    this.state.scale = scale;
    this.state.offsetX = offsetX;
    this.state.offsetY = offsetY;
  }

  /** Sets the selected segment's start or end to the current playback position. */
  setSelectedSegmentTimeToPlayhead(type: "start" | "end"): string {
    const time = TimeUtils.getCurrentTimePosition();
    this.state.setSelectedSegmentTime(type, time);
    return time;
  }

  /**
   * Adds a segment that starts at the current playback position and ends where the next segment
   * starts, or at the end of the file. Returns false when there is no room for one.
   */
  addSegmentAtPlayhead(): boolean {
    const start = TimeUtils.getCurrentTimePosition();
    const startSec = TimeUtils.isoToSeconds(start);
    const next = this.state.segments.find((segment) => TimeUtils.isoToSeconds(segment.start) > startSec);
    const end = next ? next.start : this.state.getFormattedDuration();
    if (TimeUtils.isoToSeconds(end) <= startSec) {
      core.osd("Move to where the new segment should start, then add it");
      return false;
    }
    this.state.addSegment(start, end);
    return true;
  }

  /**
   * Skips playback to the selected segment's start or end, keeping the paused/playing state.
   * The end point lands just before the end of the file (EOF could close the window or open the
   * next playlist item) and, while loop preview is on, just before the loop end.
   */
  seekToTrimPoint(type: "start" | "end"): void {
    const pointSec = TimeUtils.isoToSeconds(this.state.getSelectedSegment()[type]);
    if (!Number.isFinite(pointSec)) return;

    let targetSec = pointSec;
    const duration = core.status.duration;
    if (duration && duration > 0) {
      targetSec = Math.min(targetSec, duration - TRIM_END_SEEK_MARGIN_SECONDS);
    }
    if (type === "end" && this.state.previewLoop) {
      targetSec = Math.min(targetSec, pointSec - TRIM_END_SEEK_MARGIN_SECONDS);
    }
    core.seekTo(Math.max(0, targetSec));
  }

  toggleCrop(): void {
    this.state.useCrop = !this.state.useCrop;
    this.state.showHud = this.state.useCrop;
    if (!this.state.useCrop) {
      this.state.previewCrop = false;
    }
    core.osd(`Crop ${this.state.useCrop ? "enabled" : "disabled"}`);
  }

  togglePreviewCrop(): void {
    this.state.previewCrop = !this.state.previewCrop;
    if (this.state.previewCrop && !this.state.useCrop) {
      this.state.useCrop = true;
      this.state.showHud = true;
    }
    core.osd(`Crop preview ${this.state.previewCrop ? "enabled" : "disabled"}`);
  }

  resetCrop(): void {
    this.state.normalizedCoordinates = null;
    this.state.previewCrop = false;
    core.osd("Crop reset");
  }

  /**
   * Turns mpv's A-B loop on or off to match `previewLoop`. It loops from the first segment's start
   * to the last segment's end; skipPreviewLoopGap jumps over what lies between segments.
   */
  applyPreviewLoop(seekIfOutside: boolean = false): void {
    if (!this.state.previewLoop) {
      this.clearPreviewLoop();
      return;
    }

    const ranges = mergeTrimSegments(this.state.segments).map((range) => ({
      startSec: TimeUtils.isoToSeconds(range.start),
      endSec: TimeUtils.isoToSeconds(range.end),
    }));
    if (ranges.length === 0) {
      this.state.previewLoop = false;
      this.clearPreviewLoop();
      core.osd("End time must be after start time");
      return;
    }

    this.previewLoopRanges = ranges;
    const loopStartSec = ranges[0].startSec;
    try {
      mpv.set("ab-loop-a", loopStartSec);
      mpv.set("ab-loop-b", ranges[ranges.length - 1].endSec);
    } catch {}
    if (ranges.length > 1) this.watchPlaybackPosition();

    if (seekIfOutside) {
      const pos = core.status.position || 0;
      const isInside = ranges.some(
        ({ startSec, endSec }) => pos >= startSec && pos < endSec - TRIM_END_SEEK_MARGIN_SECONDS,
      );
      if (!isInside) {
        core.seekTo(loopStartSec);
      }
      if (core.status.paused) {
        core.resume();
      }
    }
  }

  private clearPreviewLoop(): void {
    this.previewLoopRanges = [];
    try {
      mpv.set("ab-loop-a", "no");
      mpv.set("ab-loop-b", "no");
    } catch {}
  }

  /** Starts observing time-pos (every frame), only once a loop with several segments needs it. */
  private watchPlaybackPosition(): void {
    if (this.isWatchingPlaybackPosition) return;
    this.isWatchingPlaybackPosition = true;
    event.on("mpv.time-pos.changed", () => this.skipPreviewLoopGap());
  }

  /** While the loop preview plays, jumps from a gap between segments to the next segment's start. */
  private skipPreviewLoopGap(): void {
    const ranges = this.previewLoopRanges;
    if (ranges.length < 2) return;
    const positionSec = mpv.getNumber("time-pos");
    const next = ranges.find(
      ({ startSec }, index) =>
        index > 0 &&
        positionSec >= ranges[index - 1].endSec &&
        positionSec < startSec - TRIM_END_SEEK_MARGIN_SECONDS,
    );
    // Paused: the user may be looking for a new trim point inside the gap.
    if (!next || core.status.paused) return;

    // Old positions keep arriving until mpv finishes the seek; don't restart it each time.
    const isSamePendingSeek =
      next.startSec === this.gapSeekTargetSec && Date.now() - this.gapSeekTime < GAP_SEEK_RETRY_MS;
    if (isSamePendingSeek || mpv.getFlag("seeking")) return;
    this.gapSeekTargetSec = next.startSec;
    this.gapSeekTime = Date.now();
    core.seekTo(next.startSec);
  }

  togglePreviewLoop(): void {
    const nextState = !this.state.previewLoop;
    this.state.previewLoop = nextState;
    this.applyPreviewLoop(nextState);

    if (nextState && this.state.previewLoop) {
      const [range, ...otherRanges] = this.state.getExportRanges();
      core.osd(
        otherRanges.length > 0
          ? `Loop preview enabled (${otherRanges.length + 1} segments)`
          : `Loop preview enabled (${range.start} - ${range.end})`,
      );
    } else if (!nextState) {
      core.osd("Loop preview disabled");
    }
  }

  resetPreviewLoop(): void {
    this.state.previewLoop = false;
    this.applyPreviewLoop(false);
  }

  setCropFromString(cropStr: string): boolean {
    if (!this.state.useCrop) {
      this.state.useCrop = true;
      this.state.showHud = true;
    }

    const parsedCrop = parseCropString(cropStr);

    if (!parsedCrop) {
      core.osd(
        "Invalid crop format. Please use width:height:x:y format (e.g., 1280:720:100:50)",
      );
      return false;
    }

    if (!this.state.dimensions) return false;
    const problem = describeInvalidCrop(parsedCrop, this.state.dimensions);
    if (problem) {
      core.osd(problem);
      return false;
    }
    const alignedCrop = alignCropRectToEvenBounds(parsedCrop, this.state.dimensions);
    this.state.normalizedCoordinates = alignedCrop;

    core.osd(`Crop set to: ${formatCropString(alignedCrop)}`);
    return true;
  }
}
