import { VALID_OUTPUT_FORMATS } from '../../../src/constants';
import type { OutputFormat } from '../../../src/types';

/** Matches a filename ending in any output format's extension, e.g. `.mp4` or `.GIF`. */
const OUTPUT_FORMAT_EXTENSION_PATTERN = new RegExp(`\\.(${VALID_OUTPUT_FORMATS.join('|')})$`, 'i');

/** Whether a typed output filename already ends in one of the output format extensions. */
export function hasOutputFormatExtension(filename: string): boolean {
  return OUTPUT_FORMAT_EXTENSION_PATTERN.test(filename);
}

/** Swaps a typed output filename's format extension for `format`'s (unchanged if it has none). */
export function replaceOutputFormatExtension(filename: string, format: OutputFormat): string {
  return filename.replace(OUTPUT_FORMAT_EXTENSION_PATTERN, `.${format}`);
}
