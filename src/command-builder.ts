import {
  CODEC_CONFIGS,
  DEFAULT_CODEC,
  CodecOptionConfig,
  AUDIO_CODEC_CONFIGS,
  DEFAULT_AUDIO_CODEC,
  QUALITY_VALUES,
  SCALE_FILTERS,
  WEBM_AUDIO_BITRATE_KBPS,
} from "./constants";
import { TimeUtils } from "./utils";
import { AppState } from "./state";
import { formatFFMPEGShellCommand, quoteShellArgument } from "./shell-command-format";
import { buildSubtitleBurnFilters } from "./subtitle-burn";

const { core } = iina;

/**
 * FFmpeg arguments grouped into display lines. Execution flattens the lines into
 * one argument vector; the clipboard command renders one line per group, so both
 * are built from the same arguments.
 */
export type FFMPEGArgLines = string[][];

/** Passlog prefix shown in the copy-paste WebM command (direct execution uses @tmp instead). */
const CLIPBOARD_WEBM_PASSLOG_PREFIX = "/tmp/pureiina-passlog";

/** Flattens grouped FFmpeg argument lines into the argument vector passed to iina.utils.exec. */
export function flattenFFMPEGArgLines(argLines: FFMPEGArgLines): string[] {
  return argLines.flat().filter((arg) => arg !== "");
}

export type DirectFFMPEGPlan =
  | {
      mode: "single";
      outputFilename: string;
      args: string[];
    }
  | {
      mode: "webm-two-pass";
      outputFilename: string;
      pass1Args: string[];
      pass2Args: string[];
      videoBitrateKbps: number;
    }
  | {
      mode: "error";
      message: string;
    };

/** Export refused because there is no output folder (remote input with none chosen). */
export const MISSING_OUTPUT_DIRECTORY_ERROR = "Cannot determine output directory. Is this a local file?";

/**
 * Builds pre-tokenized FFmpeg execution arguments and formatted clipboard commands from AppState.
 */
export class FFMPEGCommandBuilder {
  state: AppState;

  constructor(state: AppState) {
    this.state = state;
  }

  private _getCodecConfig(): CodecOptionConfig {
    return CODEC_CONFIGS[this.state.codec] || CODEC_CONFIGS[DEFAULT_CODEC];
  }

  private _isNetworkInput(filename: string): boolean {
    return (
      filename.startsWith("http://") ||
      filename.startsWith("https://") ||
      this.state.isNetworkUrl()
    );
  }

  private _resolveInputs(filename: string, includeExternalAudio: boolean): {
    isNetwork: boolean;
    tlsArgs: string[];
    seekArgs: string[];
    extAudioUrl: string | null;
    hasExternalAudio: boolean;
    audioTlsArgs: string[];
  } {
    const isNetwork = this._isNetworkInput(filename);
    const tlsArgs = !this.state.tlsVerify && isNetwork ? ["-tls_verify", "0"] : [];
    const seekArgs = ["-ss", this.state.timeArr[0], "-to", this.state.timeArr[1]];

    const extAudioUrl = includeExternalAudio ? this.state.getExternalAudioStreamUrl() : null;
    const hasExternalAudio = Boolean(extAudioUrl && extAudioUrl !== filename);
    const audioTlsArgs =
      hasExternalAudio && !this.state.tlsVerify && this._isNetworkInput(extAudioUrl!)
        ? ["-tls_verify", "0"]
        : [];

    return {
      isNetwork,
      tlsArgs,
      seekArgs,
      extAudioUrl,
      hasExternalAudio,
      audioTlsArgs,
    };
  }

  /**
   * Output file path: the typed filename (absolute, or relative to the output folder), else
   * the timestamped default name in the output folder. Never stores the default name, so each
   * export without a typed filename gets a fresh timestamp.
   */
  private _resolveOutputPath(): string | null {
    // Output dir precedence: Session outputDir > Preferences output_dir > Input file directory
    const resolvedOutputDir = this.state.getResolvedOutputDir();
    if (!resolvedOutputDir) {
      return null;
    }

    const outputName = this.state.outputFilename || this.state.getDefaultOutputFilename();
    return outputName.startsWith("/") ? outputName : `${resolvedOutputDir}/${outputName}`;
  }

  private _buildFilterString(isCopy: boolean): string {
    const isGif = this.state.outputFormat === "gif";
    const isWebm = this.state.outputFormat === "webm";
    // Video filters cannot be combined with stream copy (-c:v copy)
    if (isCopy && !isGif && !isWebm) return "";

    const filters: string[] = [];
    if (this.state.useCrop && this.state.normalizedCoordinates) {
      filters.push(
        `crop=${this.state.normalizedCoordinates.width}:${this.state.normalizedCoordinates.height}:${this.state.normalizedCoordinates.x}:${this.state.normalizedCoordinates.y}`,
      );
    }

    if (this.state.isHDR) {
      filters.push(
        "zscale=t=linear:npl=100,format=gbrpf32le,zscale=p=bt709,tonemap=tonemap=hable:desat=0,zscale=t=bt709:m=bt709:r=tv,format=yuv420p,sidedata=mode=delete",
      );
    }

    // After crop and tonemapping (subtitles stay inside the crop and aren't tonemapped),
    // before GIF speed/fps and scaling (they apply to the subtitles too).
    if (this.state.burnSubtitles) {
      const subtitleTrack = this.state.getSelectedSubtitleTrack();
      if (subtitleTrack && !subtitleTrack.blockedReason) {
        filters.push(
          ...buildSubtitleBurnFilters(subtitleTrack, TimeUtils.isoToSeconds(this.state.timeArr[0])),
        );
      }
    }

    if (isGif) {
      if (this.state.gifSpeed !== 1) {
        filters.push(`setpts=PTS/${this.state.gifSpeed}`);
      }
      filters.push(`fps=${this.state.gifFps}`);
      if (this.state.gifMaxDimension > 0) {
        const d = this.state.gifMaxDimension;
        filters.push(
          `scale=if(gte(iw\\,ih)\\,${d}\\,-1):if(gte(iw\\,ih)\\,-1\\,${d}):flags=lanczos`,
        );
      }
      filters.push(
        "split[s0][s1];[s0]palettegen=max_colors=256:stats_mode=diff[p];[s1][p]paletteuse=dither=sierra2_4a:diff_mode=rectangle",
      );
    } else {
      const scaleFilter = SCALE_FILTERS[this.state.scalePreset];
      if (scaleFilter) {
        filters.push(scaleFilter);
      }
    }

    return filters.join(",");
  }

  private _getEncodingArgGroups(): { codecArgs: string[]; miscArgs: string[] } {
    const isGif = this.state.outputFormat === "gif";
    if (isGif) {
      return {
        codecArgs: ["-loop", "0"],
        miscArgs: ["-map_metadata", "-1", "-map_chapters", "-1"],
      };
    }

    const codecConfig = this._getCodecConfig();
    const isCopy = Boolean(codecConfig.isCopy);
    const qualityValue =
      !isCopy && this.state.codec !== "copy"
        ? QUALITY_VALUES[this.state.codec]?.[this.state.qualityPreset] ?? codecConfig.qualityValue
        : codecConfig.qualityValue;

    const videoArgs = isCopy
      ? ["-c:v", codecConfig.encoder]
      : [
          "-c:v",
          codecConfig.encoder,
          ...(this.state.isHDR
            ? [
                "-pix_fmt",
                "yuv420p",
                "-colorspace",
                "bt709",
                "-color_primaries",
                "bt709",
                "-color_trc",
                "bt709",
              ]
            : []),
          ...(codecConfig.qualityFlag && qualityValue !== undefined
            ? [codecConfig.qualityFlag, qualityValue.toString()]
            : []),
          ...(codecConfig.preset ? ["-preset", codecConfig.preset] : []),
          ...(codecConfig.tag ? ["-tag:v", codecConfig.tag] : []),
        ];

    const audioConfig =
      AUDIO_CODEC_CONFIGS[this.state.audioCodec] ||
      AUDIO_CODEC_CONFIGS[DEFAULT_AUDIO_CODEC];

    const supportsFaststart =
      this.state.outputFormat === "mp4" || this.state.outputFormat === "mov";
    const codecArgs = [...videoArgs, ...audioConfig.args];
    const miscArgs = [
      "-map_metadata",
      "-1",
      "-map_chapters",
      "-1",
      ...(!isCopy && supportsFaststart ? ["-movflags", "+faststart"] : []),
    ];

    return { codecArgs, miscArgs };
  }

  /**
   * Builds the input lines (trim seek + `-i`) for the main input and, when present,
   * the selected external audio track, plus the `-map` arguments that pair them.
   */
  private _buildInputArgLines(
    filename: string,
    includeExternalAudio: boolean,
  ): { inputLines: FFMPEGArgLines; mapArgs: string[] } {
    const { tlsArgs, seekArgs, extAudioUrl, hasExternalAudio, audioTlsArgs } =
      this._resolveInputs(filename, includeExternalAudio);

    const inputLines: FFMPEGArgLines = [
      [...tlsArgs, ...seekArgs],
      ["-i", filename],
    ];
    if (hasExternalAudio && extAudioUrl) {
      inputLines.push([...audioTlsArgs, ...seekArgs], ["-i", extAudioUrl]);
    }

    return {
      inputLines,
      mapArgs: hasExternalAudio ? ["-map", "0:v:0", "-map", "1:a:0"] : [],
    };
  }

  private _buildVideoFilterLines(isCopy: boolean): FFMPEGArgLines {
    const filterString = this._buildFilterString(isCopy);
    return filterString ? [["-vf", filterString]] : [];
  }

  private _buildSinglePassArgLines(filename: string, finalOutputPath: string): FFMPEGArgLines {
    const { inputLines, mapArgs } = this._buildInputArgLines(filename, true);
    const isCopy = Boolean(this._getCodecConfig().isCopy);
    const { codecArgs, miscArgs } = this._getEncodingArgGroups();

    return [
      ...inputLines,
      ...this._buildVideoFilterLines(isCopy),
      [...mapArgs, ...codecArgs],
      miscArgs,
      [finalOutputPath],
    ];
  }

  private _buildWebmTwoPassArgLines(
    filename: string,
    finalOutputPath: string,
    passlogPrefix: string,
    videoBitrateKbps: number,
    keepAudio: boolean,
  ): { pass1Lines: FFMPEGArgLines; pass2Lines: FFMPEGArgLines } {
    const vfLines = this._buildVideoFilterLines(false);
    const vp9Base = [
      "-c:v",
      "libvpx-vp9",
      "-b:v",
      `${videoBitrateKbps}k`,
      "-row-mt",
      "1",
      "-fps_mode",
      "passthrough",
    ];

    // Pass 1 only analyses video, so it never reads the external audio input.
    const pass1Inputs = this._buildInputArgLines(filename, false).inputLines;
    const pass1Lines: FFMPEGArgLines = [
      ...pass1Inputs,
      ...vfLines,
      [...vp9Base, "-pass:v", "1", "-passlogfile", passlogPrefix, "-an", "-f", "null", "/dev/null"],
    ];

    const { inputLines, mapArgs } = this._buildInputArgLines(filename, keepAudio);
    const audioArgs = keepAudio
      ? ["-c:a", "libopus", "-b:a", `${WEBM_AUDIO_BITRATE_KBPS}k`]
      : ["-an"];
    const pass2Lines: FFMPEGArgLines = [
      ...inputLines,
      ...vfLines,
      [...mapArgs, ...vp9Base, "-pass:v", "2", "-passlogfile", passlogPrefix, ...audioArgs],
      ["-map_metadata", "-1", "-map_chapters", "-1"],
      [finalOutputPath],
    ];

    return { pass1Lines, pass2Lines };
  }

  /**
   * Output file path the next export would write to (the default name's timestamp is the
   * current time). Null when there's no output folder, e.g. a remote input.
   */
  previewOutputPath(): string | null {
    return this._resolveOutputPath();
  }

  validate(): string[] {
    const errors: string[] = [];
    const isCopy = Boolean(this._getCodecConfig().isCopy);

    if (!this.state.timeArr[0] || !this.state.timeArr[1]) {
      errors.push("Start and end times must be set");
    }

    if (this.state.useCrop && !isCopy && !this.state.normalizedCoordinates) {
      errors.push("Crop area must be selected when crop is enabled");
    }

    if (this.state.burnSubtitles) {
      const isGifOrWebm = this.state.outputFormat === "gif" || this.state.outputFormat === "webm";
      const subtitleTrack = this.state.getSelectedSubtitleTrack();
      if (!subtitleTrack) {
        errors.push("Burn subtitles is on but no subtitle track is selected");
      } else if (subtitleTrack.blockedReason) {
        errors.push(subtitleTrack.blockedReason);
      } else if (isCopy && !isGifOrWebm) {
        errors.push("Burning subtitles needs re-encoding; choose a codec other than Copy");
      }
    }

    return errors;
  }

  /**
   * Validates inputs and resolves the input stream and output path prior to encoding.
   */
  prepareExecutionTarget(): { filename: string; outputFilename: string } | null {
    const validationErrors = this.validate();
    if (validationErrors.length > 0) {
      core.osd(`Error: ${validationErrors.join(", ")}`);
      return null;
    }

    const outputFilename = this._resolveOutputPath();
    if (!outputFilename) {
      core.osd(`Error: ${MISSING_OUTPUT_DIRECTORY_ERROR}`);
      return null;
    }

    return {
      filename: this.state.getResolvedStreamInput(),
      outputFilename,
    };
  }

  /**
   * Builds the 1-pass or 2-pass WebM execution arguments for VideoProcessor.executeFFMPEG.
   */
  buildDirectPlan(
    filename: string,
    outputFilename: string,
    passlogPrefix: string,
    durationSec: number,
  ): DirectFFMPEGPlan {
    if (this.state.outputFormat === "webm") {
      const { videoBitrateKbps, keepAudio } = this.computeWebmBitrate(durationSec);
      if (videoBitrateKbps <= 0) {
        return {
          mode: "error",
          message: "Error: Target file size is too small for this clip duration.",
        };
      }

      const { pass1Lines, pass2Lines } = this._buildWebmTwoPassArgLines(
        filename,
        outputFilename,
        passlogPrefix,
        videoBitrateKbps,
        keepAudio,
      );

      return {
        mode: "webm-two-pass",
        outputFilename,
        pass1Args: flattenFFMPEGArgLines(pass1Lines),
        pass2Args: flattenFFMPEGArgLines(pass2Lines),
        videoBitrateKbps,
      };
    }

    return {
      mode: "single",
      outputFilename,
      args: flattenFFMPEGArgLines(this._buildSinglePassArgLines(filename, outputFilename)),
    };
  }

  /** Splits the WebM target file size into a video bitrate, reserving room for Opus audio when kept. */
  computeWebmBitrate(durationSec: number): { videoBitrateKbps: number; keepAudio: boolean } {
    const keepAudio =
      this.state.audioCodec !== "none" &&
      (core.audio.tracks?.length ?? 1) > 0;
    const totalBitrateKbps = Math.floor(
      (this.state.webmTargetSizeKb * 8) / Math.max(durationSec, 0.001),
    );
    const videoBitrateKbps = keepAudio
      ? totalBitrateKbps - WEBM_AUDIO_BITRATE_KBPS
      : totalBitrateKbps;
    return { videoBitrateKbps, keepAudio };
  }

  /**
   * Builds the copy-paste shell command shown in the sidebar, rendered from the same
   * argument lines as direct execution and with every argument shell-quoted.
   */
  buildClipboardCommand(filename: string): string {
    const finalOutputPath =
      this._resolveOutputPath() ||
      this.state.outputFilename ||
      this.state.getDefaultOutputFilename();
    const echoOutput = ` && echo ${quoteShellArgument(finalOutputPath)}`;

    if (this.state.outputFormat === "webm") {
      const startSec = TimeUtils.isoToSeconds(this.state.timeArr[0]);
      const endSec = TimeUtils.isoToSeconds(this.state.timeArr[1]);
      const durationSec = Math.max(endSec - startSec, 1);
      const { videoBitrateKbps, keepAudio } = this.computeWebmBitrate(durationSec);
      const { pass1Lines, pass2Lines } = this._buildWebmTwoPassArgLines(
        filename,
        finalOutputPath,
        CLIPBOARD_WEBM_PASSLOG_PREFIX,
        Math.max(videoBitrateKbps, 1),
        keepAudio,
      );
      return (
        formatFFMPEGShellCommand(pass1Lines) +
        " && \\\n" +
        formatFFMPEGShellCommand(pass2Lines) +
        echoOutput
      );
    }

    return (
      formatFFMPEGShellCommand(this._buildSinglePassArgLines(filename, finalOutputPath)) +
      echoOutput
    );
  }
}
