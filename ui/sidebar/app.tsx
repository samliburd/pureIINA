import './sidebar.scss';
import React, { useState, useEffect, ChangeEvent, FocusEvent } from 'react';
import {
  IPCTimeUpdateMessage,
  IPCSyncStateMessage,
  IPCSetFilenameMessage,
  IPCCommandResultMessage,
  IPCFFMPEGProgressMessage,
  IPCSetCropStringMessage,
  IPCCropUpdateMessage,
  IPCSetCodecMessage,
  VideoCodec,
  IPCSetTLSVerifyMessage,
} from '../../src/types';

const App = () => {
  const [startTime, setStartTime] = useState('00:00:00.000');
  const [endTime, setEndTime] = useState('-');
  const [filename, setFilename] = useState('');
  const [codec, setCodec] = useState<VideoCodec>('x264');
  const [command, setCommand] = useState<string | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [resultMessage, setResultMessage] = useState<{
    text: string;
    error: boolean;
  } | null>(null);
  const [useCrop, setUseCrop] = useState(false);
  const [showHud, setShowHud] = useState(false);
  const [isPaused, setIsPaused] = useState(true);
  const [cropString, setCropString] = useState('');
  const [ffmpegPath, setFFMPEGPath] = useState('');
  const [tlsVerify, setTlsVerify] = useState(true);
  const [inputFileUrl, setInputFileUrl] = useState('');
  const [isFFMPEGSectionCollapsed, setIsFFMPEGSectionCollapsed] = useState(true);
  const [isFFMPEGPathFocused, setIsFFMPEGPathFocused] = useState(false);

  useEffect(() => {
    setIsFFMPEGSectionCollapsed(!!ffmpegPath);
  }, [ffmpegPath]);
  const [foundFFMPEGPaths, setFoundFFMPEGPaths] = useState<string[] | null>(null);
  const [downloadProgress, setDownloadProgress] = useState<string | null>(null);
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
        if (data.ffmpegPath) {
          setFFMPEGPath(data.ffmpegPath);
        }
        setIsPaused(data.isPaused);
        if (data.codec) {
          setCodec(data.codec);
        }
        if (data.tlsVerify !== undefined) {
          setTlsVerify(data.tlsVerify);
        }
        if (data.inputFileUrl !== undefined) {
          setInputFileUrl(data.inputFileUrl);
        }
      });
      window.iina.onMessage('ffmpeg-path-update', (data: { path: string | null }) => {
        setFFMPEGPath(data.path || '');
      });
      window.iina.onMessage('crop-update', (data: IPCCropUpdateMessage) => {
        if (data.cropBox) {
          const cropStr = `${data.cropBox.width}:${data.cropBox.height}:${data.cropBox.x}:${data.cropBox.y}`;
          setCropString(cropStr);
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
        (data: { videoWidth: number; videoHeight: number; videoFrame?: { x: number; y: number; width: number; height: number }; scale?: number; offsetX?: number; offsetY?: number; isPaused?: boolean; inputFileUrl?: string }) => {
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
          if (data.isPaused !== undefined) {
            setIsPaused(data.isPaused);
          }
          if (data.inputFileUrl !== undefined) {
            setInputFileUrl(data.inputFileUrl);
          }
        }
      );

      window.iina.onMessage('ffmpeg-paths-found', (data: { paths: string[] }) => {
        setFoundFFMPEGPaths(data.paths);
      });

      window.iina.onMessage('ffmpeg-download-progress', (data: { status: string }) => {
        setDownloadProgress(data.status);
      });

      window.iina.postMessage('request-sync', {});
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

  const handleToggleCrop = () => {
    if (window.iina) {
      window.iina.postMessage('toggle-crop', {});
      setUseCrop(!useCrop);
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

  const handleSetOutputDir = () => {
    if (window.iina) {
      window.iina.postMessage('set-output-dir', {});
    }
  };

  const handleFFMPEGPathChange = (e: ChangeEvent<HTMLInputElement>) => {
    setFFMPEGPath(e.target.value);
    setFoundFFMPEGPaths(null);
    setDownloadProgress(null);
  };

  const handleFFMPEGPathBlur = (e: FocusEvent<HTMLInputElement>) => {
    if (window.iina) {
      window.iina.postMessage('set-ffmpeg-path', { path: e.target.value });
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

  return (
    <div className="sidebar-container">
      <div className="time-controls">
        <div className="time-row">
          <button onClick={handleSetStart} className="action-btn start-end">
            Set Start
          </button>
          <span>{startTime}</span>
        </div>
        <div className="time-row">
          <button onClick={handleSetEnd} className="action-btn start-end">
            Set End
          </button>
          <span>{endTime}</span>
        </div>
        <div className="time-row" style={{ marginTop: '8px', justifyContent: 'center' }}>
          <button onClick={handleTogglePause} className="action-btn" style={{ width: '100%' }}>
            {isPaused ? 'Play' : 'Pause'}
          </button>
        </div>
      </div>

      <div className="input-group">
        <label>Output Filename</label>
        <input
          type="text"
          value={filename}
          onChange={handleFilenameChange}
          onBlur={handleFilenameBlur}
          className="text-input"
          placeholder="e.g. output.mp4"
        />
      </div>

      <div className="input-group">
        <label>Video Codec</label>
        <select
          value={codec}
          onChange={handleCodecChange}
          className="text-input select-input"
        >
          <option value="x264">x264</option>
          <option value="x265">x265</option>
          <option value="h264_videotoolbox">h264_videotoolbox</option>
          <option value="hevc_videotoolbox">hevc_videotoolbox</option>
          <option value="copy">Copy</option>
        </select>
      </div>

      <div className="section-header" onClick={() => setIsFFMPEGSectionCollapsed(!isFFMPEGSectionCollapsed)} style={{ cursor: 'pointer', display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
        <h3 style={{ margin: 0, fontSize: '0.9em', fontWeight: 'bold' }}>FFmpeg Settings</h3>
        <span style={{fontFamily: 'Arial', fontWeight: 'normal' }}>{isFFMPEGSectionCollapsed ? '▼' : '▲'}</span>
      </div>

      {!isFFMPEGSectionCollapsed && (
        <div 
          className="input-group ffmpeg-group"
          onBlur={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node)) {
              setIsFFMPEGPathFocused(false);
              setFoundFFMPEGPaths(null);
              setDownloadProgress(null);
            }
          }}
        >
          <label>FFmpeg Path</label>
          <input
            type="text"
            value={ffmpegPath}
            onChange={handleFFMPEGPathChange}
            onFocus={() => setIsFFMPEGPathFocused(true)}
            onBlur={handleFFMPEGPathBlur}
            className={`text-input ${ffmpegPath ? 'found' : ''}`}
            placeholder="/usr/local/bin/ffmpeg"
          />
          {isFFMPEGPathFocused && (
            <button
              onMouseDown={(e) => e.preventDefault()}
              onClick={(e) => {
                e.preventDefault();
                if (window.iina) {
                  window.iina.postMessage('test-find-ffmpeg', {});
                }
              }}
              className="action-btn"
              style={{ marginTop: '8px' }}
            >
              Find ffmpeg
            </button>
          )}
          {foundFFMPEGPaths && (
            <div style={{ marginTop: '8px' }}>
              <textarea
                readOnly
                className="text-input"
                value={foundFFMPEGPaths.length > 0 ? foundFFMPEGPaths.join('\n') : 'No ffmpeg paths found.'}
                style={{ minHeight: '60px', resize: 'vertical', width: '100%', boxSizing: 'border-box' }}
              />
              <button
                onClick={(e) => {
                  e.preventDefault();
                  if (window.iina) {
                    window.iina.postMessage('download-ffmpeg', {});
                  }
                }}
                className="action-btn"
                style={{ marginTop: '8px', width: '100%' }}
              >
                Download ffmpeg
              </button>
              {downloadProgress && (
                <div style={{ marginTop: '8px', fontSize: '0.9em', color: 'var(--text-color)', textAlign: 'left' }}>
                  {downloadProgress}
                </div>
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
              />
              <label htmlFor="tls-verify">TLS verify</label>
            </div>
          )}
        </div>
      )}

      <div className="button-group">
        <button
          onClick={handleToggleCrop}
          className={useCrop ? 'primary-btn' : 'action-btn'}
        >
          {useCrop ? 'Crop Mode: ON' : 'Crop Mode: OFF'}
        </button>
      </div>

      {useCrop && (
        <div className="input-group">
        <label>
          Crop (W:H:X:Y)
          {videoDimensions && (
            <span className="dim-text">
              {' '}
              {videoDimensions.width}x{videoDimensions.height}
            </span>
          )}
        </label>
        <input
          type="text"
          value={cropString}
          onChange={handleCropChange}
          onBlur={handleCropBlur}
          className="text-input"
          placeholder="e.g. 1280:720:0:0"
        />
        <div className="crop-sliders">
          <div className="slider-row">
            <span>X Offset</span>
            <input
              type="range"
              min="0"
              max={maxCropX}
              value={cropX}
              onChange={handleSliderXChange}
              disabled={!isCropValid || !videoDimensions}
              className="crop-slider"
            />
            <span className="slider-val">{cropX}</span>
          </div>
          <div className="slider-row">
            <span>Y Offset</span>
            <input
              type="range"
              min="0"
              max={maxCropY}
              value={cropY}
              onChange={handleSliderYChange}
              disabled={!isCropValid || !videoDimensions}
              className="crop-slider"
            />
            <span className="slider-val">{cropY}</span>
          </div>
        </div>
        </div>
      )}
      <div className="button-group">
        <div className="button-row">
          <button onClick={handleSetOutputDir} className="action-btn">
            Set Output Dir
          </button>
          <button onClick={handleShowCommand} className="action-btn">
            Show Command
          </button>
        </div>
        <button
          onClick={handleRunFFmpeg}
          className="primary-btn"
          disabled={progress !== null}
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
