const { core, console } = iina;

/** Logs a message to the plugin console (IINA log subsystem "player<N> - pureIINA") and shows it briefly on the OSD. */
export function logToConsoleAndOSD(message: string): void {
  console.log(message);
  core.osd(message);
}
