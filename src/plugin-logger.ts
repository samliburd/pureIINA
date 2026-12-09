const { core, console } = iina;

/** Logs a message to the plugin console (IINA log subsystem "player<N> - pureIINA") and shows it briefly on the OSD. */
export function logToConsoleAndOSD(message: string): void {
  console.log(message);
  core.osd(message);
}

/**
 * Turns a caught error of unknown type into a readable message: an Error's message, a thrown
 * object's string `message`, or the value converted to a string.
 */
export function describeCaughtError(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === "object" && error !== null && "message" in error) {
    const { message } = error as { message: unknown };
    if (typeof message === "string") return message;
  }
  return String(error);
}
