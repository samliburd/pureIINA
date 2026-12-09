import {
  REGEX_WHITESPACE,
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
import { FFMPEGCommandResult } from "./types";

const { core } = iina;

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

  private _resolveOutputPath(mutateDefaultFilename: boolean): string | null {
    if (mutateDefaultFilename && !this.state.outputFilename) {
      this.state.outputFilename = this.state.getDefaultOutputFilename();
    }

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

  private _buildEncodingArgs(finalOutputPath: string): string[] {
    const { codecArgs, miscArgs } = this._getEncodingArgGroups();
    return [...codecArgs, ...miscArgs, finalOutputPath];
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

    const outputFilename = this._resolveOutputPath(true);
    if (!outputFilename) {
      core.osd(
        "Error: Cannot determine output directory. Is this a local file?",
      );
      return null;
    }

    return {
      filename: this.state.getResolvedStreamInput(),
      outputFilename,
    };
  }

  /**
   * Builds only the required 1-pass or 2-pass WebM execution arguments for VideoProcessor.executeFFMPEG.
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

      const { pass1Args, pass2Args } = this.buildWebmTwoPassArgs(
        filename,
        outputFilename,
        passlogPrefix,
        videoBitrateKbps,
        keepAudio,
      );

      return {
        mode: "webm-two-pass",
        outputFilename,
        pass1Args,
        pass2Args,
        videoBitrateKbps,
      };
    }

    const result = this._buildSinglePassArgs(filename, outputFilename);
    return {
      mode: "single",
      outputFilename: result.outputFilename,
      args: result.args.filter((entry) => entry !== ""),
    };
  }

  buildCommand(direct: boolean = false): FFMPEGCommandResult | string | null {
    const validationErrors = this.validate();
    if (validationErrors.length > 0) {
      core.osd(`Error: ${validationErrors.join(", ")}`);
      return null;
    }

    const filename = this.state.getResolvedStreamInput();

    if (direct) {
      return this._buildDirectCommand(filename);
    } else {
      return this._buildClipboardCommand(filename);
    }
  }

  private _buildSinglePassArgs(
    filename: string,
    finalOutputFilename: string,
  ): FFMPEGCommandResult {
    const { tlsArgs, seekArgs, extAudioUrl, hasExternalAudio, audioTlsArgs } =
      this._resolveInputs(filename, true);

    const baseArgs = [
      ...tlsArgs,
      ...seekArgs,
      "-i",
      filename,
      ...(hasExternalAudio ? [...audioTlsArgs, ...seekArgs, "-i", extAudioUrl!] : []),
    ];

    const isCopy = Boolean(this._getCodecConfig().isCopy);
    const filterString = this._buildFilterString(isCopy);
    const videoArgs = filterString ? ["-vf", filterString] : [];
    const mapArgs = hasExternalAudio ? ["-map", "0:v:0", "-map", "1:a:0"] : [];
    const encodingArgs = this._buildEncodingArgs(finalOutputFilename);

    return {
      args: [...baseArgs, ...videoArgs, ...mapArgs, ...encodingArgs].filter(
        (arg) => arg !== "",
      ),
      outputFilename: finalOutputFilename,
    };
  }

  _buildDirectCommand(filename: string): FFMPEGCommandResult | null {
    const finalOutputFilename = this._resolveOutputPath(true);
    if (!finalOutputFilename) {
      core.osd(
        "Error: Cannot determine output directory. Is this a local file?",
      );
      return null;
    }

    return this._buildSinglePassArgs(filename, finalOutputFilename);
  }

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

  buildWebmTwoPassArgs(
    filename: string,
    finalOutputPath: string,
    passlogPrefix: string,
    videoBitrateKbps: number,
    keepAudio: boolean,
  ): { pass1Args: string[]; pass2Args: string[] } {
    const { tlsArgs, seekArgs, extAudioUrl, hasExternalAudio, audioTlsArgs } =
      this._resolveInputs(filename, keepAudio);

    const filterString = this._buildFilterString(false);
    const vfArgs = filterString ? ["-vf", filterString] : [];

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

    const pass1Args = [
      ...tlsArgs,
      ...seekArgs,
      "-i",
      filename,
      ...vfArgs,
      ...vp9Base,
      "-pass:v",
      "1",
      "-passlogfile",
      passlogPrefix,
      "-an",
      "-f",
      "null",
      "/dev/null",
    ];

    const pass2Args = [
      ...tlsArgs,
      ...seekArgs,
      "-i",
      filename,
      ...(hasExternalAudio ? [...audioTlsArgs, ...seekArgs, "-i", extAudioUrl!] : []),
      ...vfArgs,
      ...(hasExternalAudio ? ["-map", "0:v:0", "-map", "1:a:0"] : []),
      ...vp9Base,
      "-pass:v",
      "2",
      "-passlogfile",
      passlogPrefix,
      ...(keepAudio
        ? ["-c:a", "libopus", "-b:a", `${WEBM_AUDIO_BITRATE_KBPS}k`]
        : ["-an"]),
      "-map_metadata",
      "-1",
      "-map_chapters",
      "-1",
      finalOutputPath,
    ];

    return { pass1Args, pass2Args };
  }

  _buildClipboardCommand(filename: string): string {
    const formatInput = (input: string) =>
      this._isNetworkInput(input) ? `"${input}"` : input.replace(REGEX_WHITESPACE, "\\ ");
    const formattedFilename = formatInput(filename);
    const isCopy = Boolean(this._getCodecConfig().isCopy);
    const filterString = this._buildFilterString(isCopy);

    const finalOutputPath =
      this._resolveOutputPath(false) ||
      this.state.outputFilename ||
      this.state.getDefaultOutputFilename();

    const isWebm = this.state.outputFormat === "webm";
    if (isWebm) {
      const startSec = TimeUtils.isoToSeconds(this.state.timeArr[0]);
      const endSec = TimeUtils.isoToSeconds(this.state.timeArr[1]);
      const durationSec = Math.max(endSec - startSec, 1);
      const { videoBitrateKbps, keepAudio } = this.computeWebmBitrate(durationSec);
      const safeBitrate = Math.max(videoBitrateKbps, 1);
      const { isNetwork, extAudioUrl, hasExternalAudio } = this._resolveInputs(
        filename,
        keepAudio,
      );
      const tlsOption = !this.state.tlsVerify && isNetwork ? "-tls_verify 0 " : "";
      const audioTlsOption =
        hasExternalAudio && !this.state.tlsVerify && this._isNetworkInput(extAudioUrl!)
          ? "-tls_verify 0 "
          : "";
      const vp9Base = `-c:v libvpx-vp9 -b:v ${safeBitrate}k -row-mt 1 -fps_mode passthrough`;
      const audioOpt = keepAudio
        ? `-c:a libopus -b:a ${WEBM_AUDIO_BITRATE_KBPS}k`
        : "-an";
      const passlog = "/tmp/pureiina-passlog";
      const vfLine = filterString ? [`-vf "${filterString}" \\`] : [];

      return [
        `ffmpeg ${tlsOption}-ss ${this.state.timeArr[0]} -to ${this.state.timeArr[1]} \\`,
        `-i ${formattedFilename} \\`,
        ...vfLine,
        `${vp9Base} -pass:v 1 -passlogfile ${passlog} -an -f null /dev/null && \\`,
        `ffmpeg ${tlsOption}-ss ${this.state.timeArr[0]} -to ${this.state.timeArr[1]} \\`,
        `-i ${formattedFilename} \\`,
        ...(hasExternalAudio
          ? [
              `${audioTlsOption}-ss ${this.state.timeArr[0]} -to ${this.state.timeArr[1]} \\`,
              `-i ${formatInput(extAudioUrl!)} \\`,
            ]
          : []),
        ...vfLine,
        `${hasExternalAudio ? "-map 0:v:0 -map 1:a:0 " : ""}${vp9Base} -pass:v 2 -passlogfile ${passlog} ${audioOpt} \\`,
        `-map_metadata -1 -map_chapters -1 \\`,
        `${finalOutputPath} && echo ${finalOutputPath}`,
      ].join("\n");
    }

    const { isNetwork, extAudioUrl, hasExternalAudio } = this._resolveInputs(filename, true);
    const tlsOption = !this.state.tlsVerify && isNetwork ? "-tls_verify 0 " : "";
    const audioTlsOption =
      hasExternalAudio && !this.state.tlsVerify && this._isNetworkInput(extAudioUrl!)
        ? "-tls_verify 0 "
        : "";
    const { codecArgs, miscArgs } = this._getEncodingArgGroups();
    const mapOption = hasExternalAudio ? "-map 0:v:0 -map 1:a:0 " : "";

    const lines = [
      `ffmpeg ${tlsOption}-ss ${this.state.timeArr[0]} -to ${this.state.timeArr[1]} \\`,
      `-i ${formattedFilename} \\`,
      ...(hasExternalAudio
        ? [
            `${audioTlsOption}-ss ${this.state.timeArr[0]} -to ${this.state.timeArr[1]} \\`,
            `-i ${formatInput(extAudioUrl!)} \\`,
          ]
        : []),
      ...(filterString ? [`-vf "${filterString}" \\`] : []),
      `${mapOption}${codecArgs.join(" ")} \\`,
      `${miscArgs.join(" ")} \\`,
      `${finalOutputPath} && echo ${finalOutputPath}`,
    ];

    return lines.join("\n");
  }
}
