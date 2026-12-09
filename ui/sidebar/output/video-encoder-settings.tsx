import React, { memo } from 'react';
import type { AudioCodec, OutputFormat, QualityPreset, ScalePreset, VideoCodec } from '../../../src/types';
import { SelectField } from '../lib/select-field';
import { commitSetting } from '../state/commit-setting';
import type { SidebarDispatch } from '../state/sidebar-state';
import { FormatSelect, ScalePresetSelect } from './output-fields';

interface VideoEncoderSettingsProps {
  outputFormat: OutputFormat;
  filename: string;
  codec: VideoCodec;
  audioCodec: AudioCodec;
  qualityPreset: QualityPreset;
  scalePreset: ScalePreset;
  dispatch: SidebarDispatch;
}

/** Format, quality, codecs and resolution for MP4, MKV and MOV output. */
export const VideoEncoderSettings = memo(function VideoEncoderSettings(props: VideoEncoderSettingsProps) {
  const { outputFormat, filename, codec, audioCodec, qualityPreset, scalePreset, dispatch } = props;
  const isStreamCopy = codec === 'copy';

  return (
    <>
      <div className="select-grid">
        <FormatSelect outputFormat={outputFormat} filename={filename} dispatch={dispatch} />
        <SelectField
          id="quality-preset-select"
          label="Quality"
          value={qualityPreset}
          onChange={(value) => commitSetting(dispatch, 'set-quality-preset', { qualityPreset: value as QualityPreset })}
          disabled={isStreamCopy}
          ariaLabel="Encoding quality preset"
          title={isStreamCopy ? 'Quality does not apply to Stream Copy' : 'Select encoding quality preset'}
        >
          <option value="high">High</option>
          <option value="balanced">Balanced</option>
          <option value="compact">Compact</option>
        </SelectField>
      </div>

      <div className="select-grid">
        <SelectField
          id="codec-select"
          label="Video Codec"
          value={codec}
          onChange={(value) => commitSetting(dispatch, 'set-codec', { codec: value as VideoCodec })}
          ariaLabel="Video codec"
          title="Select video encoder or stream copy"
        >
          <option value="x264">x264</option>
          <option value="x265">x265</option>
          <option value="h264_videotoolbox">h264_vt</option>
          <option value="hevc_videotoolbox">hevc_vt</option>
          <option value="copy">Copy</option>
        </SelectField>
        <SelectField
          id="audio-codec-select"
          label="Audio Codec"
          value={audioCodec}
          onChange={(value) => commitSetting(dispatch, 'set-audio-codec', { audioCodec: value as AudioCodec })}
          ariaLabel="Audio codec"
          title="Select audio encoder, stream copy, or no audio"
        >
          <option value="aac">AAC</option>
          <option value="copy">Copy</option>
          <option value="alac">ALAC</option>
          <option value="libopus">Opus</option>
          <option value="libmp3lame">MP3</option>
          <option value="none">None</option>
        </SelectField>
      </div>

      <ScalePresetSelect
        scalePreset={scalePreset}
        disabledReason={isStreamCopy ? 'Scaling cannot be combined with Stream Copy' : undefined}
        dispatch={dispatch}
      />
    </>
  );
});
