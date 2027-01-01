import { fetchLatestEvermeetRelease } from "./ffmpeg-installer";

const { file, utils } = iina;

export interface FFMPEGUpdateCheckResult {
  /** One sentence for the sidebar's step log. */
  message: string;
  /** The newer Evermeet release, when there is one to offer. */
  updateVersion?: string;
}

/** Splits a release number such as "9.1" or "8.0.2" into numbers; null for anything else. */
function parseReleaseVersion(version: string): number[] | null {
  return /^\d+(\.\d+)*$/.test(version) ? version.split(".").map(Number) : null;
}

/** Whether release `a` is newer than release `b` ("9.1" equals "9.1.0"). */
function isNewerRelease(a: number[], b: number[]): boolean {
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const difference = (a[i] ?? 0) - (b[i] ?? 0);
    if (difference !== 0) return difference > 0;
  }
  return false;
}

/** Reads the version FFmpeg reports, e.g. "9.1-tessus" ("-tessus" marks Evermeet's builds). */
async function readInstalledFFMPEGVersion(ffmpegPath: string): Promise<string> {
  if (!file.exists(ffmpegPath)) throw new Error(`FFmpeg not found at ${ffmpegPath}`);
  const { status, stdout, stderr } = await utils.exec(ffmpegPath, ["-version"]);
  const version = /^ffmpeg version (\S+)/m.exec(stdout || "")?.[1];
  if (status !== 0 || !version) {
    throw new Error(`Couldn't read the FFmpeg version: ${(stderr || "unexpected output").trim().split("\n")[0]}`);
  }
  return version;
}

/**
 * Compares the FFmpeg in use with Evermeet's latest release. Only offers an update for Evermeet
 * release builds: others are updated where they came from. Throws when either version can't be read.
 */
export async function checkEvermeetFFMPEGUpdate(
  ffmpegPath: string,
  onProgress: (status: string, step: number) => void,
): Promise<FFMPEGUpdateCheckResult> {
  onProgress("Reading the installed FFmpeg version...", 1);
  const installedVersion = await readInstalledFFMPEGVersion(ffmpegPath);

  onProgress("Checking Evermeet for the latest release...", 2);
  const latestVersion = (await fetchLatestEvermeetRelease()).version;
  const latest = parseReleaseVersion(latestVersion);
  if (!latest) throw new Error(`Unexpected version from Evermeet: ${latestVersion}`);

  const isEvermeetBuild = /-tessus$/.test(installedVersion);
  const installedRelease = installedVersion.replace(/-tessus$/, "");
  if (!isEvermeetBuild) {
    return {
      message: `Your FFmpeg (${installedRelease}) isn't from Evermeet, so update it where you got it. Evermeet's latest is ${latestVersion}.`,
    };
  }
  const installed = parseReleaseVersion(installedRelease);
  if (!installed) {
    return {
      message: `You have an Evermeet development build (${installedRelease}), which can't be compared with the latest release, ${latestVersion}.`,
    };
  }
  return isNewerRelease(latest, installed)
    ? { message: `FFmpeg ${latestVersion} is available. You have ${installedRelease}.`, updateVersion: latestVersion }
    : { message: `FFmpeg ${installedRelease} is up to date.` };
}
