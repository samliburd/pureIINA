import { TimeUtils } from "./utils";
import {
  alignCropRectToEvenBounds,
  computeVideoFrameMapping,
  describeInvalidCrop,
  formatCropString,
  parseCropString,
} from "./crop-geometry";
import { AppState } from "./state";
import { MpvVideoParams } from "./types";
import { FFMPEGCommandBuilder } from "./command-builder";

const { core, mpv } = iina;

/** Seconds to stay before the end of the file or loop, so a seek doesn't trigger EOF or leave the loop. */
const TRIM_END_SEEK_MARGIN_SECONDS = 0.05;

/**
 * Coordinates geometry updates and crop/loop controls. Export execution lives in `ffmpeg-export.ts`.
 */
export class VideoProcessor {
  state: AppState;
  commandBuilder: FFMPEGCommandBuilder;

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

  setTimePosition(index: number): string {
    const timePos = TimeUtils.getCurrentTimePosition();
    this.state.timeArr[index] = timePos;
    return timePos;
  }

  /**
   * Skips playback to the trim start or trim end point, keeping the paused/playing state.
   * The end point lands just before the end of the file (EOF could close the window or open the
   * next playlist item) and, while loop preview is on, just before the loop end.
   */
  seekToTrimPoint(type: "start" | "end"): void {
    const pointSec = TimeUtils.isoToSeconds(this.state.timeArr[type === "start" ? 0 : 1]);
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

  applyPreviewLoop(seekIfOutside: boolean = false): void {
    if (!this.state.previewLoop) {
      try {
        mpv.set("ab-loop-a", "no");
        mpv.set("ab-loop-b", "no");
      } catch {}
      return;
    }

    const startSec = TimeUtils.isoToSeconds(this.state.timeArr[0]);
    const endSec = TimeUtils.isoToSeconds(this.state.timeArr[1]);

    if (!Number.isFinite(startSec) || !Number.isFinite(endSec) || endSec <= startSec) {
      this.state.previewLoop = false;
      try {
        mpv.set("ab-loop-a", "no");
        mpv.set("ab-loop-b", "no");
      } catch {}
      core.osd("End time must be after start time");
      return;
    }

    try {
      mpv.set("ab-loop-a", startSec);
      mpv.set("ab-loop-b", endSec);
    } catch {}

    if (seekIfOutside) {
      const pos = core.status.position || 0;
      if (pos < startSec || pos >= endSec - TRIM_END_SEEK_MARGIN_SECONDS) {
        core.seekTo(startSec);
      }
      if (core.status.paused) {
        core.resume();
      }
    }
  }

  togglePreviewLoop(): void {
    const nextState = !this.state.previewLoop;
    this.state.previewLoop = nextState;
    this.applyPreviewLoop(nextState);

    if (nextState && this.state.previewLoop) {
      core.osd(`Loop preview enabled (${this.state.timeArr[0]} - ${this.state.timeArr[1]})`);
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
