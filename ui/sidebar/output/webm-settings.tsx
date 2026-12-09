import React, { memo, type ChangeEvent, type FocusEvent } from 'react';
import type { AudioCodec, OutputFormat, ScalePreset } from '../../../src/types';
import { SelectField } from '../lib/select-field';
import { commitSetting } from '../state/commit-setting';
import type { SidebarDispatch } from '../state/sidebar-state';
import { FormatSelect, ScalePresetSelect } from './output-fields';

interface WebmSettingsProps {
  outputFormat: OutputFormat;
  filename: string;
  audioCodec: AudioCodec;
  scalePreset: ScalePreset;
  webmTargetSizeKb: number;
  dispatch: SidebarDispatch;
}

/** Format, target size, audio and resolution for 2-pass VP9 WebM output. */
export const WebmSettings = memo(function WebmSettings(props: WebmSettingsProps) {
  const { outputFormat, filename, audioCodec, scalePreset, webmTargetSizeKb, dispatch } = props;

  const handleTargetSizeChange = (e: ChangeEvent<HTMLInputElement>) => {
    const val = Number(e.target.value);
    if (Number.isFinite(val)) {
      dispatch({ type: 'update', changes: { webmTargetSizeKb: val } });
    }
  };

  const handleTargetSizeBlur = (e: FocusEvent<HTMLInputElement>) => {
    const val = Math.max(100, Math.round(Number(e.target.value) || 4000));
    commitSetting(dispatch, 'set-webm-target-size', { webmTargetSizeKb: val });
  };

  return (
    <>
      <div className="select-grid">
        <FormatSelect outputFormat={outputFormat} filename={filename} dispatch={dispatch} />
        <div className="input-group">
          <label htmlFor="webm-target-size-input">Target (KB)</label>
          <input
            id="webm-target-size-input"
            type="number"
            min={100}
            step={500}
            value={webmTargetSizeKb}
            onChange={handleTargetSizeChange}
            onBlur={handleTargetSizeBlur}
            className="text-input"
            aria-label="WebM target file size in kilobytes"
            title="Target WebM file size in KB (2-pass VP9 + Opus)"
          />
        </div>
      </div>

      <div className="select-grid">
        <SelectField
          id="webm-video-codec-select"
          label="Video Codec"
          value="vp9"
          onChange={() => {}}
          disabled
          ariaLabel="WebM video codec"
          title="WebM uses 2-pass VP9 (libvpx-vp9)"
        >
          <option value="vp9">VP9 (2-pass)</option>
        </SelectField>
        <SelectField
          id="webm-audio-codec-select"
          label="Audio Codec"
          value={audioCodec === 'none' ? 'none' : 'libopus'}
          onChange={(value) => commitSetting(dispatch, 'set-audio-codec', { audioCodec: value as AudioCodec })}
          ariaLabel="WebM audio codec"
          title="WebM uses Opus (64 kbps) or no audio"
        >
          <option value="libopus">Opus (64k)</option>
          <option value="none">None</option>
        </SelectField>
      </div>

      <ScalePresetSelect scalePreset={scalePreset} dispatch={dispatch} />
    </>
  );
});
