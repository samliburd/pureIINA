import { describeCaughtError, logToConsoleAndOSD } from "./plugin-logger";

const { console, utils } = iina;

/**
 * Executes FFmpeg with pre-tokenized arguments, streaming stdout progress when callbacks are provided.
 */
export async function callFFMPEG(
  ffmpegPath: string,
  options: string[],
  onProgress?: (timeUs: number) => void,
  onTick?: () => void
): Promise<{ status: number; stdout: string; stderr: string }> {
  let ffmpegOptions = ["-nostdin", "-hide_banner", "-loglevel", "warning", "-y"];
  if (onProgress || onTick) {
    ffmpegOptions = [...ffmpegOptions, "-progress", "-", "-nostats"];
  }

  console.log([...ffmpegOptions, ...options]);
  try {
    let stdoutHook = undefined;
    if (onProgress || onTick) {
      stdoutHook = (chunk: string) => {
        if (onProgress) {
          const match = chunk.match(/out_time_us=(\d+)/);
          if (match && match[1]) {
            onProgress(parseInt(match[1], 10));
          }
        }
        if (onTick && /progress=continue/.test(chunk)) {
          onTick();
        }
      };
    }

    const { status, stdout, stderr } = await utils.exec(
      ffmpegPath,
      [...ffmpegOptions, ...options],
      null,
      stdoutHook
    );

    if ((!onProgress && !onTick) || status !== 0) {
      if (stdout) {
        console.log(stdout);
      }
    }
    if (stderr) {
      console.log(stderr);
    }
    return { status, stdout, stderr };
  } catch (error) {
    // utils.exec can reject with an object carrying stderr; otherwise describe the error.
    const thrownStderr =
      typeof error === "object" && error !== null && "stderr" in error
        ? (error as { stderr: unknown }).stderr
        : undefined;
    const stderr = typeof thrownStderr === "string" && thrownStderr ? thrownStderr : describeCaughtError(error);
    logToConsoleAndOSD(stderr);
    return { status: 1, stdout: "", stderr };
  }
}
