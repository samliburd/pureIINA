import { REGEX_WHITESPACE } from "./constants";

/** Characters that never need shell quoting. */
const SHELL_SAFE_ARGUMENT = /^[A-Za-z0-9_@%+=:,.\/-]+$/;
/** Shell-safe characters plus plain spaces (escaped as `\ `, the clipboard convention for filenames). */
const SHELL_SAFE_ARGUMENT_WITH_SPACES = /^[A-Za-z0-9_@%+=:,.\/ -]+$/;

/**
 * Quotes one argument for pasting into a POSIX shell (zsh/bash).
 * Plain paths with spaces are backslash-escaped (`My\ Video.mp4`); anything with
 * other shell metacharacters (filtergraphs, URLs with `?`/`&`, quotes) is single-quoted.
 */
export function quoteShellArgument(argument: string): string {
  if (argument.length === 0) {
    return "''";
  }
  if (SHELL_SAFE_ARGUMENT.test(argument)) {
    return argument;
  }
  if (SHELL_SAFE_ARGUMENT_WITH_SPACES.test(argument)) {
    return argument.replace(REGEX_WHITESPACE, "\\ ");
  }
  return `'${argument.replace(/'/g, "'\\''")}'`;
}

/**
 * Formats grouped FFmpeg arguments as one multi-line shell command:
 * `ffmpeg <line 1> \` / `<line 2> \` ... with every argument quoted.
 * Empty lines and empty-string arguments are dropped, matching execution.
 */
export function formatFFMPEGShellCommand(argLines: string[][]): string {
  return (
    "ffmpeg " +
    argLines
      .map((line) => line.filter((arg) => arg !== "").map(quoteShellArgument).join(" "))
      .filter((line) => line.length > 0)
      .join(" \\\n")
  );
}
