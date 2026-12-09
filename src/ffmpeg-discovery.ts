import { describeCaughtError, logToConsoleAndOSD } from "./plugin-logger";
import { readFFMPEGPathPreference } from "./plugin-preferences";

const { console, utils, file } = iina;

export const BINARY_DIR_PATH = utils.resolvePath("@data/bin");
export const BINARY_PSEUDO_PATH = "@data/bin/ffmpeg";
export const BINARY_PATH = utils.resolvePath(BINARY_PSEUDO_PATH);

/**
 * Checks well-known macOS FFmpeg locations directly on disk without spawning a login shell.
 */
export function findDirectFFMPEGPaths(): string[] {
  const candidates: string[] = [];
  const directCandidates = [
    "/opt/homebrew/bin/ffmpeg",
    "/usr/local/bin/ffmpeg",
    utils.resolvePath("~/.local/bin/ffmpeg"),
    utils.resolvePath("~/bin/ffmpeg"),
    "/opt/local/bin/ffmpeg",
    BINARY_PATH,
  ];

  for (const candidate of directCandidates) {
    try {
      const trimmed = candidate?.trim();
      if (trimmed && !candidates.includes(trimmed) && file.exists(trimmed)) {
        candidates.push(trimmed);
      }
    } catch {
      // Ignore unresolvable path candidates
    }
  }

  return candidates;
}

/**
 * Discovers all available FFmpeg binary paths across direct macOS locations and login shell PATH.
 */
export async function findAllFFMPEGPaths(): Promise<string[]> {
  const candidates: string[] = findDirectFFMPEGPaths();
  const addCandidate = (p: string) => {
    const trimmed = p.trim();
    if (trimmed && !candidates.includes(trimmed)) {
      candidates.push(trimmed);
    }
  };

  try {
    const { status, stdout } = await utils.exec("/bin/bash", [
      "-ilc",
      'export PATH="$PATH:$HOME/.local/bin:$HOME/bin:/opt/homebrew/bin:/usr/local/bin:/opt/local/bin:$1" && which -a ffmpeg',
      "bash",
      BINARY_DIR_PATH,
    ]);

    if (status === 0 && stdout) {
      for (const line of stdout.split("\n")) {
        addCandidate(line);
      }
    }
  } catch (error) {
    console.log(`Shell PATH search for ffmpeg failed: ${describeCaughtError(error)}`);
  }

  return candidates;
}

/**
 * Resolves the active FFmpeg binary path from preferences, direct disk paths, or shell PATH fallback.
 */
export async function findFFMPEGPath(): Promise<string | null> {
  // A saved FFmpeg path (that still exists on disk) wins over discovery
  const savedPath = readFFMPEGPathPreference();
  if (savedPath) {
    logToConsoleAndOSD(`ffmpeg found from preferences at ${savedPath}`);
    return savedPath;
  }

  try {
    const direct = findDirectFFMPEGPaths();
    if (direct.length > 0) {
      logToConsoleAndOSD(`ffmpeg auto-detected at ${direct[0]}`);
      return direct[0];
    }

    const found = await findAllFFMPEGPaths();
    if (found.length > 0) {
      logToConsoleAndOSD(`ffmpeg auto-detected at ${found[0]}`);
      return found[0];
    }
  } catch (error) {
    logToConsoleAndOSD(`Could not find ffmpeg: ${describeCaughtError(error)}`);
  }

  return null;
}
