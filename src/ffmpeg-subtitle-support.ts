import { describeCaughtError } from "./plugin-logger";

const { console, utils } = iina;

/** Shown when the chosen FFmpeg can't burn subtitles. */
export const MISSING_SUBTITLES_FILTER_ERROR =
  "This FFmpeg can't burn in subtitles (it was built without the subtitles filter). Download the Evermeet FFmpeg in the sidebar, or choose another one in FFmpeg Settings.";

/**
 * Whether this FFmpeg was built with the `subtitles` filter (libass), which some builds such as
 * Homebrew's leave out. Null when the filter list can't be read, so callers don't block on a guess.
 */
export async function ffmpegSupportsSubtitleBurn(ffmpegPath: string): Promise<boolean | null> {
  try {
    const { status, stdout } = await utils.exec(ffmpegPath, ["-hide_banner", "-filters"]);
    if (status !== 0 || !/^Filters:/m.test(stdout || "")) return null;
    return /^\s*\S+\s+subtitles\s/m.test(stdout);
  } catch (error) {
    console.log(`Could not list FFmpeg filters: ${describeCaughtError(error)}`);
    return null;
  }
}
