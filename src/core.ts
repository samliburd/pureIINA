const { core, preferences, utils, sidebar, mpv } = iina;
import {
  DEFAULT_START_TIME,
  FFMPEG_DEFAULTS,
  REGEX_WHITESPACE,
  CODEC_CONFIGS,
  DEFAULT_CODEC,
  CodecOptionConfig,
  isValidVideoCodec,
  AUDIO_CODEC_CONFIGS,
  DEFAULT_AUDIO_CODEC,
  isValidAudioCodec,
  DEFAULT_OUTPUT_FORMAT,
  isValidOutputFormat,
  DEFAULT_QUALITY_PRESET,
  QUALITY_VALUES,
  isValidQualityPreset,
  DEFAULT_SCALE_PRESET,
  SCALE_FILTERS,
  isValidScalePreset,
  DEFAULT_GIF_FPS,
  DEFAULT_GIF_SPEED,
  DEFAULT_GIF_MAX_DIMENSION,
  isValidGifFps,
  isValidGifSpeed,
  isValidGifMaxDimension,
  DEFAULT_WEBM_TARGET_SIZE_KB,
  WEBM_AUDIO_BITRATE_KBPS,
  isValidWebmTargetSizeKb,
} from "./constants";
import { TimeUtils, CoordinateUtils, UserPrompts } from "./utils";
import * as helpers from "./helpers";
import { Dimensions, Point, Rect, FFMPEGCommandResult, VideoCodec, AudioCodec, OutputFormat, QualityPreset, ScalePreset } from "./types";

export class AppState {
  dimensions: Dimensions | null = null;
  frame: Rect | null = null;
  scale: number | null = null;
  offsetX: number = 0;
  offsetY: number = 0;
  rectangleCoordinates: Rect | null = null;
  normalizedCoordinates: Rect | null = null;
  isHidden: boolean = true;
  timeArr: string[];
  outputDir: string | null;
  outputFilename: string = "";
  useCrop: boolean = false;
  showHud: boolean = false;
  previewCrop: boolean = false;
  previewLoop: boolean = false;
  startTime: string;
  endTime: string;
  isHDR: boolean = false;
  codec: VideoCodec = DEFAULT_CODEC;
  audioCodec: AudioCodec = DEFAULT_AUDIO_CODEC;
  outputFormat: OutputFormat = DEFAULT_OUTPUT_FORMAT;
  qualityPreset: QualityPreset = DEFAULT_QUALITY_PRESET;
  scalePreset: ScalePreset = DEFAULT_SCALE_PRESET;
  gifFps: number = DEFAULT_GIF_FPS;
  gifSpeed: number = DEFAULT_GIF_SPEED;
  gifMaxDimension: number = DEFAULT_GIF_MAX_DIMENSION;
  webmTargetSizeKb: number = DEFAULT_WEBM_TARGET_SIZE_KB;
  tlsVerify: boolean = true;

  constructor() {
    this.dimensions = null;
    this.frame = null;
    this.scale = null;
    this.rectangleCoordinates = null;
    this.normalizedCoordinates = null;
    this.isHidden = true;
    this.timeArr = [DEFAULT_START_TIME, this.getFormattedDuration()];

    const prefOutputDir = preferences.get("output_dir");
    if (prefOutputDir && typeof prefOutputDir === "string" && prefOutputDir.trim().length > 0) {
      this.outputDir = prefOutputDir.trim();
    } else {
      this.outputDir = null;
    }

    this.outputFilename = "";

    const defaultCrop = preferences.get("crop_mode_default");
    this.useCrop = Boolean(defaultCrop);
    this.showHud = Boolean(defaultCrop);

    this.startTime = DEFAULT_START_TIME;
    this.endTime = this.getFormattedDuration();

    const savedCodec = preferences.get("codec") || preferences.get("video_codec");
    if (isValidVideoCodec(savedCodec)) {
      this.codec = savedCodec;
    } else {
      this.codec = DEFAULT_CODEC;
    }

    const savedAudioCodec = preferences.get("audio_codec");
    if (isValidAudioCodec(savedAudioCodec)) {
      this.audioCodec = savedAudioCodec;
    } else {
      this.audioCodec = DEFAULT_AUDIO_CODEC;
    }

    this.outputFormat = DEFAULT_OUTPUT_FORMAT;
    this.qualityPreset = DEFAULT_QUALITY_PRESET;
    this.scalePreset = DEFAULT_SCALE_PRESET;

    const savedGifFps = Number(preferences.get("gif_fps"));
    this.gifFps = isValidGifFps(savedGifFps) ? savedGifFps : DEFAULT_GIF_FPS;

    const savedGifSpeed = Number(preferences.get("gif_speed"));
    this.gifSpeed = isValidGifSpeed(savedGifSpeed) ? savedGifSpeed : DEFAULT_GIF_SPEED;

    const savedGifMaxDim = Number(preferences.get("gif_max_dimension"));
    this.gifMaxDimension = isValidGifMaxDimension(savedGifMaxDim)
      ? savedGifMaxDim
      : DEFAULT_GIF_MAX_DIMENSION;

    const savedWebmTarget = Number(preferences.get("webm_target_size_kb"));
    this.webmTargetSizeKb = isValidWebmTargetSizeKb(savedWebmTarget)
      ? savedWebmTarget
      : DEFAULT_WEBM_TARGET_SIZE_KB;
  }

  getResolvedOutputDir(): string | null {
    if (this.outputDir && this.outputDir.trim().length > 0) {
      return this.outputDir.trim();
    }
    const prefOutputDir = preferences.get("output_dir");
    if (prefOutputDir && typeof prefOutputDir === "string" && prefOutputDir.trim().length > 0) {
      return prefOutputDir.trim();
    }
    return this.getInputFileDirectory();
  }

  getFormattedDuration(): string {
    return TimeUtils.secondsToISO(core.status.duration || 0);
  }

  getCurrentFilename(): string {
    return decodeURIComponent(core.status.url.replace("file://", ""));
  }

  getResolvedStreamInput(): string {
    const fallback = this.getCurrentFilename();
    try {
      const streamOpen = mpv.getString("stream-open-filename");
      if (
        streamOpen &&
        typeof streamOpen === "string" &&
        streamOpen.trim().length > 0 &&
        !streamOpen.startsWith("edl://")
      ) {
        const trimmed = streamOpen.trim();
        return trimmed.startsWith("file://")
          ? decodeURIComponent(trimmed.replace("file://", ""))
          : trimmed;
      }
    } catch {
      // Fallback to core.status.url
    }
    return fallback;
  }

  getExternalAudioStreamUrl(): string | null {
    if (this.audioCodec === "none" || this.outputFormat === "gif") return null;
    try {
      const tracks = mpv.getNative<Array<Record<string, any>>>("track-list");
      if (!Array.isArray(tracks)) return null;
      const extAudio = tracks.find(
        (t) =>
          t &&
          t.type === "audio" &&
          t.selected === true &&
          t.external === true &&
          typeof t["external-filename"] === "string" &&
          t["external-filename"].trim().length > 0 &&
          !t["external-filename"].startsWith("edl://"),
      );
      return extAudio ? extAudio["external-filename"].trim() : null;
    } catch {
      return null;
    }
  }

  getInputUrl(): string {
    return core.status.url || mpv.getString("path") || "";
  }

  isNetworkUrl(): boolean {
    const url = this.getInputUrl().toLowerCase();
    return url.startsWith("http://") || url.startsWith("https://");
  }

  getDefaultOutputFilename(): string {
    const fn = this.getCurrentFilename();
    const ext = this.outputFormat || DEFAULT_OUTPUT_FORMAT;
    if (this.isNetworkUrl()) {
      try {
        const cleanUrl = fn.split("?")[0].split("#")[0];
        const lastPart = cleanUrl.substring(cleanUrl.lastIndexOf("/") + 1);
        if (lastPart && lastPart.includes(".")) {
          const dotIdx = lastPart.lastIndexOf(".");
          return `${lastPart.substring(0, dotIdx)}.output.${ext}`;
        }
      } catch {
        // Fallback to generic output name
      }
      return `output.${ext}`;
    }
    return `${fn}.output.${ext}`;
  }

  getInputFileDirectory(): string | null {
    const url = core.status.url;
    if (!url || !url.startsWith("file://")) return null;

    const decodedPath = decodeURIComponent(url.replace("file://", ""));
    return decodedPath.substring(0, decodedPath.lastIndexOf("/"));
  }

  reset(): void {
    // Legacy reset properties removed
  }
}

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

  _buildDirectCommand(filename: string): FFMPEGCommandResult | null {
    if (!this.state.outputFilename) {
      this.state.outputFilename = this.state.getDefaultOutputFilename();
    }

    // Output dir precedence: Session outputDir > Preferences output_dir > Input file directory
    const resolvedOutputDir = this.state.getResolvedOutputDir();

    if (!resolvedOutputDir) {
      core.osd(
        "Error: Cannot determine output directory. Is this a local file?",
      );
      return null;
    }

    const finalOutputFilename = this.state.outputFilename.startsWith("/") 
      ? this.state.outputFilename 
      : `${resolvedOutputDir}/${this.state.outputFilename}`;

    const isNetwork = this._isNetworkInput(filename);
    const tlsArgs = (!this.state.tlsVerify && isNetwork) ? ["-tls_verify", "0"] : [];
    const seekArgs = ["-ss", this.state.timeArr[0], "-to", this.state.timeArr[1]];

    const extAudioUrl = this.state.getExternalAudioStreamUrl();
    const hasExternalAudio = Boolean(extAudioUrl && extAudioUrl !== filename);
    const audioTlsArgs =
      hasExternalAudio && !this.state.tlsVerify && this._isNetworkInput(extAudioUrl!)
        ? ["-tls_verify", "0"]
        : [];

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
    const isNetwork = this._isNetworkInput(filename);
    const tlsArgs = !this.state.tlsVerify && isNetwork ? ["-tls_verify", "0"] : [];
    const seekArgs = ["-ss", this.state.timeArr[0], "-to", this.state.timeArr[1]];

    const extAudioUrl = keepAudio ? this.state.getExternalAudioStreamUrl() : null;
    const hasExternalAudio = Boolean(extAudioUrl && extAudioUrl !== filename);
    const audioTlsArgs =
      hasExternalAudio && !this.state.tlsVerify && this._isNetworkInput(extAudioUrl!)
        ? ["-tls_verify", "0"]
        : [];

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

    const resolvedOutputDir = this.state.getResolvedOutputDir() || "";
    const basePath = resolvedOutputDir ? `${resolvedOutputDir}/` : "";
    const outputName = this.state.outputFilename || this.state.getDefaultOutputFilename();
    const finalOutputPath = outputName.startsWith("/") 
      ? outputName 
      : `${basePath}${outputName}`;

    const isNetwork = this._isNetworkInput(filename);
    const tlsOption = (!this.state.tlsVerify && isNetwork) ? "-tls_verify 0 " : "";

    if (this.state.outputFormat === "webm") {
      const startSec = TimeUtils.isoToSeconds(this.state.timeArr[0]);
      const endSec = TimeUtils.isoToSeconds(this.state.timeArr[1]);
      const durationSec = Math.max(endSec - startSec, 1);
      const { videoBitrateKbps, keepAudio } = this.computeWebmBitrate(durationSec);
      const safeBitrate = Math.max(videoBitrateKbps, 1);
      const extAudioUrl = keepAudio ? this.state.getExternalAudioStreamUrl() : null;
      const hasExternalAudio = Boolean(extAudioUrl && extAudioUrl !== filename);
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

    const extAudioUrl = this.state.getExternalAudioStreamUrl();
    const hasExternalAudio = Boolean(extAudioUrl && extAudioUrl !== filename);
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

export class VideoProcessor {
  state: AppState;
  commandBuilder: FFMPEGCommandBuilder;

  constructor(state: AppState) {
    this.state = state;
    this.commandBuilder = new FFMPEGCommandBuilder(state);
  }

  updateVideoVariables(): void {
    if (!core.window.frame || !core.status.videoWidth || !core.status.videoHeight) return;

    this.state.dimensions = {
      videoWidth: core.status.videoWidth,
      videoHeight: core.status.videoHeight,
    };
    this.state.frame = core.window.frame;

    const windowWidth = this.state.frame.width;
    const windowHeight = this.state.frame.height;

    let scale = 1;
    let offsetX = 0;
    let offsetY = 0;

    if (windowWidth > 0 && windowHeight > 0) {
      let videoAspect = this.state.dimensions.videoWidth / this.state.dimensions.videoHeight;
      try {
        const videoParams = mpv.getNative<Record<string, any>>("video-params");
        if (videoParams && videoParams.aspect && Number(videoParams.aspect) > 0) {
          videoAspect = Number(videoParams.aspect);
        }
      } catch {}

      const windowAspect = windowWidth / windowHeight;
      if (windowAspect > videoAspect) {
        // Pillarboxing: black bars on left and right
        const dispW = windowHeight * videoAspect;
        offsetX = (windowWidth - dispW) / 2;
        offsetY = 0;
        scale = this.state.dimensions.videoHeight / windowHeight;
      } else {
        // Letterboxing: black bars on top and bottom
        const dispH = windowWidth / videoAspect;
        offsetX = 0;
        offsetY = (windowHeight - dispH) / 2;
        scale = this.state.dimensions.videoWidth / windowWidth;
      }
    }

    this.state.scale = scale;
    this.state.offsetX = offsetX;
    this.state.offsetY = offsetY;



    try {
      const videoParams = mpv.getNative<Record<string, any>>("video-params") || {};
      const gamma = videoParams["gamma"] || mpv.getString("video-params/gamma");
      const sigPeak = videoParams["sig-peak"];
      
      this.state.isHDR = gamma === "smpte2084" || gamma === "pq" || gamma === "arib-std-b67" || gamma === "hlg" || (sigPeak && Number(sigPeak) > 1) ? true : false;
    } catch {
      this.state.isHDR = false;
    }
  }

  setTimePosition(index: number): string {
    const timePos = TimeUtils.getCurrentTimePosition();
    this.state.timeArr[index] = timePos;
    return timePos;
  }

  toggleCrop(): void {
    this.state.useCrop = !this.state.useCrop;
    this.state.showHud = this.state.useCrop;
    if (!this.state.useCrop) {
      this.state.previewCrop = false;
    }
    core.osd(`Crop ${this.state.useCrop ? "enabled" : "disabled"}`);
  }

  togglePreviewCrop(): void {
    this.state.previewCrop = !this.state.previewCrop;
    if (this.state.previewCrop && !this.state.useCrop) {
      this.state.useCrop = true;
      this.state.showHud = true;
    }
    core.osd(`Crop preview ${this.state.previewCrop ? "enabled" : "disabled"}`);
  }

  resetCrop(): void {
    this.state.normalizedCoordinates = null;
    this.state.previewCrop = false;
    core.osd("Crop reset");
  }

  applyPreviewLoop(seekIfOutside: boolean = false): void {
    if (!this.state.previewLoop) {
      try {
        mpv.set("ab-loop-a", "no");
        mpv.set("ab-loop-b", "no");
      } catch {}
      return;
    }

    const startSec = TimeUtils.isoToSeconds(this.state.timeArr[0]);
    const endSec = TimeUtils.isoToSeconds(this.state.timeArr[1]);

    if (!Number.isFinite(startSec) || !Number.isFinite(endSec) || endSec <= startSec) {
      this.state.previewLoop = false;
      try {
        mpv.set("ab-loop-a", "no");
        mpv.set("ab-loop-b", "no");
      } catch {}
      core.osd("End time must be after start time");
      return;
    }

    try {
      mpv.set("ab-loop-a", startSec);
      mpv.set("ab-loop-b", endSec);
    } catch {}

    if (seekIfOutside) {
      const pos = core.status.position || 0;
      if (pos < startSec || pos >= endSec - 0.05) {
        core.seekTo(startSec);
      }
      if (core.status.paused) {
        core.resume();
      }
    }
  }

  togglePreviewLoop(): void {
    const nextState = !this.state.previewLoop;
    this.state.previewLoop = nextState;
    this.applyPreviewLoop(nextState);

    if (nextState && this.state.previewLoop) {
      core.osd(`Loop preview enabled (${this.state.timeArr[0]} - ${this.state.timeArr[1]})`);
    } else if (!nextState) {
      core.osd("Loop preview disabled");
    }
  }

  resetPreviewLoop(): void {
    this.state.previewLoop = false;
    this.applyPreviewLoop(false);
  }



  setCropFromString(cropStr: string): boolean {
    if (!this.state.useCrop) {
      this.state.useCrop = true;
      this.state.showHud = true;
    }

    const parsedCrop = CoordinateUtils.parseCropString(cropStr);

    if (!parsedCrop) {
      core.osd(
        "Invalid crop format. Please use width:height:x:y format (e.g., 1280:720:100:50)",
      );
      return false;
    }

    if (!this.state.dimensions) return false;
    const { videoWidth, videoHeight } = this.state.dimensions;

    if (parsedCrop.width <= 0 || parsedCrop.height <= 0) {
      core.osd("Crop width and height must be greater than 0");
      return false;
    }

    if (parsedCrop.x < 0 || parsedCrop.y < 0) {
      core.osd("Crop x and y coordinates must be 0 or greater");
      return false;
    }

    if (
      parsedCrop.x + parsedCrop.width > videoWidth ||
      parsedCrop.y + parsedCrop.height > videoHeight
    ) {
      core.osd(
        `Crop area exceeds video dimensions (${videoWidth}x${videoHeight})`,
      );
      return false;
    }
    const toEven = (val: number) => Math.round(val / 2) * 2;
    parsedCrop.width = toEven(parsedCrop.width);
    parsedCrop.height = toEven(parsedCrop.height);
    parsedCrop.x = toEven(parsedCrop.x);
    parsedCrop.y = toEven(parsedCrop.y);

    this.state.normalizedCoordinates = parsedCrop;

    core.osd(
      `Crop set to: ${parsedCrop.width}:${parsedCrop.height}:${parsedCrop.x}:${parsedCrop.y}`,
    );
    return true;
  }


  async executeFFMPEG(ffmpegPath: string): Promise<void> {
    const commandResult = this.commandBuilder.buildCommand(true);
    if (
      !commandResult ||
      typeof commandResult === "string" ||
      !("args" in commandResult)
    )
      return;

    const { args, outputFilename } = commandResult;
    const cleanedArgs = args.filter((entry) => entry !== "");

    const inputFilename = this.state.getCurrentFilename();
    helpers.logger(`Processing ${inputFilename} -> ${outputFilename}`);

      try {
        const startSec = TimeUtils.isoToSeconds(this.state.timeArr[0]);
        const endSec = TimeUtils.isoToSeconds(this.state.timeArr[1]);
        const speedFactor = this.state.outputFormat === "gif" ? this.state.gifSpeed : 1;
        const durationUs = ((endSec - startSec) / speedFactor) * 1_000_000;

        if (durationUs <= 0) {
          const message =
            startSec > endSec
              ? "Error: Start time must be before end time."
              : "Error: Start and end times are the same.";
          core.osd(message);
          sidebar.postMessage("ffmpeg-result", { message, error: true });
          return;
        }

        sidebar.postMessage("ffmpeg-progress", { progress: 0 });

        let lastOsdPct = -1;
        let maxReportedPct = 0;
        const reportProgress = (pct: number, label?: string) => {
          const clamped = Math.max(maxReportedPct, Math.min(100, pct));
          maxReportedPct = clamped;
          sidebar.postMessage("ffmpeg-progress", { progress: clamped, label });
          const currentDecile = Math.floor(clamped / 10) * 10;
          if (currentDecile > lastOsdPct) {
            core.osd(`Encoding Progress: ${currentDecile}%`);
            lastOsdPct = currentDecile;
          }
        };

        let result: { status: number; stdout: string; stderr: string };

        if (this.state.outputFormat === "webm") {
          const durationSec = endSec - startSec;
          const { videoBitrateKbps, keepAudio } = this.commandBuilder.computeWebmBitrate(durationSec);
          if (videoBitrateKbps <= 0) {
            sidebar.postMessage("ffmpeg-progress", { progress: null });
            const message = "Error: Target file size is too small for this clip duration.";
            core.osd(message);
            sidebar.postMessage("ffmpeg-result", { message, error: true });
            return;
          }

          const passlogPrefix = utils.resolvePath("@tmp/pureiina-passlog");
          const { pass1Args, pass2Args } = this.commandBuilder.buildWebmTwoPassArgs(
            this.state.getResolvedStreamInput(),
            outputFilename,
            passlogPrefix,
            videoBitrateKbps,
            keepAudio,
          );

          core.osd(`WebM Pass 1 (${videoBitrateKbps} kbps)...`);
          reportProgress(0, "Pass 1/2");
          let pass1Ticks = 0;
          const pass1Result = await helpers.callFFMPEG(
            ffmpegPath,
            pass1Args,
            (timeUs) => {
              if (durationUs > 0) {
                reportProgress((timeUs / durationUs) * 50, "Pass 1/2");
              }
            },
            () => {
              pass1Ticks += 1;
              const estimatedPct = 48 * (1 - Math.exp(-pass1Ticks / 6));
              reportProgress(estimatedPct, "Pass 1/2");
            },
          );

          if (pass1Result.status !== 0) {
            sidebar.postMessage("ffmpeg-progress", { progress: null });
            helpers.logger(`FFmpeg WebM Pass 1 failed with status: ${pass1Result.status}`);
            sidebar.postMessage("ffmpeg-result", {
              message: `Error (Pass 1): ${pass1Result.stderr || "Unknown error"}`,
              error: true,
            });
            return;
          }

          core.osd("WebM Pass 2...");
          reportProgress(50, "Pass 2/2");
          result = await helpers.callFFMPEG(ffmpegPath, pass2Args, (timeUs) => {
            if (durationUs > 0) {
              reportProgress(50 + (timeUs / durationUs) * 50, "Pass 2/2");
            }
          });
        } else {
          result = await helpers.callFFMPEG(ffmpegPath, cleanedArgs, (timeUs) => {
            if (durationUs > 0) {
              reportProgress((timeUs / durationUs) * 100);
            }
          });
        }

        sidebar.postMessage("ffmpeg-progress", { progress: null });

        if (result.status === 0) {
          helpers.logger(`Video successfully processed: ${outputFilename}`);
          sidebar.postMessage("ffmpeg-result", {
            message: `Output saved to:\n${outputFilename}`,
            error: false,
            outputPath: outputFilename,
          });
        } else {
          helpers.logger(`FFmpeg failed with status: ${result.status}`);
          sidebar.postMessage("ffmpeg-result", { message: `Error: ${result.stderr || 'Unknown error'}`, error: true });
        }
      } catch (error: any) {
        sidebar.postMessage("ffmpeg-progress", { progress: null });
        sidebar.postMessage("ffmpeg-result", { message: `Error: ${error.message || error}`, error: true });
        helpers.logger(`Error executing FFmpeg: ${error}`);
      }
    }
}
