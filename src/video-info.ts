import { MpvVideoParams, VideoTrackInfo } from "./types";

const { core, mpv } = iina;

let cachedKey: string | null = null;
let cachedTrackInfo: VideoTrackInfo | null = null;

/**
 * Clears cached video track metadata so the next query re-reads properties from mpv.
 */
export function invalidateVideoTrackInfoCache(): void {
  cachedKey = null;
  cachedTrackInfo = null;
}

/**
 * Queries and caches video track codec, colorimetry, frame rate, and HDR metadata from mpv/IINA.
 */
export function getVideoTrackInfo(): VideoTrackInfo | null {
  try {
    if (!core.status.videoWidth || core.status.idle) {
      return null;
    }

    const key = `${core.status.url}|${core.status.videoWidth}x${core.status.videoHeight}`;
    if (cachedKey === key && cachedTrackInfo !== null) {
      return cachedTrackInfo;
    }

    const currentTrack = core.video.currentTrack;
    const videoParams = mpv.getNative<MpvVideoParams>("video-params") || {};

    const codec =
      currentTrack?.codec ||
      mpv.getString("video-codec") ||
      mpv.getString("video-format") ||
      undefined;
    const pixelFormat =
      videoParams["pixelformat"] || mpv.getString("video-params/pixelformat") || undefined;
    const colormatrix =
      videoParams["colormatrix"] || mpv.getString("video-params/colormatrix") || undefined;
    const primaries =
      videoParams["primaries"] || mpv.getString("video-params/primaries") || undefined;
    const gamma = videoParams["gamma"] || mpv.getString("video-params/gamma") || undefined;
    const colorlevels =
      videoParams["colorlevels"] || mpv.getString("video-params/colorlevels") || undefined;
    const bitDepth =
      videoParams["plane-depth"] ||
      (videoParams["average-bpp"]
        ? Math.round(Number(videoParams["average-bpp"]) / 3)
        : undefined);

    const fps =
      mpv.getNumber("container-fps") ||
      currentTrack?.demuxFPS ||
      mpv.getNumber("estimated-vf-fps") ||
      undefined;
    const bitrate = mpv.getNumber("video-bitrate") || undefined;
    const hwdec = mpv.getString("hwdec-current") || undefined;

    let hdr: string | undefined = undefined;
    if (gamma === "smpte2084" || gamma === "pq") {
      hdr = "HDR10 (PQ)";
    } else if (gamma === "arib-std-b67" || gamma === "hlg") {
      hdr = "HLG";
    } else if (videoParams["sig-peak"] && Number(videoParams["sig-peak"]) > 1) {
      hdr = "HDR";
    }

    const info: VideoTrackInfo = {
      trackTitle:
        currentTrack?.formattedTitle ||
        // Some IINA builds expose the property misspelled as `formattedTitie`.
        (currentTrack as { formattedTitie?: string } | null | undefined)?.formattedTitie ||
        currentTrack?.title ||
        undefined,
      codec: codec ? codec.toUpperCase() : undefined,
      pixelFormat,
      colorSpace: colormatrix,
      primaries,
      gamma,
      colorLevels: colorlevels,
      bitDepth: bitDepth ? Number(bitDepth) : undefined,
      fps: fps && fps > 0 ? Math.round(fps * 100) / 100 : undefined,
      bitrate: bitrate && bitrate > 0 ? bitrate : undefined,
      hwdec: hwdec && hwdec !== "no" ? hwdec : undefined,
      hdr,
    };

    if (Object.keys(videoParams).length > 0) {
      cachedKey = key;
      cachedTrackInfo = info;
    }

    return info;
  } catch {
    return null;
  }
}
