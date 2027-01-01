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
import type { SidebarDispatch } from '../state/sidebar-state';
import { GifSettings } from './gif-settings';
import { hasOutputFormatExtension } from './output-filename-extension';
import { SubtitleBurnSettings } from './subtitle-burn-settings';
import { VideoEncoderSettings } from './video-encoder-settings';
import { WebmSettings } from './webm-settings';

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
  ffmpegCanBurnSubtitles: boolean | null;
  isDownloadingFFmpeg: boolean;
  ffmpegSetupPrompted: boolean;
  useCrop: boolean;
  dispatch: SidebarDispatch;
}

/**
 * Output filename, then the settings for the chosen format (GIF, WebM or MP4/MKV/MOV) and
 * subtitle burn-in. Each part is its own memoised component, so changing one setting only
 * re-renders the part that shows it.
 */
export const OutputSettings = memo(function OutputSettings(props: OutputSettingsProps) {
  const { filename, outputFormat, dispatch } = props;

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

      {outputFormat === 'gif' ? (
        <GifSettings
          outputFormat={outputFormat}
          filename={filename}
          gifFps={props.gifFps}
          gifSpeed={props.gifSpeed}
          gifMaxDimension={props.gifMaxDimension}
          dispatch={dispatch}
        />
      ) : outputFormat === 'webm' ? (
        <WebmSettings
          outputFormat={outputFormat}
          filename={filename}
          audioCodec={props.audioCodec}
          scalePreset={props.scalePreset}
          webmTargetSizeKb={props.webmTargetSizeKb}
          dispatch={dispatch}
        />
      ) : (
        <VideoEncoderSettings
          outputFormat={outputFormat}
          filename={filename}
          codec={props.codec}
          audioCodec={props.audioCodec}
          qualityPreset={props.qualityPreset}
          scalePreset={props.scalePreset}
          dispatch={dispatch}
        />
      )}

      <SubtitleBurnSettings
        outputFormat={outputFormat}
        codec={props.codec}
        scalePreset={props.scalePreset}
        useCrop={props.useCrop}
        burnSubtitles={props.burnSubtitles}
        subtitleTrack={props.subtitleTrack}
        ffmpegCanBurnSubtitles={props.ffmpegCanBurnSubtitles}
        isDownloadingFFmpeg={props.isDownloadingFFmpeg}
        ffmpegSetupPrompted={props.ffmpegSetupPrompted}
        dispatch={dispatch}
      />
    </>
  );
});
