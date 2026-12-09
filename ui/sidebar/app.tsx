import './sidebar.scss';
import React, { useState, useEffect, ChangeEvent, FocusEvent, KeyboardEvent } from 'react';
import {
  IPCTimeUpdateMessage,
  IPCSyncStateMessage,
  IPCSetFilenameMessage,
  IPCCommandResultMessage,
  IPCFFMPEGProgressMessage,
  IPCSetCropStringMessage,
  IPCCropUpdateMessage,
  IPCSetCodecMessage,
  IPCSetAudioCodecMessage,
  VideoCodec,
  AudioCodec,
  IPCSetTLSVerifyMessage,
  IPCUpdateMessage,
  IPCSeekMessage,
  IPCFrameStepMessage,
  IPCFFMPEGDownloadProgressMessage,
  IPCFFMPEGPathsFoundMessage,
} from '../../src/types';

const App = () => {
  const [startTime, setStartTime] = useState('00:00:00.000');
  const [endTime, setEndTime] = useState('-');
  const [filename, setFilename] = useState('');
  const [codec, setCodec] = useState<VideoCodec>('x264');
  const [audioCodec, setAudioCodec] = useState<AudioCodec>('aac');
  const [command, setCommand] = useState<string | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [resultMessage, setResultMessage] = useState<{
    text: string;
    error: boolean;
  } | null>(null);
  const [useCrop, setUseCrop] = useState(false);
  const [showHud, setShowHud] = useState(false);
  const [previewCrop, setPreviewCrop] = useState(false);
  const [previewLoop, setPreviewLoop] = useState(false);
  const [selectedAspect, setSelectedAspect] = useState('');
  const [isPaused, setIsPaused] = useState(true);
  const [cropString, setCropString] = useState('');
  const [ffmpegPath, setFFMPEGPath] = useState('');
  const [ffmpegPathStatus, setFFMPEGPathStatus] = useState<{ valid: boolean; message: string } | null>(null);
  const [tlsVerify, setTlsVerify] = useState(true);
  const [inputFileUrl, setInputFileUrl] = useState('');
  const [outputDir, setOutputDir] = useState('');
  const [commandCopied, setCommandCopied] = useState(false);
  const [isFFMPEGSectionCollapsed, setIsFFMPEGSectionCollapsed] = useState(true);
  const [ffmpegSetupPrompted, setFFMPEGSetupPrompted] = useState(true);
  const [isSearchingFFmpeg, setIsSearchingFFmpeg] = useState(false);
  const [setupSearchMessage, setSetupSearchMessage] = useState<string | null>(null);

  useEffect(() => {
    setIsFFMPEGSectionCollapsed(!!ffmpegPath);
  }, [ffmpegPath]);
  const [foundFFMPEGPaths, setFoundFFMPEGPaths] = useState<string[] | null>(null);
  const [downloadProgress, setDownloadProgress] = useState<IPCFFMPEGDownloadProgressMessage | null>(null);
  const [videoDimensions, setVideoDimensions] = useState<{
    width: number;
    height: number;
  } | null>(null);
  const [videoFrame, setVideoFrame] = useState<{
    width: number;
    height: number;
    x: number;
    y: number;
  } | null>(null);
  const [videoScale, setVideoScale] = useState<number>(1);
  const [videoOffset, setVideoOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

  useEffect(() => {
    if (window.iina) {
      window.iina.onMessage('time-update', (data: IPCTimeUpdateMessage) => {
        if (data.type === 'start') setStartTime(data.time);
        if (data.type === 'end') setEndTime(data.time);
      });
      window.iina.onMessage('sync-state', (data: IPCSyncStateMessage) => {
        setStartTime(data.startTime);
        setEndTime(data.endTime);
        setFilename(data.filename);
        setUseCrop(data.useCrop);
        setCropString(data.cropString);
        setShowHud(data.showHud);
        if (data.previewCrop !== undefined) {
          setPreviewCrop(data.previewCrop);
        }
        if (data.previewLoop !== undefined) {
          setPreviewLoop(data.previewLoop);
        }
        if (data.ffmpegPath) {
          setFFMPEGPath(data.ffmpegPath);
        }
        setIsPaused(data.isPaused);
        if (data.codec) {
          setCodec(data.codec);
        }
        if (data.audioCodec) {
          setAudioCodec(data.audioCodec);
        }
        if (data.tlsVerify !== undefined) {
          setTlsVerify(data.tlsVerify);
        }
        if (data.inputFileUrl !== undefined) {
          setInputFileUrl(data.inputFileUrl);
        }
        if (data.outputDir !== undefined) {
          setOutputDir(data.outputDir);
        }
        if (data.ffmpegSetupPrompted !== undefined) {
          setFFMPEGSetupPrompted(data.ffmpegSetupPrompted);
        }
      });
      window.iina.onMessage('ffmpeg-path-update', (data: { path: string | null; valid?: boolean }) => {
        setFFMPEGPath(data.path || '');
        if (data.valid === true) {
          setFFMPEGPathStatus({ valid: true, message: 'FFmpeg binary verified & saved' });
        } else if (data.valid === false) {
          setFFMPEGPathStatus({ valid: false, message: 'FFmpeg binary not found at that path' });
        }
      });
      window.iina.onMessage('crop-update', (data: IPCCropUpdateMessage) => {
        if (data.cropBox) {
          const cropStr = `${data.cropBox.width}:${data.cropBox.height}:${data.cropBox.x}:${data.cropBox.y}`;
          setCropString(cropStr);
        } else {
          setCropString('');
          setSelectedAspect('');
        }
      });
      window.iina.onMessage(
        'command-result',
        (data: IPCCommandResultMessage) => {
          setCommand(data.command);
        }
      );
      window.iina.onMessage(
        'ffmpeg-progress',
        (data: IPCFFMPEGProgressMessage) => {
          setProgress(data.progress);
          if (data.progress === 0) {
            setResultMessage(null);
          }
        }
      );
      window.iina.onMessage(
        'ffmpeg-result',
        (data: { message: string; error: boolean }) => {
          setResultMessage({ text: data.message, error: data.error });
        }
      );
      window.iina.onMessage(
        'video-update',
        (data: IPCUpdateMessage) => {
          if (data.videoWidth > 0 && data.videoHeight > 0) {
            setVideoDimensions({
              width: data.videoWidth,
              height: data.videoHeight,
            });
          }
          if (data.videoFrame) {
            setVideoFrame(data.videoFrame);
          }
          if (data.scale) {
            setVideoScale(data.scale);
          }
          if (data.offsetX !== undefined && data.offsetY !== undefined) {
            setVideoOffset({ x: data.offsetX, y: data.offsetY });
          }
          if (data.useCrop !== undefined) {
            setUseCrop(data.useCrop);
          }
          if (data.showHud !== undefined) {
            setShowHud(data.showHud);
          }
          if (data.isPaused !== undefined) {
            setIsPaused(data.isPaused);
          }
          if (data.inputFileUrl !== undefined) {
            setInputFileUrl(data.inputFileUrl);
          }
          if (data.previewCrop !== undefined) {
            setPreviewCrop(data.previewCrop);
          }
          if (data.previewLoop !== undefined) {
            setPreviewLoop(data.previewLoop);
          }
        }
      );

      window.iina.onMessage('ffmpeg-paths-found', (data: IPCFFMPEGPathsFoundMessage) => {
        setIsSearchingFFmpeg(false);
        setFoundFFMPEGPaths(data.paths);
        if (data.fromSetup) {
          if (data.autoSelected) {
            setSetupSearchMessage(`Found & selected FFmpeg: ${data.autoSelected}`);
          } else {
            setSetupSearchMessage('No existing FFmpeg found in Homebrew, /usr/local, ~/.local/bin, or ~/bin. You can download a verified release from Evermeet.');
          }
        }
      });

      window.iina.onMessage('ffmpeg-download-progress', (data: IPCFFMPEGDownloadProgressMessage) => {
        setDownloadProgress(data);
      });

      window.iina.postMessage('request-sync', {});

      const syncOnFocus = () => {
        if (!document.hidden && window.iina) {
          window.iina.postMessage('request-sync', {});
        }
      };
      window.addEventListener('focus', syncOnFocus);
      document.addEventListener('visibilitychange', syncOnFocus);
      return () => {
        window.removeEventListener('focus', syncOnFocus);
        document.removeEventListener('visibilitychange', syncOnFocus);
      };
    }
  }, []);

  const handleSetStart = () => {
    if (window.iina) {
      window.iina.postMessage('set-start-time', {});
    }
  };

  const handleSetEnd = () => {
    if (window.iina) {
      window.iina.postMessage('set-end-time', {});
    }
  };

  const handleTogglePause = () => {
    if (window.iina) {
      window.iina.postMessage('toggle-pause', {});
    }
  };

  const handleSeek = (seconds: number) => {
    if (window.iina) {
      const payload: IPCSeekMessage = { seconds };
      window.iina.postMessage('seek', payload);
    }
  };

  const handleFrameStep = (direction: 'forward' | 'backward') => {
    if (window.iina) {
      const payload: IPCFrameStepMessage = { direction };
      window.iina.postMessage('frame-step', payload);
    }
  };

  const handleTogglePreviewLoop = () => {
    if (window.iina) {
      window.iina.postMessage('toggle-preview-loop', {});
    }
  };

  const handleToggleCrop = () => {
    if (window.iina) {
      window.iina.postMessage('toggle-crop', {});
      const nextUseCrop = !useCrop;
      setUseCrop(nextUseCrop);
      if (!nextUseCrop) {
        setPreviewCrop(false);
      }
    }
  };

  const handleTogglePreviewCrop = () => {
    if (window.iina) {
      window.iina.postMessage('toggle-preview-crop', {});
      setPreviewCrop(!previewCrop);
    }
  };

  const postCropBox = (w: number, h: number, x: number, y: number) => {
    if (!videoDimensions) return;
    const toEvenFloor = (val: number) => Math.max(2, Math.floor(val / 2) * 2);
    const evenX = Math.max(0, Math.min(Math.round(x / 2) * 2, videoDimensions.width - 2));
    const evenY = Math.max(0, Math.min(Math.round(y / 2) * 2, videoDimensions.height - 2));
    const evenW = Math.min(toEvenFloor(w), Math.floor((videoDimensions.width - evenX) / 2) * 2);
    const evenH = Math.min(toEvenFloor(h), Math.floor((videoDimensions.height - evenY) / 2) * 2);
    const newCropString = `${evenW}:${evenH}:${evenX}:${evenY}`;
    setCropString(newCropString);
    if (window.iina) {
      const payload: IPCSetCropStringMessage = { cropString: newCropString };
      window.iina.postMessage('set-crop-string', payload);
    }
  };

  const applyAspectRatio = (targetRatio: number, keepTopLeft: boolean) => {
    if (!videoDimensions || targetRatio <= 0) return;

    if (keepTopLeft && isCropValid) {
      const maxW = videoDimensions.width - cropX;
      const maxH = videoDimensions.height - cropY;
      let newW = targetRatio === 1 ? Math.max(cropW, cropH) : Math.max(cropW, cropH * targetRatio);
      let newH = newW / targetRatio;

      if (newW > maxW) {
        newW = maxW;
        newH = newW / targetRatio;
      }
      if (newH > maxH) {
        newH = maxH;
        newW = newH * targetRatio;
      }
      postCropBox(newW, newH, cropX, cropY);
      return;
    }

    const videoRatio = videoDimensions.width / videoDimensions.height;
    let newW = videoDimensions.width;
    let newH = videoDimensions.height;
    if (videoRatio > targetRatio) {
      newW = videoDimensions.height * targetRatio;
    } else {
      newH = videoDimensions.width / targetRatio;
    }
    const newX = (videoDimensions.width - newW) / 2;
    const newY = (videoDimensions.height - newH) / 2;
    postCropBox(newW, newH, newX, newY);
  };

  const handleSquareCrop = () => {
    setSelectedAspect('1:1');
    applyAspectRatio(1, true);
  };

  const handleOriginalAspectCrop = () => {
    if (!videoDimensions) return;
    setSelectedAspect('');
    applyAspectRatio(videoDimensions.width / videoDimensions.height, true);
  };

  const handleResetCrop = () => {
    setCropString('');
    setSelectedAspect('');
    setPreviewCrop(false);
    if (window.iina) {
      window.iina.postMessage('reset-crop', {});
    }
  };

  const handleAspectSelect = (e: ChangeEvent<HTMLSelectElement>) => {
    const value = e.target.value;
    setSelectedAspect(value);
    if (!value) return;
    const [numStr, denStr] = value.split(':');
    const num = parseFloat(numStr);
    const den = parseFloat(denStr);
    if (num > 0 && den > 0) {
      applyAspectRatio(num / den, isCropValid);
    }
  };

  const handleCropChange = (e: ChangeEvent<HTMLInputElement>) => {
    setCropString(e.target.value);
  };

  const handleCropBlur = (e: FocusEvent<HTMLInputElement>) => {
    if (window.iina) {
      const payload: IPCSetCropStringMessage = { cropString: e.target.value };
      window.iina.postMessage('set-crop-string', payload);
    }
  };

  const handleFilenameChange = (e: ChangeEvent<HTMLInputElement>) => {
    setFilename(e.target.value);
  };

  const cropParts = cropString.split(':');
  const cropW = parseInt(cropParts[0]) || 0;
  const cropH = parseInt(cropParts[1]) || 0;
  const cropX = parseInt(cropParts[2]) || 0;
  const cropY = parseInt(cropParts[3]) || 0;

  const isCropValid = cropParts.length === 4 && cropW > 0 && cropH > 0;
  const maxCropX = videoDimensions
    ? Math.max(0, videoDimensions.width - cropW)
    : 0;
  const maxCropY = videoDimensions
    ? Math.max(0, videoDimensions.height - cropH)
    : 0;

  const handleSliderXChange = (e: ChangeEvent<HTMLInputElement>) => {
    const newX = e.target.value;
    const newCropString = `${cropW}:${cropH}:${newX}:${cropY}`;
    setCropString(newCropString);
    if (window.iina) {
      const payload: IPCSetCropStringMessage = { cropString: newCropString };
      window.iina.postMessage('set-crop-string', payload);
    }
  };

  const handleSliderYChange = (e: ChangeEvent<HTMLInputElement>) => {
    const newY = e.target.value;
    const newCropString = `${cropW}:${cropH}:${cropX}:${newY}`;
    setCropString(newCropString);
    if (window.iina) {
      const payload: IPCSetCropStringMessage = { cropString: newCropString };
      window.iina.postMessage('set-crop-string', payload);
    }
  };

  const handleFilenameBlur = (e: FocusEvent<HTMLInputElement>) => {
    let fn = e.target.value;
    if (fn && !fn.endsWith('.mp4')) {
      fn += '.mp4';
      setFilename(fn);
    }
    if (window.iina) {
      const payload: IPCSetFilenameMessage = { filename: fn };
      window.iina.postMessage('set-filename', payload);
    }
  };

  const handleCodecChange = (e: ChangeEvent<HTMLSelectElement>) => {
    const newCodec = e.target.value as VideoCodec;
    setCodec(newCodec);
    if (window.iina) {
      const payload: IPCSetCodecMessage = { codec: newCodec };
      window.iina.postMessage('set-codec', payload);
    }
  };

  const handleAudioCodecChange = (e: ChangeEvent<HTMLSelectElement>) => {
    const newAudioCodec = e.target.value as AudioCodec;
    setAudioCodec(newAudioCodec);
    if (window.iina) {
      const payload: IPCSetAudioCodecMessage = { audioCodec: newAudioCodec };
      window.iina.postMessage('set-audio-codec', payload);
    }
  };

  const handleSetOutputDir = () => {
    if (window.iina) {
      window.iina.postMessage('set-output-dir', {});
    }
  };

  const handleFFMPEGPathChange = (e: ChangeEvent<HTMLInputElement>) => {
    setFFMPEGPath(e.target.value);
    setFFMPEGPathStatus(null);
    setFoundFFMPEGPaths(null);
    setDownloadProgress(null);
  };

  const handleFFMPEGPathBlur = (e: FocusEvent<HTMLInputElement>) => {
    if (window.iina) {
      window.iina.postMessage('set-ffmpeg-path', { path: e.target.value });
    }
  };

  const handleFFMPEGPathKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.currentTarget.blur();
    }
  };

  const isNetworkUrl =
    inputFileUrl.toLowerCase().startsWith('http://') ||
    inputFileUrl.toLowerCase().startsWith('https://');

  const handleTLSVerifyChange = (e: ChangeEvent<HTMLInputElement>) => {
    const checked = e.target.checked;
    setTlsVerify(checked);
    if (window.iina) {
      const payload: IPCSetTLSVerifyMessage = { tlsVerify: checked };
      window.iina.postMessage('set-tls-verify', payload);
    }
  };

  const isDownloadingFFmpeg = Boolean(downloadProgress && !downloadProgress.done);

  const handleSearchFFmpegSetup = () => {
    setSetupSearchMessage('Searching Homebrew, /usr/local, ~/.local/bin, ~/bin, and @data/bin...');
    setIsSearchingFFmpeg(true);
    setDownloadProgress(null);
    if (window.iina) {
      window.iina.postMessage('search-ffmpeg-setup', {});
    }
  };

  const handleDownloadFFmpeg = () => {
    setSetupSearchMessage(null);
    setDownloadProgress({
      status: 'Starting Evermeet release lookup...',
      step: 0,
      totalSteps: 6,
    });
    if (window.iina) {
      window.iina.postMessage('download-ffmpeg', {});
    }
  };

  const handleDismissFFmpegSetup = () => {
    setFFMPEGSetupPrompted(true);
    setSetupSearchMessage(null);
    if (window.iina) {
      window.iina.postMessage('dismiss-ffmpeg-setup', {});
    }
  };

  const handleSelectFoundFFmpegPath = (selectedPath: string) => {
    setFFMPEGPath(selectedPath);
    if (window.iina) {
      window.iina.postMessage('set-ffmpeg-path', { path: selectedPath });
    }
  };

  const handleShowCommand = () => {
    if (window.iina) {
      window.iina.postMessage('get-command', {});
    }
  };

  const handleRunFFmpeg = () => {
    if (window.iina) {
      window.iina.postMessage('run-ffmpeg', {});
    }
  };

  const handleCopyCommand = () => {
    if (!command) return;
    const markCopied = () => {
      setCommandCopied(true);
      window.setTimeout(() => setCommandCopied(false), 1800);
    };
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      navigator.clipboard.writeText(command).then(markCopied).catch(() => {
        const ta = document.createElement('textarea');
        ta.value = command;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
        markCopied();
      });
    }
  };

  return (
    <div className="sidebar-container">
      {!ffmpegSetupPrompted && (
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
          {downloadProgress && (
            <div className={`setup-progress ${downloadProgress.error ? 'error' : downloadProgress.done ? 'success' : ''}`}>
              {typeof downloadProgress.step === 'number' && typeof downloadProgress.totalSteps === 'number' && downloadProgress.totalSteps > 0 && (
                <div className="progress-bar-bg">
                  <div
                    className="progress-bar-fill"
                    style={{ width: `${Math.min(100, Math.round((downloadProgress.step / downloadProgress.totalSteps) * 100))}%` }}
                  />
                </div>
              )}
              <div className="setup-status-text">{downloadProgress.status}</div>
            </div>
          )}
        </div>
      )}

      <div className="time-controls">
        <div className="time-bounds">
          <div className="time-bound-card">
            <span className="time-bound-label">Start</span>
            <span className="time-value">{startTime}</span>
            <button type="button" onClick={handleSetStart} className="action-btn start-end" aria-label="Set start time to current playback position" title="Set start time to current playback position">
              Set Start
            </button>
          </div>
          <div className="time-bound-card">
            <span className="time-bound-label">End</span>
            <span className={`time-value ${endTime === '-' ? 'placeholder' : ''}`}>
              {endTime === '-' ? '--:--:--.---' : endTime}
            </span>
            <button type="button" onClick={handleSetEnd} className="action-btn start-end" aria-label="Set end time to current playback position" title="Set end time to current playback position">
              Set End
            </button>
          </div>
        </div>
        <div className="playback-row">
          <div className="seek-group">
            <button
              type="button"
              onClick={() => handleSeek(-5)}
              className="action-btn seek-btn"
              aria-label="Go back 5 seconds"
              title="Go back 5 seconds"
            >
              -5s
            </button>
            <button
              type="button"
              onClick={() => handleSeek(-1)}
              className="action-btn seek-btn"
              aria-label="Go back 1 second"
              title="Go back 1 second"
            >
              -1s
            </button>
            <button
              type="button"
              onClick={() => handleFrameStep('backward')}
              className="action-btn seek-btn"
              aria-label="Go back 1 frame"
              title="Go back 1 frame"
            >
              -1f
            </button>
          </div>
          <button
            type="button"
            onClick={handleTogglePause}
            className={`action-btn play-btn ${!isPaused ? 'playing' : ''}`}
            aria-label={isPaused ? 'Play' : 'Pause'}
            title={isPaused ? 'Play' : 'Pause'}
          >
            {isPaused ? (
              <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <polygon points="6 4 20 12 6 20 6 4" />
              </svg>
            ) : (
              <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <rect x="6" y="4" width="4" height="16" rx="1" />
                <rect x="14" y="4" width="4" height="16" rx="1" />
              </svg>
            )}
          </button>
          <div className="seek-group">
            <button
              type="button"
              onClick={() => handleFrameStep('forward')}
              className="action-btn seek-btn"
              aria-label="Go forward 1 frame"
              title="Go forward 1 frame"
            >
              +1f
            </button>
            <button
              type="button"
              onClick={() => handleSeek(1)}
              className="action-btn seek-btn"
              aria-label="Go forward 1 second"
              title="Go forward 1 second"
            >
              +1s
            </button>
            <button
              type="button"
              onClick={() => handleSeek(5)}
              className="action-btn seek-btn"
              aria-label="Go forward 5 seconds"
              title="Go forward 5 seconds"
            >
              +5s
            </button>
          </div>
        </div>
        <button
          type="button"
          onClick={handleTogglePreviewLoop}
          aria-pressed={previewLoop}
          disabled={endTime === '-' || startTime === endTime}
          className={`preview-loop-btn ${previewLoop ? 'primary-btn' : 'action-btn'}`}
          aria-label={previewLoop ? 'Disable preview loop' : 'Enable preview loop'}
          title="Loop playback between the selected start and end times"
        >
          {previewLoop ? 'Preview Loop: ON' : 'Preview Loop: OFF'}
        </button>
      </div>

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

      <div className="input-group">
        <label htmlFor="codec-select">Video Codec</label>
        <select
          id="codec-select"
          value={codec}
          onChange={handleCodecChange}
          className="text-input select-input"
          aria-label="Video codec"
          title="Select video encoder or stream copy"
        >
          <option value="x264">x264</option>
          <option value="x265">x265</option>
          <option value="h264_videotoolbox">h264_videotoolbox</option>
          <option value="hevc_videotoolbox">hevc_videotoolbox</option>
          <option value="copy">Copy</option>
        </select>
      </div>

      <div className="input-group">
        <label htmlFor="audio-codec-select">Audio Codec</label>
        <select
          id="audio-codec-select"
          value={audioCodec}
          onChange={handleAudioCodecChange}
          className="text-input select-input"
          aria-label="Audio codec"
          title="Select audio encoder, stream copy, or no audio"
        >
          <option value="aac">AAC</option>
          <option value="copy">Copy</option>
          <option value="alac">ALAC</option>
          <option value="libopus">Opus</option>
          <option value="libmp3lame">MP3</option>
          <option value="none">None (No Audio)</option>
        </select>
      </div>

      <button
        type="button"
        className="section-toggle"
        aria-expanded={!isFFMPEGSectionCollapsed}
        aria-label="Toggle FFmpeg settings"
        title={isFFMPEGSectionCollapsed ? 'Show FFmpeg settings' : 'Hide FFmpeg settings'}
        onClick={() => setIsFFMPEGSectionCollapsed(!isFFMPEGSectionCollapsed)}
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
                setIsSearchingFFmpeg(true);
                if (window.iina) {
                  window.iina.postMessage('test-find-ffmpeg', {});
                }
              }}
              disabled={isDownloadingFFmpeg || isSearchingFFmpeg}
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
              disabled={isDownloadingFFmpeg || isSearchingFFmpeg}
              className="action-btn"
              aria-label="Download FFmpeg from Evermeet"
              title="Download and PGP-verify FFmpeg into @data/bin"
            >
              {isDownloadingFFmpeg ? 'Downloading...' : 'Download ffmpeg'}
            </button>
          </div>
          {downloadProgress && ffmpegSetupPrompted && (
            <div className={`setup-progress ${downloadProgress.error ? 'error' : downloadProgress.done ? 'success' : ''}`}>
              {typeof downloadProgress.step === 'number' && typeof downloadProgress.totalSteps === 'number' && downloadProgress.totalSteps > 0 && (
                <div className="progress-bar-bg">
                  <div
                    className="progress-bar-fill"
                    style={{ width: `${Math.min(100, Math.round((downloadProgress.step / downloadProgress.totalSteps) * 100))}%` }}
                  />
                </div>
              )}
              <div className="setup-status-text">{downloadProgress.status}</div>
            </div>
          )}
          {foundFFMPEGPaths && (
            <div className="found-paths-box">
              {foundFFMPEGPaths.length > 0 ? (
                foundFFMPEGPaths.map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => handleSelectFoundFFmpegPath(p)}
                    className={`action-btn found-path-btn ${ffmpegPath === p ? 'active' : ''}`}
                    aria-label={`Use FFmpeg binary ${p}`}
                    title="Use this FFmpeg binary"
                  >
                    {p}
                  </button>
                ))
              ) : (
                <div className="setup-status">No ffmpeg binaries found in search paths.</div>
              )}
            </div>
          )}
          {isNetworkUrl && (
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

      <div className="button-group">
        <button
          type="button"
          onClick={handleToggleCrop}
          aria-pressed={useCrop}
          aria-label={useCrop ? 'Disable crop mode' : 'Enable crop mode'}
          title="Toggle interactive video crop mode"
          className={useCrop ? 'primary-btn' : 'action-btn'}
        >
          {useCrop ? 'Crop Mode: ON' : 'Crop Mode: OFF'}
        </button>
      </div>

      {useCrop && (
        <div className="input-group">
        <label htmlFor="crop-string-input">
          Crop (W:H:X:Y)
          {videoDimensions && (
            <span className="dim-text">
              {' '}
              {videoDimensions.width}x{videoDimensions.height}
            </span>
          )}
        </label>
        <input
          id="crop-string-input"
          type="text"
          value={cropString}
          onChange={handleCropChange}
          onBlur={handleCropBlur}
          className="text-input"
          placeholder="e.g. 1280:720:0:0"
          aria-label="Crop dimensions W:H:X:Y"
          title="Crop dimensions in Width:Height:X:Y format"
        />
        <div className="crop-sliders">
          <div className="slider-row">
            <label htmlFor="crop-x-slider" className="slider-label">X Offset</label>
            <input
              id="crop-x-slider"
              type="range"
              min="0"
              max={maxCropX}
              value={cropX}
              onChange={handleSliderXChange}
              disabled={!isCropValid || !videoDimensions}
              className="crop-slider"
              aria-label="Crop X offset"
              title="Adjust horizontal crop offset"
            />
            <span className="slider-val">{cropX}</span>
          </div>
          <div className="slider-row">
            <label htmlFor="crop-y-slider" className="slider-label">Y Offset</label>
            <input
              id="crop-y-slider"
              type="range"
              min="0"
              max={maxCropY}
              value={cropY}
              onChange={handleSliderYChange}
              disabled={!isCropValid || !videoDimensions}
              className="crop-slider"
              aria-label="Crop Y offset"
              title="Adjust vertical crop offset"
            />
            <span className="slider-val">{cropY}</span>
          </div>
        </div>
        <div className="button-row crop-actions">
          <button
            type="button"
            onClick={handleSquareCrop}
            disabled={!videoDimensions || !isCropValid}
            className="action-btn"
            aria-label="Set crop box to a square"
            title="Set crop box to a square using the largest dimension, keeping top-left corner"
          >
            Square
          </button>
          <button
            type="button"
            onClick={handleOriginalAspectCrop}
            disabled={!videoDimensions || !isCropValid}
            className="action-btn"
            aria-label="Set crop box to original video aspect ratio"
            title="Set crop box to original video aspect ratio, keeping top-left corner"
          >
            Orig Ratio
          </button>
          <button
            type="button"
            onClick={handleResetCrop}
            disabled={!videoDimensions}
            className="action-btn"
            aria-label="Reset crop box"
            title="Reset crop box"
          >
            Reset
          </button>
        </div>
        <select
          id="aspect-select"
          value={selectedAspect}
          onChange={handleAspectSelect}
          disabled={!videoDimensions}
          className="text-input select-input"
          aria-label="Common Aspect Ratios"
          title="Select a preset crop aspect ratio"
        >
          <option value="">Aspect Ratio...</option>
          {['4:3', '5:4', '16:9', '16:10', '1:1', '3:2', '2.21:1', '2.35:1', '2.39:1'].map((ratio) => (
            <option key={ratio} value={ratio}>
              {ratio}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={handleTogglePreviewCrop}
          disabled={!isCropValid}
          aria-pressed={previewCrop}
          aria-label={previewCrop ? 'Disable crop preview' : 'Enable crop preview'}
          title="Preview cropped region on video"
          className={previewCrop ? 'primary-btn' : 'action-btn'}
        >
          {previewCrop ? 'Preview Crop: ON' : 'Preview Crop: OFF'}
        </button>
        </div>
      )}
      <div className="sidebar-footer">
        <div className="button-row">
          <button
            type="button"
            onClick={handleSetOutputDir}
            className="action-btn"
            aria-label="Set output directory"
            title="Choose folder for exported videos"
          >
            Set Output Dir
          </button>
          <button
            type="button"
            onClick={handleShowCommand}
            className="action-btn"
            aria-label="Show FFmpeg command"
            title="Generate and display the FFmpeg command"
          >
            Show Command
          </button>
        </div>
        <div className="output-dir-hint" title={outputDir || 'Default (same folder as video)'}>
          Output: {outputDir || 'Default (video folder)'}
        </div>
        <button
          type="button"
          onClick={handleRunFFmpeg}
          className="primary-btn run-ffmpeg-btn"
          disabled={progress !== null}
          aria-label="Run FFmpeg export"
          title="Export clip using the current settings"
        >
          {progress !== null ? 'Running...' : 'Run FFmpeg'}
        </button>
      </div>

      {progress !== null && (
        <div className="progress-container">
          <div className="progress-bar-bg">
            <div
              className="progress-bar-fill"
              style={{ width: `${progress}%` }}
            ></div>
          </div>
          <span className="progress-text">{progress.toFixed(1)}%</span>
        </div>
      )}

      {command && (
        <div className="command-display">
          <div className="command-header">
            <span>FFmpeg Command</span>
            <button
              type="button"
              onClick={handleCopyCommand}
              className="copy-cmd-btn"
              aria-label="Copy FFmpeg command to clipboard"
              title="Copy FFmpeg command"
            >
              {commandCopied ? 'Copied!' : 'Copy'}
            </button>
          </div>
          <pre>{command}</pre>
        </div>
      )}

      {resultMessage && (
        <div
          className={`result-message ${resultMessage.error ? 'error' : 'success'}`}
        >
          {resultMessage.text}
        </div>
      )}

      {videoFrame && (
        <div style={{ marginTop: '16px', padding: '12px', background: 'rgba(0,0,0,0.2)', borderRadius: '6px', fontSize: '0.8em', color: 'var(--text-color)' }}>
          <strong>Debug: Window Frame</strong><br />
          x: {videoFrame.x}, y: {videoFrame.y}<br />
          width: {videoFrame.width}, height: {videoFrame.height}<br />
          scale: {videoScale.toFixed(2)}<br />
          offset: x: {videoOffset.x.toFixed(1)}, y: {videoOffset.y.toFixed(1)}
        </div>
      )}
    </div>
  );
};

export default App;
