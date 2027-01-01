import React, { memo, type ChangeEvent } from 'react';
import type { OutputFormat, ScalePreset, SubtitleBurnTrackSummary, VideoCodec } from '../../../src/types';
import { startFFmpegDownload } from '../ffmpeg/ffmpeg-setup-actions';
import { commitSetting } from '../state/commit-setting';
import type { SidebarDispatch } from '../state/sidebar-state';

interface SubtitleBurnSettingsProps {
  outputFormat: OutputFormat;
  codec: VideoCodec;
  scalePreset: ScalePreset;
  useCrop: boolean;
  burnSubtitles: boolean;
  subtitleTrack: SubtitleBurnTrackSummary | null;
  ffmpegCanBurnSubtitles: boolean | null;
  isDownloadingFFmpeg: boolean;
  ffmpegSetupPrompted: boolean;
  dispatch: SidebarDispatch;
}

/**
 * The "Burn subtitles" option with its track status, the offer to download an FFmpeg that
 * can do it when the chosen one can't, and the warnings that apply to Stream Copy.
 */
export const SubtitleBurnSettings = memo(function SubtitleBurnSettings(props: SubtitleBurnSettingsProps) {
  const { outputFormat, codec, scalePreset, useCrop, burnSubtitles, subtitleTrack, dispatch } = props;
  const isStreamCopyExport = codec === 'copy' && outputFormat !== 'gif' && outputFormat !== 'webm';

  const handleChange = (e: ChangeEvent<HTMLInputElement>) => {
    commitSetting(dispatch, 'set-burn-subtitles', { burnSubtitles: e.target.checked });
  };

  const handleDownloadFFmpeg = () => {
    // FFmpeg Settings shows the download's progress.
    dispatch({ type: 'update', changes: { isFFMPEGSectionCollapsed: false } });
    startFFmpegDownload(dispatch, { fromSetupCard: false, ffmpegSetupPrompted: props.ffmpegSetupPrompted });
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

      {burnSubtitles && props.ffmpegCanBurnSubtitles === false ? (
        <div className="warning-banner" role="alert">
          <p>
            Your FFmpeg can&apos;t burn in subtitles: it was built without the subtitles filter. The Evermeet version
            can. Downloading it replaces the path in FFmpeg Settings.
          </p>
          <button type="button" className="action-btn" onClick={handleDownloadFFmpeg} disabled={props.isDownloadingFFmpeg}>
            {props.isDownloadingFFmpeg ? 'Downloading...' : 'Download FFmpeg'}
          </button>
        </div>
      ) : null}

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
