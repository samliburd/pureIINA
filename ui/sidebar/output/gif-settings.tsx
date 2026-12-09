import React, { memo } from 'react';
import type { OutputFormat } from '../../../src/types';
import { SelectField } from '../lib/select-field';
import { commitSetting } from '../state/commit-setting';
import type { SidebarDispatch } from '../state/sidebar-state';
import { FormatSelect } from './output-fields';

interface GifSettingsProps {
  outputFormat: OutputFormat;
  filename: string;
  gifFps: number;
  gifSpeed: number;
  gifMaxDimension: number;
  dispatch: SidebarDispatch;
}

/** Format, framerate, speed and maximum size for GIF output. */
export const GifSettings = memo(function GifSettings(props: GifSettingsProps) {
  const { outputFormat, filename, gifFps, gifSpeed, gifMaxDimension, dispatch } = props;

  return (
    <>
      <div className="select-grid">
        <FormatSelect outputFormat={outputFormat} filename={filename} dispatch={dispatch} />
        <SelectField
          id="gif-fps-select"
          label="Framerate"
          value={gifFps}
          onChange={(value) => commitSetting(dispatch, 'set-gif-settings', { gifFps: Number(value) })}
          ariaLabel="GIF framerate"
          title="Target output framerate (FPS)"
        >
          <option value={10}>10 fps</option>
          <option value={12}>12 fps</option>
          <option value={15}>15 fps</option>
          <option value={20}>20 fps</option>
          <option value={24}>24 fps</option>
          <option value={30}>30 fps</option>
        </SelectField>
      </div>

      <div className="select-grid">
        <SelectField
          id="gif-speed-select"
          label="Speed"
          value={gifSpeed}
          onChange={(value) => commitSetting(dispatch, 'set-gif-settings', { gifSpeed: Number(value) })}
          ariaLabel="GIF playback speed"
          title="Playback speed multiplier (e.g. 0.5x = half, 2x = double)"
        >
          <option value={0.5}>0.5×</option>
          <option value={0.75}>0.75×</option>
          <option value={1}>1×</option>
          <option value={1.5}>1.5×</option>
          <option value={2}>2×</option>
          <option value={3}>3×</option>
        </SelectField>
        <SelectField
          id="gif-max-dim-select"
          label="Max Size"
          value={gifMaxDimension}
          onChange={(value) => commitSetting(dispatch, 'set-gif-settings', { gifMaxDimension: Number(value) })}
          ariaLabel="GIF maximum dimension"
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
        </SelectField>
      </div>
    </>
  );
});
