import { Dimensions, Rect } from "./types";

/** Rounds a pixel value to the nearest even integer (YUV420p chroma subsampling needs even crop values). */
export function roundToEvenPixel(value: number): number {
  return Math.round(value / 2) * 2;
}

/** Rounds a pixel value down to an even integer, so it never grows past a bound. */
export function floorToEvenPixel(value: number): number {
  return Math.floor(value / 2) * 2;
}

/**
 * Parses an FFmpeg crop string in `width:height:x:y` order into a Rect.
 * Returns null when the string does not have four integer parts.
 */
export function parseCropString(cropString: string): Rect | null {
  const parts = cropString.split(":");
  if (parts.length !== 4) {
    return null;
  }

  const values = parts.map((part) => parseInt(part.trim(), 10));
  if (values.some((value) => isNaN(value))) {
    return null;
  }

  const [width, height, x, y] = values;
  return { width, height, x, y };
}

/** Formats a crop Rect as an FFmpeg `width:height:x:y` crop string; a null crop formats as `0:0:0:0`. */
export function formatCropString(cropRect: Rect | null): string {
  if (!cropRect) {
    return "0:0:0:0";
  }
  return `${cropRect.width}:${cropRect.height}:${cropRect.x}:${cropRect.y}`;
}

/**
 * Aligns a crop rectangle to even pixels and clamps it inside the video frame.
 * Rounding happens before clamping, so the result always satisfies
 * `x + width <= videoWidth` and `y + height <= videoHeight` with every value even
 * and width/height at least 2.
 */
export function alignCropRectToEvenBounds(cropRect: Rect, dimensions: Dimensions): Rect {
  const maxWidth = Math.max(2, floorToEvenPixel(dimensions.videoWidth));
  const maxHeight = Math.max(2, floorToEvenPixel(dimensions.videoHeight));

  const width = Math.min(Math.max(2, roundToEvenPixel(cropRect.width)), maxWidth);
  const height = Math.min(Math.max(2, roundToEvenPixel(cropRect.height)), maxHeight);
  const x = Math.min(Math.max(0, roundToEvenPixel(cropRect.x)), floorToEvenPixel(dimensions.videoWidth - width));
  const y = Math.min(Math.max(0, roundToEvenPixel(cropRect.y)), floorToEvenPixel(dimensions.videoHeight - height));

  return { width, height, x, y };
}
