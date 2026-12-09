import {
  EVERMEET_FINGERPRINT,
  hexToBytes,
  verifyDetachedPGPSignatureAsync,
} from "./crypto-pgp";

const { core, console, http, utils, file, preferences } = iina;

const EVERMEET_RELEASE_INFO_URL = "https://evermeet.cx/ffmpeg/info/ffmpeg/release";
const EVERMEET_KEY_URL = "https://evermeet.cx/ffmpeg/0x1A660874.asc";
const FFMPEG_ZIP_PSEUDO_PATH = "@tmp/ffmpeg.zip";
const FFMPEG_SIG_PSEUDO_PATH = "@tmp/ffmpeg.zip.sig";
const FFMPEG_TRAILER_PSEUDO_PATH = "@tmp/ffmpeg.sig.trailer";
const FFMPEG_ZIP_PATH = utils.resolvePath(FFMPEG_ZIP_PSEUDO_PATH);
const FFMPEG_SIG_PATH = utils.resolvePath(FFMPEG_SIG_PSEUDO_PATH);
const FFMPEG_TRAILER_PATH = utils.resolvePath(FFMPEG_TRAILER_PSEUDO_PATH);
const BINARY_DIR_PATH = utils.resolvePath("@data/bin");
const BINARY_PSEUDO_PATH = "@data/bin/ffmpeg";
const BINARY_PATH = utils.resolvePath(BINARY_PSEUDO_PATH);

export interface EvermeetReleaseInfo {
  version: string;
  zipUrl: string;
  sigUrl: string;
  size?: number;
}

export interface DownloadFFMPEGResult {
  success: boolean;
  path?: string;
  version?: string;
  error?: string;
}

export function logger(msg: string): void {
  console.log(msg);
  core.osd(msg);
}

function safeDeleteTmp(pseudoPath: string): void {
  try {
    if (file.exists(pseudoPath)) {
      file.delete(pseudoPath);
    }
  } catch {
    // Ignore cleanup errors on @tmp
  }
}

export async function fetchLatestEvermeetRelease(): Promise<EvermeetReleaseInfo> {
  const response = await http.get<Record<string, any>>(EVERMEET_RELEASE_INFO_URL, {
    params: {},
    headers: {},
    data: {},
  });
  const info =
    response?.data && typeof response.data === "object"
      ? response.data
      : response?.text
        ? JSON.parse(response.text)
        : null;

  const zipEntry = info?.download?.zip;
  if (!info || !zipEntry?.url || !zipEntry?.sig) {
    throw new Error("Unexpected response from Evermeet release API");
  }

  return {
    version: String(info.version || "latest"),
    zipUrl: String(zipEntry.url),
    sigUrl: String(zipEntry.sig),
    size: typeof zipEntry.size === "number" ? zipEntry.size : undefined,
  };
}

async function computeArchiveDigest(
  zipPath: string,
  hashAlgo: number,
  trailer: Uint8Array
): Promise<Uint8Array> {
  const hashBits = hashAlgo === 10 ? "512" : hashAlgo === 8 ? "256" : null;
  if (!hashBits) {
    throw new Error(`Unsupported OpenPGP hash algorithm ID: ${hashAlgo}`);
  }

  // Write trailer bytes to @tmp so /bin/cat | /usr/bin/shasum computes the exact RFC 4880 digest asynchronously
  file.write(FFMPEG_TRAILER_PSEUDO_PATH, "");
  const writeHandle = file.handle(FFMPEG_TRAILER_PSEUDO_PATH, "write");
  if (!writeHandle) {
    throw new Error("Unable to open temporary trailer file for hashing");
  }
  try {
    writeHandle.write(trailer);
  } finally {
    writeHandle.close();
  }

  const { status, stdout, stderr } = await utils.exec("/bin/sh", [
    "-c",
    '/bin/cat "$1" "$2" | /usr/bin/shasum -a "$3"',
    "sh",
    zipPath,
    FFMPEG_TRAILER_PATH,
    hashBits,
  ]);

  if (status !== 0 || !stdout) {
    throw new Error(`Digest computation failed: ${stderr || "shasum exited non-zero"}`);
  }

  const hex = stdout.trim().split(/\s+/)[0];
  if (!hex || hex.length !== Number(hashBits) / 4) {
    throw new Error(`Unexpected shasum output: ${stdout}`);
  }
  return hexToBytes(hex);
}

function readBinaryFile(pseudoPath: string): Uint8Array {
  const handle = file.handle(pseudoPath, "read");
  if (!handle) {
    throw new Error(`Unable to open ${pseudoPath}`);
  }
  try {
    const bytes = handle.readToEnd();
    if (!bytes) {
      throw new Error(`Empty binary file: ${pseudoPath}`);
    }
    return bytes;
  } finally {
    handle.close();
  }
}

export async function downloadAndVerifyEvermeetFFMPEG(
  onProgress: (status: string, step?: number, totalSteps?: number) => void
): Promise<DownloadFFMPEGResult> {
  const totalSteps = 6;

  try {
    onProgress("Step 1/6: Querying Evermeet API for latest release...", 1, totalSteps);
    const release = await fetchLatestEvermeetRelease();
    const sizeMb = release.size ? ` (${(release.size / (1024 * 1024)).toFixed(1)} MB)` : "";

    onProgress(`Step 2/6: Downloading FFmpeg ${release.version}${sizeMb}...`, 2, totalSteps);
    await http.download(release.zipUrl, FFMPEG_ZIP_PSEUDO_PATH);

    onProgress("Step 3/6: Downloading detached signature & Evermeet PGP key...", 3, totalSteps);
    await http.download(release.sigUrl, FFMPEG_SIG_PSEUDO_PATH);
    const keyRes = await http.get(EVERMEET_KEY_URL, {
      params: {},
      headers: {},
      data: {},
    });
    const armoredKey = keyRes?.text || "";
    if (!armoredKey.includes("BEGIN PGP PUBLIC KEY BLOCK")) {
      throw new Error("Failed to retrieve Evermeet PGP public key");
    }

    onProgress(
      `Step 4/6: Verifying OpenPGP signature against key 0x476C4B611A660874...`,
      4,
      totalSteps
    );
    const signatureBytes = readBinaryFile(FFMPEG_SIG_PSEUDO_PATH);
    const verifyResult = await verifyDetachedPGPSignatureAsync({
      armoredPublicKey: armoredKey,
      signatureBytes,
      expectedFingerprint: EVERMEET_FINGERPRINT,
      computeDigest: (hashAlgo, trailer) => computeArchiveDigest(FFMPEG_ZIP_PATH, hashAlgo, trailer),
    });

    if (!verifyResult.valid) {
      safeDeleteTmp(FFMPEG_ZIP_PSEUDO_PATH);
      safeDeleteTmp(FFMPEG_SIG_PSEUDO_PATH);
      throw new Error(verifyResult.reason || "PGP signature verification failed");
    }

    onProgress("Step 5/6: Extracting verified FFmpeg to @data/bin/...", 5, totalSteps);
    const unzipStatus = await unzip();
    if (unzipStatus !== 0) {
      throw new Error(`Archive extraction failed (exit code ${unzipStatus ?? "unknown"})`);
    }

    onProgress("Step 6/6: Clearing macOS quarantine (xattr) & setting permissions...", 6, totalSteps);
    await utils.exec("/usr/bin/xattr", ["-cr", BINARY_PATH]);
    const chmodResult = await utils.exec("/bin/chmod", ["+x", BINARY_PATH]);
    if (chmodResult.status !== 0) {
      throw new Error(`chmod +x failed: ${chmodResult.stderr || chmodResult.status}`);
    }

    if (!setFFMPEGPath(BINARY_PATH)) {
      throw new Error("Extracted FFmpeg binary not found at @data/bin/ffmpeg");
    }

    return {
      success: true,
      path: BINARY_PATH,
      version: release.version,
    };
  } catch (error: any) {
    const message = error?.message || String(error);
    console.log(`Evermeet FFmpeg setup failed: ${message}`);
    return {
      success: false,
      error: message,
    };
  } finally {
    safeDeleteTmp(FFMPEG_ZIP_PSEUDO_PATH);
    safeDeleteTmp(FFMPEG_SIG_PSEUDO_PATH);
    safeDeleteTmp(FFMPEG_TRAILER_PSEUDO_PATH);
  }
}

export async function unzip(): Promise<number | undefined> {
  try {
    const { status } = await utils.exec("/usr/bin/unzip", [
      "-o",
      FFMPEG_ZIP_PATH,
      "-d",
      BINARY_DIR_PATH,
    ]);
    if (status === 0) {
      logger(`ffmpeg extracted to ${BINARY_PATH}`);
    }
    return status;
  } catch (error: any) {
    logger(`Unzip failed: ${error.message}`);
    return undefined;
  }
}

export async function findAllFFMPEGPaths(): Promise<string[]> {
  const candidates: string[] = [];
  const addCandidate = (p: string) => {
    const trimmed = p.trim();
    if (trimmed && !candidates.includes(trimmed)) {
      candidates.push(trimmed);
    }
  };

  // Explicit well-known macOS locations (Homebrew, /usr/local, ~/.local/bin, ~/bin, MacPorts, @data/bin)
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
      if (candidate && file.exists(candidate)) {
        addCandidate(candidate);
      }
    } catch {
      // Ignore unresolvable path candidates
    }
  }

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
  } catch (error: any) {
    console.log(`Shell PATH search for ffmpeg failed: ${error?.message || error}`);
  }

  return candidates;
}

export async function findFFMPEGPath(): Promise<string | null> {
  const prefPath = preferences.get("ffmpeg_path");

  // If an ffmpeg path is supplied in preferences, prefer that over discovery
  if (prefPath && typeof prefPath === "string" && prefPath.trim().length > 0) {
    const trimmedPath = prefPath.trim();
    if (file.exists(trimmedPath)) {
      logger(`ffmpeg found from preferences at ${trimmedPath}`);
      return trimmedPath;
    } else {
      logger(`Configured FFmpeg path not found: ${trimmedPath}`);
    }
  }

  try {
    const found = await findAllFFMPEGPaths();
    if (found.length > 0) {
      logger(`ffmpeg auto-detected at ${found[0]}`);
      return found[0];
    }
  } catch (error: any) {
    logger(`Could not find ffmpeg: ${error.message}`);
  }

  return null;
}

export function setFFMPEGPath(newPath: string): boolean {
  const trimmedPath = typeof newPath === "string" ? newPath.trim() : "";
  if (trimmedPath && file.exists(trimmedPath)) {
    preferences.set("ffmpeg_path", trimmedPath);
    preferences.set("ffmpeg_setup_prompted", true);
    if (typeof preferences.sync === "function") {
      preferences.sync();
    }
    return true;
  }
  return false;
}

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

    console.log(stdout);
    console.log(stderr);
    return { status, stdout, stderr };
  } catch (error: any) {
    logger(`${error.stderr || error}`);
    return { status: 1, stdout: "", stderr: error.stderr || error };
  }
}
