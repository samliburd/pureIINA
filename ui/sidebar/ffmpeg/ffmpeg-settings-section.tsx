import React, { memo, type ChangeEvent, type FocusEvent, type KeyboardEvent } from 'react';
import type { IPCFFMPEGDownloadProgressMessage, IPCFFMPEGTestResultMessage } from '../../../src/types';
import { postToBackend } from '../../shared/webview-ipc';
import { DownloadProgress } from './download-progress';
import { startFFmpegDownload, startFFmpegUpdateCheck } from './ffmpeg-setup-actions';
import type { FFmpegPathStatus, SidebarDispatch } from '../state/sidebar-state';

interface FFmpegSettingsSectionProps {
  isFFMPEGSectionCollapsed: boolean;
  ffmpegPath: string;
  ffmpegPathStatus: FFmpegPathStatus | null;
  ffmpegSetupPrompted: boolean;
  isSearchingFFmpeg: boolean;
  isDownloadingFFmpeg: boolean;
  isCheckingFFmpegUpdate: boolean;
  /** False while the setup card is open, which shows the download log itself. */
  showDownloadProgress: boolean;
  downloadProgress: IPCFFMPEGDownloadProgressMessage | null;
  downloadSteps: IPCFFMPEGDownloadProgressMessage[];
  foundFFMPEGPaths: string[] | null;
  isTestingFFmpeg: boolean;
  ffmpegTestResult: IPCFFMPEGTestResultMessage | null;
  /** The input is an http(s) URL, so the TLS verification checkbox applies. */
  isNetworkInput: boolean;
  tlsVerify: boolean;
  dispatch: SidebarDispatch;
}

/** The collapsible FFmpeg Settings section: binary path, find/download/test, and TLS verification. */
export const FFmpegSettingsSection = memo(function FFmpegSettingsSection(props: FFmpegSettingsSectionProps) {
  const {
    isFFMPEGSectionCollapsed,
    ffmpegPath,
    ffmpegPathStatus,
    ffmpegSetupPrompted,
    isSearchingFFmpeg,
    isDownloadingFFmpeg,
    isCheckingFFmpegUpdate,
    showDownloadProgress,
    downloadProgress,
    downloadSteps,
    foundFFMPEGPaths,
    isTestingFFmpeg,
    ffmpegTestResult,
    isNetworkInput,
    tlsVerify,
    dispatch,
  } = props;

  const isBusy = isDownloadingFFmpeg || isSearchingFFmpeg || isCheckingFFmpegUpdate;

  const handleToggleSection = () => {
    dispatch({ type: 'update', changes: { isFFMPEGSectionCollapsed: !isFFMPEGSectionCollapsed } });
  };

  const handleFFMPEGPathChange = (e: ChangeEvent<HTMLInputElement>) => {
    dispatch({
      type: 'update',
      changes: { ffmpegPath: e.target.value, ffmpegPathStatus: null, foundFFMPEGPaths: null, downloadProgress: null },
    });
  };

  const handleFFMPEGPathBlur = (e: FocusEvent<HTMLInputElement>) => {
    postToBackend('set-ffmpeg-path', { path: e.target.value });
  };

  const handleFFMPEGPathKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.currentTarget.blur();
    }
  };

  const handleFindFFmpeg = () => {
    dispatch({ type: 'update', changes: { isSearchingFFmpeg: true } });
    postToBackend('test-find-ffmpeg', {});
  };

  const handleDownloadFFmpeg = () => startFFmpegDownload(dispatch, { fromSetupCard: false, ffmpegSetupPrompted });

  const handleSelectFoundFFmpegPath = (selectedPath: string) => {
    dispatch({
      type: 'update',
      changes: {
        ffmpegPath: selectedPath,
        ffmpegTestResult: null,
        // An update check's answer was about the previous FFmpeg.
        ...(downloadProgress?.isUpdateCheck ? { downloadProgress: null, downloadSteps: [] } : {}),
      },
    });
    postToBackend('set-ffmpeg-path', { path: selectedPath });
  };

  const handleTestFFmpeg = () => {
    dispatch({ type: 'update', changes: { isTestingFFmpeg: true, ffmpegTestResult: null } });
    postToBackend('test-ffmpeg', { path: ffmpegPath });
  };

  const handleTLSVerifyChange = (e: ChangeEvent<HTMLInputElement>) => {
    const checked = e.target.checked;
    dispatch({ type: 'update', changes: { tlsVerify: checked } });
    postToBackend('set-tls-verify', { tlsVerify: checked });
  };

  return (
    <>
      <button
        type="button"
        className="section-toggle"
        aria-expanded={!isFFMPEGSectionCollapsed}
        aria-label="Toggle FFmpeg settings"
        title={isFFMPEGSectionCollapsed ? 'Show FFmpeg settings' : 'Hide FFmpeg settings'}
        onClick={handleToggleSection}
      >
        <span>FFmpeg Settings</span>
        <svg
          className={`section-chevron ${isFFMPEGSectionCollapsed ? '' : 'expanded'}`}
          width="12"
          height="12"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <polyline points="6 9 12 15 18 9" />
        </svg>
      </button>

      {!isFFMPEGSectionCollapsed && (
        <div className="input-group ffmpeg-group">
          <label htmlFor="ffmpeg-path-input">FFmpeg Path</label>
          <input
            id="ffmpeg-path-input"
            type="text"
            value={ffmpegPath}
            onChange={handleFFMPEGPathChange}
            onBlur={handleFFMPEGPathBlur}
            onKeyDown={handleFFMPEGPathKeyDown}
            className={`text-input ${ffmpegPath ? 'found' : ''}`}
            placeholder="/opt/homebrew/bin/ffmpeg"
            aria-label="FFmpeg binary path"
            title="Path to FFmpeg executable"
          />
          {ffmpegPathStatus && (
            <div className={`field-status ${ffmpegPathStatus.valid ? 'valid' : 'invalid'}`} role="status">
              {ffmpegPathStatus.message}
            </div>
          )}
          <div className="button-row ffmpeg-actions">
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                handleFindFFmpeg();
              }}
              disabled={isBusy}
              className="action-btn"
              aria-label="Find FFmpeg binaries on this Mac"
              title="Search common paths for FFmpeg"
            >
              {isSearchingFFmpeg ? 'Searching...' : 'Find ffmpeg'}
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                handleDownloadFFmpeg();
              }}
              disabled={isBusy}
              className="action-btn"
              aria-label="Download FFmpeg from Evermeet"
              title="Download and PGP-verify FFmpeg into @data/bin"
            >
              {isDownloadingFFmpeg ? 'Downloading...' : 'Download ffmpeg'}
            </button>
          </div>
          <div className="button-row ffmpeg-actions">
            <button
              type="button"
              onClick={() => startFFmpegUpdateCheck(dispatch)}
              disabled={isBusy || !ffmpegPath.trim()}
              className="action-btn"
              title="See whether Evermeet has a newer FFmpeg release than yours"
            >
              {isCheckingFFmpegUpdate ? 'Checking...' : 'Check for updates'}
            </button>
          </div>
          {showDownloadProgress && <DownloadProgress downloadProgress={downloadProgress} downloadSteps={downloadSteps} onUpdate={handleDownloadFFmpeg} />}
          {foundFFMPEGPaths && (
            <div className="found-paths-box">
              {foundFFMPEGPaths.length > 0 ? (
                <>
                  <div className="found-paths-list" role="radiogroup" aria-label="Detected FFmpeg binaries">
                    {foundFFMPEGPaths.map((p) => {
                      const isSelected = ffmpegPath === p;
                      return (
                        <button
                          key={p}
                          type="button"
                          role="radio"
                          aria-checked={isSelected}
                          onClick={() => handleSelectFoundFFmpegPath(p)}
                          className={`found-path-option ${isSelected ? 'active' : ''}`}
                          aria-label={`Use FFmpeg binary ${p}`}
                          title="Select this FFmpeg binary"
                        >
                          <span className="found-path-indicator" aria-hidden="true">
                            {isSelected ? '●' : '○'}
                          </span>
                          <span className="found-path-text">{p}</span>
                        </button>
                      );
                    })}
                  </div>
                  <button
                    type="button"
                    onClick={handleTestFFmpeg}
                    disabled={!ffmpegPath.trim() || isTestingFFmpeg}
                    className="action-btn test-ffmpeg-btn"
                    aria-label="Test selected FFmpeg binary"
                    title="Run ffmpeg -version on the selected binary"
                  >
                    {isTestingFFmpeg ? 'Testing...' : 'Test ffmpeg'}
                  </button>
                  {ffmpegTestResult && (
                    <div
                      className={`field-status ${ffmpegTestResult.success ? 'valid' : 'invalid'}`}
                      role="status"
                    >
                      {ffmpegTestResult.success ? `✓ ${ffmpegTestResult.message}` : `✕ ${ffmpegTestResult.message}`}
                    </div>
                  )}
                </>
              ) : (
                <div className="setup-status">No ffmpeg binaries found in search paths.</div>
              )}
            </div>
          )}
          {isNetworkInput && (
            <div className="checkbox-row">
              <input
                type="checkbox"
                id="tls-verify"
                checked={tlsVerify}
                onChange={handleTLSVerifyChange}
                aria-label="Verify TLS certificates for network streams"
                title="Verify TLS certificates for HTTPS streams"
              />
              <label htmlFor="tls-verify">TLS verify</label>
            </div>
          )}
        </div>
      )}
    </>
  );
});
