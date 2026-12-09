import React, { memo, type ChangeEvent, type FocusEvent } from 'react';
import type {
  AudioCodec,
  OutputFormat,
  QualityPreset,
  ScalePreset,
  SubtitleBurnTrackSummary,
  VideoCodec,
} from '../../../src/types';
import { postToBackend } from '../../shared/webview-ipc';
import { hasOutputFormatExtension, replaceOutputFormatExtension } from './output-filename-extension';
import type { SidebarDispatch } from '../state/sidebar-state';

interface OutputSettingsProps {
  filename: string;
  outputFormat: OutputFormat;
  codec: VideoCodec;
  audioCodec: AudioCodec;
  qualityPreset: QualityPreset;
  scalePreset: ScalePreset;
  gifFps: number;
  gifSpeed: number;
  gifMaxDimension: number;
  webmTargetSizeKb: number;
  burnSubtitles: boolean;
  subtitleTrack: SubtitleBurnTrackSummary | null;
  useCrop: boolean;
  dispatch: SidebarDispatch;
}

/**
 * Output filename, format, and the format's encoder settings (GIF, WebM or MP4/MKV/MOV),
 * subtitle burn-in, and the Stream Copy warnings.
 */
export const OutputSettings = memo(function OutputSettings(props: OutputSettingsProps) {
  const {
    filename,
    outputFormat,
    codec,
    audioCodec,
    qualityPreset,
    scalePreset,
    gifFps,
    gifSpeed,
    gifMaxDimension,
    webmTargetSizeKb,
    burnSubtitles,
    subtitleTrack,
    useCrop,
    dispatch,
  } = props;

  const handleFilenameChange = (e: ChangeEvent<HTMLInputElement>) => {
    dispatch({ type: 'update', changes: { filename: e.target.value } });
  };

  const handleFilenameBlur = (e: FocusEvent<HTMLInputElement>) => {
    let fn = e.target.value;
    if (fn && !hasOutputFormatExtension(fn)) {
      fn += `.${outputFormat}`;
      dispatch({ type: 'update', changes: { filename: fn } });
    }
    postToBackend('set-filename', { filename: fn });
  };

  const handleOutputFormatChange = (e: ChangeEvent<HTMLSelectElement>) => {
    const newFormat = e.target.value as OutputFormat;
    if (filename && hasOutputFormatExtension(filename)) {
      const updated = replaceOutputFormatExtension(filename, newFormat);
      dispatch({ type: 'update', changes: { outputFormat: newFormat, filename: updated } });
      postToBackend('set-filename', { filename: updated });
    } else {
      dispatch({ type: 'update', changes: { outputFormat: newFormat } });
    }
    postToBackend('set-output-format', { outputFormat: newFormat });
  };

  const handleQualityPresetChange = (e: ChangeEvent<HTMLSelectElement>) => {
    const newQuality = e.target.value as QualityPreset;
    dispatch({ type: 'update', changes: { qualityPreset: newQuality } });
    postToBackend('set-quality-preset', { qualityPreset: newQuality });
  };

  const handleScalePresetChange = (e: ChangeEvent<HTMLSelectElement>) => {
    const newScale = e.target.value as ScalePreset;
    dispatch({ type: 'update', changes: { scalePreset: newScale } });
    postToBackend('set-scale-preset', { scalePreset: newScale });
  };

  const handleGifFpsChange = (e: ChangeEvent<HTMLSelectElement>) => {
    const fps = Number(e.target.value);
    dispatch({ type: 'update', changes: { gifFps: fps } });
    postToBackend('set-gif-settings', { gifFps: fps });
  };

  const handleGifSpeedChange = (e: ChangeEvent<HTMLSelectElement>) => {
    const speed = Number(e.target.value);
    dispatch({ type: 'update', changes: { gifSpeed: speed } });
    postToBackend('set-gif-settings', { gifSpeed: speed });
  };

  const handleGifMaxDimensionChange = (e: ChangeEvent<HTMLSelectElement>) => {
    const maxDim = Number(e.target.value);
    dispatch({ type: 'update', changes: { gifMaxDimension: maxDim } });
    postToBackend('set-gif-settings', { gifMaxDimension: maxDim });
  };

  const handleWebmTargetSizeChange = (e: ChangeEvent<HTMLInputElement>) => {
    const val = Number(e.target.value);
    if (Number.isFinite(val)) {
      dispatch({ type: 'update', changes: { webmTargetSizeKb: val } });
    }
  };

  const handleWebmTargetSizeBlur = (e: FocusEvent<HTMLInputElement>) => {
    const val = Math.max(100, Math.round(Number(e.target.value) || 4000));
    dispatch({ type: 'update', changes: { webmTargetSizeKb: val } });
    postToBackend('set-webm-target-size', { webmTargetSizeKb: val });
  };

  const handleCodecChange = (e: ChangeEvent<HTMLSelectElement>) => {
    const newCodec = e.target.value as VideoCodec;
    dispatch({ type: 'update', changes: { codec: newCodec } });
    postToBackend('set-codec', { codec: newCodec });
  };

  const handleAudioCodecChange = (e: ChangeEvent<HTMLSelectElement>) => {
    const newAudioCodec = e.target.value as AudioCodec;
    dispatch({ type: 'update', changes: { audioCodec: newAudioCodec } });
    postToBackend('set-audio-codec', { audioCodec: newAudioCodec });
  };

  const handleBurnSubtitlesChange = (e: ChangeEvent<HTMLInputElement>) => {
    const checked = e.target.checked;
    dispatch({ type: 'update', changes: { burnSubtitles: checked } });
    postToBackend('set-burn-subtitles', { burnSubtitles: checked });
  };

  return (
    <>
      <div className="input-group">
        <label htmlFor="output-filename-input">Output Filename</label>
        <input
          id="output-filename-input"
          type="text"
          value={filename}
          onChange={handleFilenameChange}
          onBlur={handleFilenameBlur}
          className="text-input"
          placeholder="e.g. output.mp4"
          aria-label="Output filename"
          title="Output filename (appends .mp4 if omitted)"
        />
      </div>

      <div className="select-grid">
        <div className="input-group">
          <label htmlFor="output-format-select">Format</label>
          <select
            id="output-format-select"
            value={outputFormat}
            onChange={handleOutputFormatChange}
            className="text-input select-input"
            aria-label="Output format"
            title="Select output container format"
          >
            <option value="mp4">MP4</option>
            <option value="mkv">MKV</option>
            <option value="mov">MOV</option>
            <option value="webm">WebM</option>
            <option value="gif">GIF</option>
          </select>
        </div>

        {outputFormat === 'gif' ? (
          <div className="input-group">
            <label htmlFor="gif-fps-select">Framerate</label>
            <select
              id="gif-fps-select"
              value={gifFps}
              onChange={handleGifFpsChange}
              className="text-input select-input"
              aria-label="GIF framerate"
              title="Target output framerate (FPS)"
            >
              <option value={10}>10 fps</option>
              <option value={12}>12 fps</option>
              <option value={15}>15 fps</option>
              <option value={20}>20 fps</option>
              <option value={24}>24 fps</option>
              <option value={30}>30 fps</option>
            </select>
          </div>
        ) : outputFormat === 'webm' ? (
          <div className="input-group">
            <label htmlFor="webm-target-size-input">Target (KB)</label>
            <input
              id="webm-target-size-input"
              type="number"
              min={100}
              step={500}
              value={webmTargetSizeKb}
              onChange={handleWebmTargetSizeChange}
              onBlur={handleWebmTargetSizeBlur}
              className="text-input"
              aria-label="WebM target file size in kilobytes"
              title="Target WebM file size in KB (2-pass VP9 + Opus)"
            />
          </div>
        ) : (
          <div className="input-group">
            <label htmlFor="quality-preset-select">Quality</label>
            <select
              id="quality-preset-select"
              value={qualityPreset}
              onChange={handleQualityPresetChange}
              disabled={codec === 'copy'}
              className="text-input select-input"
              aria-label="Encoding quality preset"
              title={
                codec === 'copy'
                  ? 'Quality does not apply to Stream Copy'
                  : 'Select encoding quality preset'
              }
            >
              <option value="high">High</option>
              <option value="balanced">Balanced</option>
              <option value="compact">Compact</option>
            </select>
          </div>
        )}
      </div>

      {outputFormat === 'gif' ? (
        <div className="select-grid">
          <div className="input-group">
            <label htmlFor="gif-speed-select">Speed</label>
            <select
              id="gif-speed-select"
              value={gifSpeed}
              onChange={handleGifSpeedChange}
              className="text-input select-input"
              aria-label="GIF playback speed"
              title="Playback speed multiplier (e.g. 0.5x = half, 2x = double)"
            >
              <option value={0.5}>0.5×</option>
              <option value={0.75}>0.75×</option>
              <option value={1}>1×</option>
              <option value={1.5}>1.5×</option>
              <option value={2}>2×</option>
              <option value={3}>3×</option>
            </select>
          </div>

          <div className="input-group">
            <label htmlFor="gif-max-dim-select">Max Size</label>
            <select
              id="gif-max-dim-select"
              value={gifMaxDimension}
              onChange={handleGifMaxDimensionChange}
              className="text-input select-input"
              aria-label="GIF maximum dimension"
              title="Scale longer side to target pixels (Lanczos), keeping aspect ratio"
            >
              <option value={0}>Original</option>
              <option value={1080}>1080px</option>
              <option value={720}>720px</option>
              <option value={540}>540px</option>
              <option value={480}>480px</option>
              <option value={360}>360px</option>
              <option value={320}>320px</option>
              <option value={240}>240px</option>
            </select>
          </div>
        </div>
      ) : outputFormat === 'webm' ? (
        <>
          <div className="select-grid">
            <div className="input-group">
              <label htmlFor="webm-video-codec-select">Video Codec</label>
              <select
                id="webm-video-codec-select"
                value="vp9"
                disabled
                className="text-input select-input"
                aria-label="WebM video codec"
                title="WebM uses 2-pass VP9 (libvpx-vp9)"
              >
                <option value="vp9">VP9 (2-pass)</option>
              </select>
            </div>

            <div className="input-group">
              <label htmlFor="webm-audio-codec-select">Audio Codec</label>
              <select
                id="webm-audio-codec-select"
                value={audioCodec === 'none' ? 'none' : 'libopus'}
                onChange={handleAudioCodecChange}
                className="text-input select-input"
                aria-label="WebM audio codec"
                title="WebM uses Opus (64 kbps) or no audio"
              >
                <option value="libopus">Opus (64k)</option>
                <option value="none">None</option>
              </select>
            </div>
          </div>

          <div className="input-group">
            <label htmlFor="scale-preset-select">Resolution / Scale</label>
            <select
              id="scale-preset-select"
              value={scalePreset}
              onChange={handleScalePresetChange}
              className="text-input select-input"
              aria-label="Output resolution scale"
              title="Scale output video resolution"
            >
              <option value="original">Original</option>
              <option value="1080p">1080p</option>
              <option value="720p">720p</option>
              <option value="480p">480p</option>
              <option value="50%">50%</option>
            </select>
          </div>
        </>
      ) : (
        <>
          <div className="select-grid">
            <div className="input-group">
              <label htmlFor="codec-select">Video Codec</label>
              <select
                id="codec-select"
                value={codec}
                onChange={handleCodecChange}
                className="text-input select-input"
                aria-label="Video codec"
                title="Select video encoder or stream copy"
              >
                <option value="x264">x264</option>
                <option value="x265">x265</option>
                <option value="h264_videotoolbox">h264_vt</option>
                <option value="hevc_videotoolbox">hevc_vt</option>
                <option value="copy">Copy</option>
              </select>
            </div>

            <div className="input-group">
              <label htmlFor="audio-codec-select">Audio Codec</label>
              <select
                id="audio-codec-select"
                value={audioCodec}
                onChange={handleAudioCodecChange}
                className="text-input select-input"
                aria-label="Audio codec"
                title="Select audio encoder, stream copy, or no audio"
              >
                <option value="aac">AAC</option>
                <option value="copy">Copy</option>
                <option value="alac">ALAC</option>
                <option value="libopus">Opus</option>
                <option value="libmp3lame">MP3</option>
                <option value="none">None</option>
              </select>
            </div>
          </div>

          <div className="input-group">
            <label htmlFor="scale-preset-select">Resolution / Scale</label>
            <select
              id="scale-preset-select"
              value={scalePreset}
              onChange={handleScalePresetChange}
              disabled={codec === 'copy'}
              className="text-input select-input"
              aria-label="Output resolution scale"
              title={
                codec === 'copy'
                  ? 'Scaling cannot be combined with Stream Copy'
                  : 'Scale output video resolution'
              }
            >
              <option value="original">Original</option>
              <option value="1080p">1080p</option>
              <option value="720p">720p</option>
              <option value="480p">480p</option>
              <option value="50%">50%</option>
            </select>
          </div>
        </>
      )}

      <div className="input-group">
        <div className="checkbox-row">
          <input
            type="checkbox"
            id="burn-subtitles"
            checked={burnSubtitles}
            onChange={handleBurnSubtitlesChange}
            aria-describedby="burn-subtitles-status"
            title="Render the subtitle track selected in IINA into the exported video"
          />
          <label htmlFor="burn-subtitles">Burn subtitles</label>
        </div>
        {burnSubtitles ? (
          <div
            id="burn-subtitles-status"
            className={`field-status ${subtitleTrack && !subtitleTrack.burnable ? 'invalid' : ''}`}
            role="status"
          >
            {subtitleTrack
              ? subtitleTrack.burnable
                ? subtitleTrack.label
                : `${subtitleTrack.label}: ${subtitleTrack.reason ?? "can't be burned"}`
              : 'No subtitle track selected in IINA'}
          </div>
        ) : null}
      </div>

      {burnSubtitles && codec === 'copy' && outputFormat !== 'gif' && outputFormat !== 'webm' ? (
        <div className="warning-banner" role="alert">
          Burning subtitles needs re-encoding. Switch Video Codec away from Stream Copy.
        </div>
      ) : null}

      {codec === 'copy' && outputFormat !== 'gif' && outputFormat !== 'webm' && (useCrop || scalePreset !== 'original') && (
        <div className="warning-banner" role="alert">
          Stream Copy ignores crop and scale filters. Switch Video Codec to re-encode if you want crop or scaling applied.
        </div>
      )}
    </>
  );
});
