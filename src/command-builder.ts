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
import { TrimRange, totalTrimSeconds } from "./trim-segments";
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

  /** `-tls_verify 0` when verification is off. https:// only: FFmpeg fails with "Option not found" on other inputs. */
  private _buildTlsArgs(inputUrl: string): string[] {
    return !this.state.tlsVerify && /^https:\/\//i.test(inputUrl) ? ["-tls_verify", "0"] : [];
  }

  /** The separate audio input to pair with `filename` (online video with its own audio stream), if any. */
  private _getExternalAudioInput(filename: string): string | null {
    const extAudioUrl = this.state.getExternalAudioStreamUrl();
    return extAudioUrl && extAudioUrl !== filename ? extAudioUrl : null;
  }

  /** Whether the export joins several segments, which needs filters and so re-encoding. */
  private _joinsSegments(): boolean {
    return this.state.getExportRanges().length > 1;
  }

  /** One trimmed input: seek options, then `-i`. */
  private _buildTrimmedInputLines(input: string, range: TrimRange): FFMPEGArgLines {
    return [
      [...this._buildTlsArgs(input), "-ss", range.start, "-to", range.end],
      ["-i", input],
    ];
  }

  /**
   * Output file path: the typed filename (absolute, or relative to the output folder), else
   * the timestamped default name in the output folder. Never stores the default name, so each
   * export without a typed filename gets a fresh timestamp.
   */
  private _resolveOutputPath(): string | null {
    // Output dir precedence: session outputDir > preference (online_output_dir or output_dir) > input file directory
    const resolvedOutputDir = this.state.getResolvedOutputDir();
    if (!resolvedOutputDir) {
      return null;
    }

    const outputName = this.state.outputFilename || this.state.getDefaultOutputFilename();
    return outputName.startsWith("/") ? outputName : `${resolvedOutputDir}/${outputName}`;
  }

  /** Filters for one trimmed range: crop, tonemapping and subtitles (which need its start time). */
  private _buildRangeFilters(range: TrimRange): string[] {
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
          ...buildSubtitleBurnFilters(subtitleTrack, TimeUtils.isoToSeconds(range.start)),
        );
      }
    }
    return filters;
  }

  /** Filters for the whole output, after any joining: GIF speed, rate and palette, or scaling. */
  private _buildOutputFilters(): string[] {
    const filters: string[] = [];
    if (this.state.outputFormat === "gif") {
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
    return filters;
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
   * Builds the inputs and video filters, plus the `-map` arguments for the encoded streams.
   * One range uses `-vf`; several are joined in a `-filter_complex`.
   */
  private _buildInputAndFilterLines(
    filename: string,
    options: { keepAudio: boolean; isCopy: boolean },
  ): { lines: FFMPEGArgLines; mapArgs: string[] } {
    const ranges = this.state.getExportRanges();
    const extAudioUrl = options.keepAudio ? this._getExternalAudioInput(filename) : null;
    if (ranges.length > 1) {
      return this._buildJoinedSegmentLines(filename, extAudioUrl, ranges, options.keepAudio);
    }

    const [range] = ranges;
    const lines = this._buildTrimmedInputLines(filename, range);
    if (extAudioUrl) lines.push(...this._buildTrimmedInputLines(extAudioUrl, range));
    // Video filters cannot be combined with stream copy (-c:v copy)
    const filters = options.isCopy ? [] : [...this._buildRangeFilters(range), ...this._buildOutputFilters()];
    if (filters.length > 0) lines.push(["-vf", filters.join(",")]);
    return { lines, mapArgs: extAudioUrl ? ["-map", "0:v:0", "-map", "1:a:0"] : [] };
  }

  /**
   * Joins several ranges: one trimmed input per range (so FFmpeg only decodes what is kept), each
   * filtered on its own, then `concat`, then the output filters.
   */
  private _buildJoinedSegmentLines(
    filename: string,
    extAudioUrl: string | null,
    ranges: TrimRange[],
    keepAudio: boolean,
  ): { lines: FFMPEGArgLines; mapArgs: string[] } {
    const withAudio = keepAudio && (extAudioUrl !== null || this.state.hasEmbeddedAudio());
    const lines = ranges.flatMap((range) => this._buildTrimmedInputLines(filename, range));
    if (extAudioUrl) lines.push(...ranges.flatMap((range) => this._buildTrimmedInputLines(extAudioUrl, range)));

    const chains: string[] = [];
    const concatInputs = ranges.map((range, index) => {
      const filters = this._buildRangeFilters(range);
      if (filters.length > 0) chains.push(`[${index}:v:0]${filters.join(",")}[v${index}]`);
      const videoLabel = filters.length > 0 ? `[v${index}]` : `[${index}:v:0]`;
      const audioInputIndex = extAudioUrl ? ranges.length + index : index;
      return withAudio ? `${videoLabel}[${audioInputIndex}:a:0]` : videoLabel;
    });

    const outputFilters = this._buildOutputFilters();
    const joinedLabel = outputFilters.length > 0 ? "[joined]" : "[vout]";
    chains.push(
      `${concatInputs.join("")}concat=n=${ranges.length}:v=1:a=${withAudio ? 1 : 0}${joinedLabel}${withAudio ? "[aout]" : ""}`,
    );
    if (outputFilters.length > 0) chains.push(`${joinedLabel}${outputFilters.join(",")}[vout]`);

    lines.push(["-filter_complex", chains.join(";")]);
    return { lines, mapArgs: ["-map", "[vout]", ...(withAudio ? ["-map", "[aout]"] : [])] };
  }

  private _buildSinglePassArgLines(filename: string, finalOutputPath: string): FFMPEGArgLines {
    const isGif = this.state.outputFormat === "gif";
    const { lines, mapArgs } = this._buildInputAndFilterLines(filename, {
      keepAudio: !isGif && this.state.audioCodec !== "none",
      isCopy: !isGif && Boolean(this._getCodecConfig().isCopy),
    });
    const { codecArgs, miscArgs } = this._getEncodingArgGroups();

    return [
      ...lines,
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
    const pass1 = this._buildInputAndFilterLines(filename, { keepAudio: false, isCopy: false });
    const pass1Lines: FFMPEGArgLines = [
      ...pass1.lines,
      [...pass1.mapArgs, ...vp9Base, "-pass:v", "1", "-passlogfile", passlogPrefix, "-an", "-f", "null", "/dev/null"],
    ];

    const { lines, mapArgs } = this._buildInputAndFilterLines(filename, { keepAudio, isCopy: false });
    const audioArgs = keepAudio
      ? ["-c:a", "libopus", "-b:a", `${WEBM_AUDIO_BITRATE_KBPS}k`]
      : ["-an"];
    const pass2Lines: FFMPEGArgLines = [
      ...lines,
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

    if (this.state.segments.some((segment) => !segment.start || !segment.end)) {
      errors.push("Start and end times must be set");
    }

    const usesChosenCodecs = this.state.outputFormat !== "gif" && this.state.outputFormat !== "webm";
    if (usesChosenCodecs && (isCopy || this.state.audioCodec === "copy") && this._joinsSegments()) {
      errors.push("Joining segments needs re-encoding; choose video and audio codecs other than Copy");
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
   * Builds the 1-pass or 2-pass WebM execution arguments for runFFMPEGExport.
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
      const durationSec = Math.max(totalTrimSeconds(this.state.getExportRanges()), 1);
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
