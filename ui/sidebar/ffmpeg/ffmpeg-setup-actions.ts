import type { IPCFFMPEGDownloadProgressMessage } from '../../../src/types';
import { postToBackend } from '../../shared/webview-ipc';
import type { SidebarDispatch } from '../state/sidebar-state';

/** Shown in the download log until the backend reports its first step. */
const FIRST_DOWNLOAD_STEP: IPCFFMPEGDownloadProgressMessage = {
  status: 'Starting Evermeet release lookup...',
  step: 0,
  totalSteps: 6,
};

/**
 * Starts the setup card's search for an installed FFmpeg. Keeps the card open while it runs
 * when the user opened it from the first-run prompt.
 */
export function startFFmpegSetupSearch(dispatch: SidebarDispatch, ffmpegSetupPrompted: boolean): void {
  dispatch({
    type: 'update',
    changes: {
      ...(ffmpegSetupPrompted ? {} : { keepSetupCardOpen: true }),
      setupSearchMessage: 'Searching Homebrew, /usr/local, ~/.local/bin, ~/bin, and @data/bin...',
      isSearchingFFmpeg: true,
      downloadProgress: null,
      downloadSteps: [],
    },
  });
  postToBackend('search-ffmpeg-setup', {});
}

/**
 * Starts the verified Evermeet download, from the setup card or from FFmpeg Settings. The setup
 * card stays open while it runs if it started there or the first-run prompt is still showing.
 */
export function startFFmpegDownload(
  dispatch: SidebarDispatch,
  options: { fromSetupCard: boolean; ffmpegSetupPrompted: boolean },
): void {
  dispatch({
    type: 'update',
    changes: {
      ...(options.fromSetupCard || !options.ffmpegSetupPrompted ? { keepSetupCardOpen: true } : {}),
      setupSearchMessage: null,
      downloadProgress: FIRST_DOWNLOAD_STEP,
      downloadSteps: [FIRST_DOWNLOAD_STEP],
    },
  });
  postToBackend('download-ffmpeg', {});
}

/** Checks the Evermeet FFmpeg for updates, showing its steps where a download shows them. */
export function startFFmpegUpdateCheck(dispatch: SidebarDispatch): void {
  const firstStep: IPCFFMPEGDownloadProgressMessage = {
    status: 'Reading the installed FFmpeg version...',
    step: 0,
    totalSteps: 2,
    isUpdateCheck: true,
  };
  dispatch({ type: 'update', changes: { downloadProgress: firstStep, downloadSteps: [firstStep] } });
  postToBackend('check-ffmpeg-update', {});
}
