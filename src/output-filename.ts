/**
 * Formats a local date and time for output filenames as `YYYYMMDD_HHMMSS`
 * (no colons: Finder shows ':' in a filename as '/').
 */
export function formatOutputFilenameTimestamp(date: Date): string {
  const pad = (value: number) => (value < 10 ? `0${value}` : String(value));
  return (
    `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}` +
    `_${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`
  );
}

/**
 * Builds the default output filename (name only, no folder) used when the user hasn't typed
 * one: the input's file name without its extension, a local timestamp, and the output
 * format's extension, e.g. `holiday_20261209_191542.mp4`. `inputPath` may be a local
 * path or a URL; query strings and fragments are ignored. Falls back to `output` when the
 * input has no usable name.
 */
export function buildDefaultOutputFilename(inputPath: string, extension: string, now: Date): string {
  const withoutQuery = inputPath.split("?")[0].split("#")[0];
  const baseName = withoutQuery.substring(withoutQuery.lastIndexOf("/") + 1);
  const dotIndex = baseName.lastIndexOf(".");
  const stem = (dotIndex > 0 ? baseName.substring(0, dotIndex) : baseName).trim() || "output";
  return `${stem}_${formatOutputFilenameTimestamp(now)}.${extension}`;
}
