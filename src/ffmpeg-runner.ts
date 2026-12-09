const { core, console, utils } = iina;

/**
 * Logs a message to the plugin console and displays it briefly on IINA's OSD.
 */
export function logger(msg: string): void {
  console.log(msg);
  core.osd(msg);
}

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
  } catch (error: any) {
    logger(`${error.stderr || error}`);
    return { status: 1, stdout: "", stderr: error.stderr || error };
  }
}
