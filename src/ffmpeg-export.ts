import { totalTrimSeconds, trimRangeSeconds } from "./trim-segments";
import { callFFMPEG } from "./ffmpeg-runner";
import { MISSING_SUBTITLES_FILTER_ERROR } from "./ffmpeg-subtitle-support";
import { describeCaughtError, logToConsoleAndOSD } from "./plugin-logger";
import { postToSidebar } from "./plugin-ipc-bridge";
import { AppState } from "./state";
import { FFMPEGCommandBuilder } from "./command-builder";

const { core, utils } = iina;

/** Clears the progress bar, then reports a failed export to the sidebar. */
function postExportFailure(message: string): void {
  postToSidebar("ffmpeg-progress", { progress: null });
  postToSidebar("ffmpeg-result", { message, error: true });
}

/**
 * Runs the export for the current trim, crop and output settings and reports it to the sidebar:
 * `ffmpeg-progress` while FFmpeg runs, then (always) `ffmpeg-progress` null and `ffmpeg-result`.
 * Refuses to start when subtitles are to be burned and `checkSubtitleBurnSupport` says this FFmpeg can't.
 * The only caller of `callFFMPEG`.
 */
export async function runFFMPEGExport(
  state: AppState,
  commandBuilder: FFMPEGCommandBuilder,
  ffmpegPath: string,
  checkSubtitleBurnSupport: () => Promise<boolean | null>,
): Promise<void> {
  const target = commandBuilder.prepareExecutionTarget();
  if (!target) return;

  const { filename, outputFilename } = target;
  const inputFilename = state.getCurrentFilename();
  logToConsoleAndOSD(`Processing ${inputFilename} -> ${outputFilename}`);

  try {
    const clipSec = totalTrimSeconds(state.getExportRanges());
    const speedFactor = state.outputFormat === "gif" ? state.gifSpeed : 1;
    const durationUs = (clipSec / speedFactor) * 1_000_000;

    const invalidIndex = state.segments.findIndex((segment) => trimRangeSeconds(segment) <= 0);
    if (invalidIndex !== -1) {
      const problem =
        trimRangeSeconds(state.segments[invalidIndex]) < 0
          ? "Start time must be before end time."
          : "Start and end times are the same.";
      const message = `Error: ${state.segments.length > 1 ? `Segment ${invalidIndex + 1}: ` : ""}${problem}`;
      core.osd(message);
      postToSidebar("ffmpeg-result", { message, error: true });
      return;
    }

    const passlogPrefix = utils.resolvePath("@tmp/pureiina-passlog");
    const plan = commandBuilder.buildDirectPlan(
      filename,
      outputFilename,
      passlogPrefix,
      clipSec,
    );

    if (plan.mode === "error") {
      core.osd(plan.message);
      postExportFailure(plan.message);
      return;
    }

    postToSidebar("ffmpeg-progress", { progress: 0 });

    if (state.burnSubtitles && (await checkSubtitleBurnSupport()) === false) {
      core.osd("This FFmpeg can't burn in subtitles");
      postExportFailure(MISSING_SUBTITLES_FILTER_ERROR);
      return;
    }

    let lastOsdPct = -1;
    let maxReportedPct = 0;
    const reportProgress = (pct: number, label?: string) => {
      const clamped = Math.max(maxReportedPct, Math.min(100, pct));
      maxReportedPct = clamped;
      postToSidebar("ffmpeg-progress", { progress: clamped, label });
      const currentDecile = Math.floor(clamped / 10) * 10;
      if (currentDecile > lastOsdPct) {
        core.osd(`Encoding Progress: ${currentDecile}%`);
        lastOsdPct = currentDecile;
      }
    };

    let result: { status: number; stdout: string; stderr: string };

    if (plan.mode === "webm-two-pass") {
      core.osd(`WebM Pass 1 (${plan.videoBitrateKbps} kbps)...`);
      reportProgress(0, "Pass 1/2");
      let pass1Ticks = 0;
      const pass1Result = await callFFMPEG(
        ffmpegPath,
        plan.pass1Args,
        (timeUs) => {
          reportProgress((timeUs / durationUs) * 50, "Pass 1/2");
        },
        () => {
          pass1Ticks += 1;
          const estimatedPct = 48 * (1 - Math.exp(-pass1Ticks / 6));
          reportProgress(estimatedPct, "Pass 1/2");
        },
      );

      if (pass1Result.status !== 0) {
        logToConsoleAndOSD(`FFmpeg WebM Pass 1 failed with status: ${pass1Result.status}`);
        postExportFailure(`Error (Pass 1): ${pass1Result.stderr || "Unknown error"}`);
        return;
      }

      core.osd("WebM Pass 2...");
      reportProgress(50, "Pass 2/2");
      result = await callFFMPEG(ffmpegPath, plan.pass2Args, (timeUs) => {
        reportProgress(50 + (timeUs / durationUs) * 50, "Pass 2/2");
      });
    } else {
      result = await callFFMPEG(ffmpegPath, plan.args, (timeUs) => {
        reportProgress((timeUs / durationUs) * 100);
      });
    }

    if (result.status === 0) {
      logToConsoleAndOSD(`Video successfully processed: ${outputFilename}`);
      postToSidebar("ffmpeg-progress", { progress: null });
      postToSidebar("ffmpeg-result", {
        message: `Output saved to:\n${outputFilename}`,
        error: false,
        outputPath: outputFilename,
      });
    } else {
      logToConsoleAndOSD(`FFmpeg failed with status: ${result.status}`);
      postExportFailure(`Error: ${result.stderr || "Unknown error"}`);
    }
  } catch (error) {
    postExportFailure(`Error: ${describeCaughtError(error)}`);
    logToConsoleAndOSD(`Error executing FFmpeg: ${error}`);
  }
}
