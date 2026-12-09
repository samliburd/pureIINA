import React, { memo, type ChangeEvent } from 'react';
import type { OutputFormat, ScalePreset, SubtitleBurnTrackSummary, VideoCodec } from '../../../src/types';
import { commitSetting } from '../state/commit-setting';
import type { SidebarDispatch } from '../state/sidebar-state';

interface SubtitleBurnSettingsProps {
  outputFormat: OutputFormat;
  codec: VideoCodec;
  scalePreset: ScalePreset;
  useCrop: boolean;
  burnSubtitles: boolean;
  subtitleTrack: SubtitleBurnTrackSummary | null;
  dispatch: SidebarDispatch;
}

/** The "Burn subtitles" option with its track status, and the warnings that apply to Stream Copy. */
export const SubtitleBurnSettings = memo(function SubtitleBurnSettings(props: SubtitleBurnSettingsProps) {
  const { outputFormat, codec, scalePreset, useCrop, burnSubtitles, subtitleTrack, dispatch } = props;
  const isStreamCopyExport = codec === 'copy' && outputFormat !== 'gif' && outputFormat !== 'webm';

  const handleChange = (e: ChangeEvent<HTMLInputElement>) => {
    commitSetting(dispatch, 'set-burn-subtitles', { burnSubtitles: e.target.checked });
  };

  return (
    <>
      <div className="input-group">
        <div className="checkbox-row">
          <input
            type="checkbox"
            id="burn-subtitles"
            checked={burnSubtitles}
            onChange={handleChange}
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

      {burnSubtitles && isStreamCopyExport ? (
        <div className="warning-banner" role="alert">
          Burning subtitles needs re-encoding. Switch Video Codec away from Stream Copy.
        </div>
      ) : null}

      {isStreamCopyExport && (useCrop || scalePreset !== 'original') && (
        <div className="warning-banner" role="alert">
          Stream Copy ignores crop and scale filters. Switch Video Codec to re-encode if you want crop or scaling applied.
        </div>
      )}
    </>
  );
});
