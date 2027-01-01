import React, { memo } from 'react';
import type { IPCFFMPEGDownloadProgressMessage } from '../../../src/types';
import { postToBackend } from '../../shared/webview-ipc';
import { DownloadProgress } from './download-progress';
import { startFFmpegDownload, startFFmpegSetupSearch } from './ffmpeg-setup-actions';
import type { SidebarDispatch } from '../state/sidebar-state';

interface FFmpegSetupCardProps {
  ffmpegSetupPrompted: boolean;
  isSearchingFFmpeg: boolean;
  isDownloadingFFmpeg: boolean;
  setupSearchMessage: string | null;
  downloadProgress: IPCFFMPEGDownloadProgressMessage | null;
  downloadSteps: IPCFFMPEGDownloadProgressMessage[];
  dispatch: SidebarDispatch;
}

/** First-run card: find an installed FFmpeg or download a verified one. */
export const FFmpegSetupCard = memo(function FFmpegSetupCard(props: FFmpegSetupCardProps) {
  const {
    ffmpegSetupPrompted,
    isSearchingFFmpeg,
    isDownloadingFFmpeg,
    setupSearchMessage,
    downloadProgress,
    downloadSteps,
    dispatch,
  } = props;

  const handleSearchFFmpegSetup = () => startFFmpegSetupSearch(dispatch, ffmpegSetupPrompted);

  const handleDownloadFFmpeg = () => startFFmpegDownload(dispatch, { fromSetupCard: true, ffmpegSetupPrompted });

  const handleDismissFFmpegSetup = () => {
    dispatch({
      type: 'update',
      changes: { keepSetupCardOpen: false, ffmpegSetupPrompted: true, setupSearchMessage: null },
    });
    postToBackend('dismiss-ffmpeg-setup', {});
  };

  return (
    <div className="ffmpeg-setup-card" role="region" aria-label="FFmpeg First-Time Setup">
      <div className="setup-header">
        <strong>FFmpeg Setup</strong>
        <button
          type="button"
          onClick={handleDismissFFmpegSetup}
          disabled={isDownloadingFFmpeg}
          className="setup-dismiss-btn"
          aria-label="Dismiss FFmpeg setup"
          title="Dismiss"
        >
          ✕
        </button>
      </div>
      <p className="setup-desc">
        Search your Mac (Homebrew, <code>/usr/local</code>, <code>~/.local/bin</code>, <code>~/bin</code>) for an installed <code>ffmpeg</code>, or download and PGP-verify the latest release from Evermeet into <code>@data/bin</code>.
      </p>
      <div className="setup-actions">
        <button
          type="button"
          onClick={handleSearchFFmpegSetup}
          disabled={isDownloadingFFmpeg || isSearchingFFmpeg}
          className="action-btn"
          aria-label="Search Mac for FFmpeg"
          title="Search Homebrew, /usr/local, ~/.local/bin, ~/bin, and @data/bin"
        >
          {isSearchingFFmpeg ? 'Searching...' : 'Search Mac'}
        </button>
        <button
          type="button"
          onClick={handleDownloadFFmpeg}
          disabled={isDownloadingFFmpeg || isSearchingFFmpeg}
          className="primary-btn"
          aria-label="Download and PGP-verify FFmpeg"
          title="Download and PGP-verify the latest FFmpeg release from Evermeet"
        >
          {isDownloadingFFmpeg ? 'Downloading...' : 'Download FFmpeg'}
        </button>
      </div>
      {setupSearchMessage && (
        <div className="setup-status">{setupSearchMessage}</div>
      )}
      <DownloadProgress downloadProgress={downloadProgress} downloadSteps={downloadSteps} onUpdate={handleDownloadFFmpeg} />
    </div>
  );
});
