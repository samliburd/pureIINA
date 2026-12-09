import React, { memo } from 'react';
import type { OutputFormat, ScalePreset } from '../../../src/types';
import { postToBackend } from '../../shared/webview-ipc';
import { SelectField } from '../lib/select-field';
import { commitSetting } from '../state/commit-setting';
import type { SidebarDispatch } from '../state/sidebar-state';
import { hasOutputFormatExtension, replaceOutputFormatExtension } from './output-filename-extension';

interface FormatSelectProps {
  outputFormat: OutputFormat;
  filename: string;
  dispatch: SidebarDispatch;
}

/** The container format. Changing it also swaps the extension of a filename that has one. */
export const FormatSelect = memo(function FormatSelect({ outputFormat, filename, dispatch }: FormatSelectProps) {
  const handleChange = (value: string) => {
    const newFormat = value as OutputFormat;
    if (filename && hasOutputFormatExtension(filename)) {
      const updated = replaceOutputFormatExtension(filename, newFormat);
      dispatch({ type: 'update', changes: { outputFormat: newFormat, filename: updated } });
      postToBackend('set-filename', { filename: updated });
    } else {
      dispatch({ type: 'update', changes: { outputFormat: newFormat } });
    }
    postToBackend('set-output-format', { outputFormat: newFormat });
  };

  return (
    <SelectField
      id="output-format-select"
      label="Format"
      value={outputFormat}
      onChange={handleChange}
      ariaLabel="Output format"
      title="Select output container format"
    >
      <option value="mp4">MP4</option>
      <option value="mkv">MKV</option>
      <option value="mov">MOV</option>
      <option value="webm">WebM</option>
      <option value="gif">GIF</option>
    </SelectField>
  );
});

interface ScalePresetSelectProps {
  scalePreset: ScalePreset;
  /** Why scaling is unavailable (Stream Copy); the select is disabled and shows this as its tooltip. */
  disabledReason?: string;
  dispatch: SidebarDispatch;
}

/** The output resolution preset. */
export const ScalePresetSelect = memo(function ScalePresetSelect({
  scalePreset,
  disabledReason,
  dispatch,
}: ScalePresetSelectProps) {
  return (
    <SelectField
      id="scale-preset-select"
      label="Resolution / Scale"
      value={scalePreset}
      onChange={(value) => commitSetting(dispatch, 'set-scale-preset', { scalePreset: value as ScalePreset })}
      disabled={disabledReason !== undefined}
      ariaLabel="Output resolution scale"
      title={disabledReason ?? 'Scale output video resolution'}
    >
      <option value="original">Original</option>
      <option value="1080p">1080p</option>
      <option value="720p">720p</option>
      <option value="480p">480p</option>
      <option value="50%">50%</option>
    </SelectField>
  );
});
