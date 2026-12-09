const { core, utils } = iina;

export class TimeUtils {
  static secondsToISO(time: number): string {
    return new Date(time * 1000).toISOString().substring(11, 23);
  }
  static getCurrentTimePosition(): string {
    return TimeUtils.secondsToISO(core.status.position || 0);
  }

  static isoToSeconds(iso: string): number {
    const parts = iso.split(":");
    if (parts.length !== 3) return 0;
    const h = parseFloat(parts[0]);
    const m = parseFloat(parts[1]);
    const s = parseFloat(parts[2]);
    return h * 3600 + m * 60 + s;
  }
}

export class UserPrompts {
  /**
   * Asks the user to choose an output folder. IINA 1.5.2 never settles chooseFile() when the
   * panel is cancelled, so callers must not block on this promise.
   */
  static async promptOutputDir(): Promise<string | null> {
    try {
      const tempOutput = await utils.chooseFile(
        "Please select the output directory\n",
        { chooseDir: true },
      );
      if (tempOutput) {
        core.osd(`Output directory set to: ${tempOutput}`);
        return tempOutput;
      }
      core.osd("No directory selected");
      return null;
    } catch (error) {
      core.osd(`Error selecting directory: ${error}`);
      return null;
    }
  }
}
