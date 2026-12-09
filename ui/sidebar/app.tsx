import './sidebar.scss';
import React, { useState, useEffect, useRef, ChangeEvent, FocusEvent, KeyboardEvent } from 'react';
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
  IPCSetOutputFormatMessage,
  IPCSetQualityPresetMessage,
  IPCSetScalePresetMessage,
  IPCSetGifSettingsMessage,
  IPCSetWebmTargetSizeMessage,
  IPCRevealOutputMessage,
  IPCFFMPEGResultMessage,
  VideoCodec,
  AudioCodec,
  OutputFormat,
  QualityPreset,
  ScalePreset,
  IPCSetTLSVerifyMessage,
  IPCSetBurnSubtitlesMessage,
  SubtitleBurnTrackSummary,
  IPCUpdateMessage,
  IPCSeekMessage,
  IPCFrameStepMessage,
  IPCFFMPEGDownloadProgressMessage,
  IPCFFMPEGPathsFoundMessage,
  IPCFFMPEGTestResultMessage,
  IPCFFMPEGPathUpdateMessage,
} from '../../src/types';

const App = () => {
  const [startTime, setStartTime] = useState('00:00:00.000');
  const [endTime, setEndTime] = useState('-');
  const [filename, setFilename] = useState('');
  const [codec, setCodec] = useState<VideoCodec>('x264');
  const [audioCodec, setAudioCodec] = useState<AudioCodec>('aac');
  const [outputFormat, setOutputFormat] = useState<OutputFormat>('mp4');
  const [qualityPreset, setQualityPreset] = useState<QualityPreset>('high');
  const [scalePreset, setScalePreset] = useState<ScalePreset>('original');
  const [gifFps, setGifFps] = useState<number>(15);
  const [gifSpeed, setGifSpeed] = useState<number>(1);
  const [gifMaxDimension, setGifMaxDimension] = useState<number>(540);
  const [webmTargetSizeKb, setWebmTargetSizeKb] = useState<number>(4000);
  const [command, setCommand] = useState<string | null>(null);
  const [showCommand, setShowCommand] = useState(false);
  const hasAutoShownCommandRef = useRef(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [progressLabel, setProgressLabel] = useState<string | null>(null);
  const [resultMessage, setResultMessage] = useState<{
    text: string;
    error: boolean;
    outputPath?: string;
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
  const [burnSubtitles, setBurnSubtitles] = useState(false);
  const [subtitleTrack, setSubtitleTrack] = useState<SubtitleBurnTrackSummary | null>(null);
  const [inputFileUrl, setInputFileUrl] = useState('');
  const [outputDir, setOutputDir] = useState('');
  const [commandCopied, setCommandCopied] = useState(false);
  const [isFFMPEGSectionCollapsed, setIsFFMPEGSectionCollapsed] = useState(true);
  const [ffmpegSetupPrompted, setFFMPEGSetupPrompted] = useState(true);
  const [keepSetupCardOpen, setKeepSetupCardOpen] = useState(false);
  const [isSearchingFFmpeg, setIsSearchingFFmpeg] = useState(false);
  const [setupSearchMessage, setSetupSearchMessage] = useState<string | null>(null);
  const hasInitializedFFMPEGSection = useRef(false);
  const [foundFFMPEGPaths, setFoundFFMPEGPaths] = useState<string[] | null>(null);
  const [isTestingFFmpeg, setIsTestingFFmpeg] = useState(false);
  const [ffmpegTestResult, setFFMPEGTestResult] = useState<IPCFFMPEGTestResultMessage | null>(null);
  const [downloadProgress, setDownloadProgress] = useState<IPCFFMPEGDownloadProgressMessage | null>(null);
  const [downloadSteps, setDownloadSteps] = useState<IPCFFMPEGDownloadProgressMessage[]>([]);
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
        if (!hasInitializedFFMPEGSection.current) {
          hasInitializedFFMPEGSection.current = true;
          setIsFFMPEGSectionCollapsed(Boolean(data.ffmpegPath));
        }
        setIsPaused(data.isPaused);
        if (data.codec) {
          setCodec(data.codec);
        }
        if (data.audioCodec) {
          setAudioCodec(data.audioCodec);
        }
        if (data.outputFormat) {
          setOutputFormat(data.outputFormat);
        }
        if (data.qualityPreset) {
          setQualityPreset(data.qualityPreset);
        }
        if (data.scalePreset) {
          setScalePreset(data.scalePreset);
        }
        if (typeof data.gifFps === 'number') {
          setGifFps(data.gifFps);
        }
        if (typeof data.gifSpeed === 'number') {
          setGifSpeed(data.gifSpeed);
        }
        if (typeof data.gifMaxDimension === 'number') {
          setGifMaxDimension(data.gifMaxDimension);
        }
        if (typeof data.webmTargetSizeKb === 'number') {
          setWebmTargetSizeKb(data.webmTargetSizeKb);
        }
        if (data.tlsVerify !== undefined) {
          setTlsVerify(data.tlsVerify);
        }
        if (typeof data.burnSubtitles === 'boolean') {
          setBurnSubtitles(data.burnSubtitles);
        }
        if (data.subtitleTrack !== undefined) {
          setSubtitleTrack(data.subtitleTrack);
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
      window.iina.onMessage('ffmpeg-path-update', (data: IPCFFMPEGPathUpdateMessage) => {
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
          if (!hasAutoShownCommandRef.current) {
            hasAutoShownCommandRef.current = true;
            setShowCommand(true);
          }
        }
      );
      window.iina.onMessage(
        'ffmpeg-progress',
        (data: IPCFFMPEGProgressMessage) => {
          setProgress(data.progress);
          setProgressLabel(data.progress === null ? null : data.label || null);
          if (data.progress === 0) {
            setResultMessage(null);
          }
        }
      );
      window.iina.onMessage(
        'ffmpeg-result',
        (data: IPCFFMPEGResultMessage) => {
          setResultMessage({ text: data.message, error: data.error, outputPath: data.outputPath });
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
        setDownloadSteps((prev) => {
          if (
            prev.length > 0 &&
            prev[prev.length - 1].status === data.status &&
            Boolean(prev[prev.length - 1].done) === Boolean(data.done)
          ) {
            return prev;
          }
          return [...prev, data];
        });
      });

      window.iina.onMessage('ffmpeg-test-result', (data: IPCFFMPEGTestResultMessage) => {
        setIsTestingFFmpeg(false);
        setFFMPEGTestResult(data);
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
    if (fn && !/\.(mp4|mkv|mov|gif|webm)$/i.test(fn)) {
      fn += `.${outputFormat}`;
      setFilename(fn);
    }
    if (window.iina) {
      const payload: IPCSetFilenameMessage = { filename: fn };
      window.iina.postMessage('set-filename', payload);
    }
  };

  const handleOutputFormatChange = (e: ChangeEvent<HTMLSelectElement>) => {
    const newFormat = e.target.value as OutputFormat;
    setOutputFormat(newFormat);
    if (filename && /\.(mp4|mkv|mov|gif|webm)$/i.test(filename)) {
      const updated = filename.replace(/\.(mp4|mkv|mov|gif|webm)$/i, `.${newFormat}`);
      setFilename(updated);
      if (window.iina) {
        window.iina.postMessage('set-filename', { filename: updated } as IPCSetFilenameMessage);
      }
    }
    if (window.iina) {
      const payload: IPCSetOutputFormatMessage = { outputFormat: newFormat };
      window.iina.postMessage('set-output-format', payload);
    }
  };

  const handleQualityPresetChange = (e: ChangeEvent<HTMLSelectElement>) => {
    const newQuality = e.target.value as QualityPreset;
    setQualityPreset(newQuality);
    if (window.iina) {
      const payload: IPCSetQualityPresetMessage = { qualityPreset: newQuality };
      window.iina.postMessage('set-quality-preset', payload);
    }
  };

  const handleScalePresetChange = (e: ChangeEvent<HTMLSelectElement>) => {
    const newScale = e.target.value as ScalePreset;
    setScalePreset(newScale);
    if (window.iina) {
      const payload: IPCSetScalePresetMessage = { scalePreset: newScale };
      window.iina.postMessage('set-scale-preset', payload);
    }
  };

  const handleGifFpsChange = (e: ChangeEvent<HTMLSelectElement>) => {
    const fps = Number(e.target.value);
    setGifFps(fps);
    if (window.iina) {
      const payload: IPCSetGifSettingsMessage = { gifFps: fps };
      window.iina.postMessage('set-gif-settings', payload);
    }
  };

  const handleGifSpeedChange = (e: ChangeEvent<HTMLSelectElement>) => {
    const speed = Number(e.target.value);
    setGifSpeed(speed);
    if (window.iina) {
      const payload: IPCSetGifSettingsMessage = { gifSpeed: speed };
      window.iina.postMessage('set-gif-settings', payload);
    }
  };

  const handleGifMaxDimensionChange = (e: ChangeEvent<HTMLSelectElement>) => {
    const maxDim = Number(e.target.value);
    setGifMaxDimension(maxDim);
    if (window.iina) {
      const payload: IPCSetGifSettingsMessage = { gifMaxDimension: maxDim };
      window.iina.postMessage('set-gif-settings', payload);
    }
  };

  const handleWebmTargetSizeChange = (e: ChangeEvent<HTMLInputElement>) => {
    const val = Number(e.target.value);
    if (Number.isFinite(val)) {
      setWebmTargetSizeKb(val);
    }
  };

  const handleWebmTargetSizeBlur = (e: FocusEvent<HTMLInputElement>) => {
    const val = Math.max(100, Math.round(Number(e.target.value) || 4000));
    setWebmTargetSizeKb(val);
    if (window.iina) {
      const payload: IPCSetWebmTargetSizeMessage = { webmTargetSizeKb: val };
      window.iina.postMessage('set-webm-target-size', payload);
    }
  };

  const handleRevealOutput = () => {
    if (window.iina && resultMessage?.outputPath) {
      const payload: IPCRevealOutputMessage = { path: resultMessage.outputPath };
      window.iina.postMessage('reveal-output', payload);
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

  const handleBurnSubtitlesChange = (e: ChangeEvent<HTMLInputElement>) => {
    const checked = e.target.checked;
    setBurnSubtitles(checked);
    if (window.iina) {
      const payload: IPCSetBurnSubtitlesMessage = { burnSubtitles: checked };
      window.iina.postMessage('set-burn-subtitles', payload);
    }
  };

  const isDownloadingFFmpeg = Boolean(downloadProgress && !downloadProgress.done);

  const handleSearchFFmpegSetup = () => {
    if (!ffmpegSetupPrompted) {
      setKeepSetupCardOpen(true);
    }
    setSetupSearchMessage('Searching Homebrew, /usr/local, ~/.local/bin, ~/bin, and @data/bin...');
    setIsSearchingFFmpeg(true);
    setDownloadProgress(null);
    setDownloadSteps([]);
    if (window.iina) {
      window.iina.postMessage('search-ffmpeg-setup', {});
    }
  };

  const handleDownloadFFmpeg = (fromSetupCard = false) => {
    if (fromSetupCard || !ffmpegSetupPrompted) {
      setKeepSetupCardOpen(true);
    }
    setSetupSearchMessage(null);
    const initialStep: IPCFFMPEGDownloadProgressMessage = {
      status: 'Starting Evermeet release lookup...',
      step: 0,
      totalSteps: 6,
    };
    setDownloadProgress(initialStep);
    setDownloadSteps([initialStep]);
    if (window.iina) {
      window.iina.postMessage('download-ffmpeg', {});
    }
  };

  const handleDismissFFmpegSetup = () => {
    setKeepSetupCardOpen(false);
    setFFMPEGSetupPrompted(true);
    setSetupSearchMessage(null);
    if (window.iina) {
      window.iina.postMessage('dismiss-ffmpeg-setup', {});
    }
  };

  const renderDownloadProgress = () => {
    if (!downloadProgress) return null;
    const isComplete = Boolean(downloadProgress.done && !downloadProgress.error);
    return (
      <div className={`setup-progress ${downloadProgress.error ? 'error' : isComplete ? 'success' : ''}`}>
        {typeof downloadProgress.step === 'number' &&
          typeof downloadProgress.totalSteps === 'number' &&
          downloadProgress.totalSteps > 0 && (
            <div className="progress-bar-bg">
              <div
                className="progress-bar-fill"
                style={{
                  width: `${Math.min(100, Math.round((downloadProgress.step / downloadProgress.totalSteps) * 100))}%`,
                }}
              />
            </div>
          )}
        <ul className="setup-steps-list" aria-live="polite">
          {downloadSteps.map((item, idx) => {
            const isLast = idx === downloadSteps.length - 1;
            const stateClass = item.error
              ? 'error'
              : !isLast || isComplete
                ? 'done'
                : 'active';
            const icon = item.error ? '✕' : stateClass === 'done' ? '✓' : '•';
            return (
              <li key={`${idx}-${item.status}`} className={`setup-step-item ${stateClass}`}>
                <span className="setup-step-icon" aria-hidden="true">{icon}</span>
                <span className="setup-step-text">{item.status}</span>
              </li>
            );
          })}
        </ul>
      </div>
    );
  };

  const handleSelectFoundFFmpegPath = (selectedPath: string) => {
    setFFMPEGPath(selectedPath);
    setFFMPEGTestResult(null);
    if (window.iina) {
      window.iina.postMessage('set-ffmpeg-path', { path: selectedPath });
    }
  };

  const handleTestFFmpeg = () => {
    setIsTestingFFmpeg(true);
    setFFMPEGTestResult(null);
    if (window.iina) {
      window.iina.postMessage('test-ffmpeg', { path: ffmpegPath });
    }
  };

  const handleShowCommand = () => {
    hasAutoShownCommandRef.current = true;
    if (showCommand) {
      setShowCommand(false);
      setCommandCopied(false);
      return;
    }
    setShowCommand(true);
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
      {(!ffmpegSetupPrompted || keepSetupCardOpen) && (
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
              onClick={() => handleDownloadFFmpeg(true)}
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
          {renderDownloadProgress()}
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

      <div className="select-grid">
        <div className="input-group">
          <label htmlFor="output-format-select">Format</label>
          <select
            id="output-format-select"
            value={outputFormat}
            onChange={handleOutputFormatChange}
            className="text-input select-input"
            aria-label="Output format"
            title="Select output container format"
          >
            <option value="mp4">MP4</option>
            <option value="mkv">MKV</option>
            <option value="mov">MOV</option>
            <option value="webm">WebM</option>
            <option value="gif">GIF</option>
          </select>
        </div>

        {outputFormat === 'gif' ? (
          <div className="input-group">
            <label htmlFor="gif-fps-select">Framerate</label>
            <select
              id="gif-fps-select"
              value={gifFps}
              onChange={handleGifFpsChange}
              className="text-input select-input"
              aria-label="GIF framerate"
              title="Target output framerate (FPS)"
            >
              <option value={10}>10 fps</option>
              <option value={12}>12 fps</option>
              <option value={15}>15 fps</option>
              <option value={20}>20 fps</option>
              <option value={24}>24 fps</option>
              <option value={30}>30 fps</option>
            </select>
          </div>
        ) : outputFormat === 'webm' ? (
          <div className="input-group">
            <label htmlFor="webm-target-size-input">Target (KB)</label>
            <input
              id="webm-target-size-input"
              type="number"
              min={100}
              step={500}
              value={webmTargetSizeKb}
              onChange={handleWebmTargetSizeChange}
              onBlur={handleWebmTargetSizeBlur}
              className="text-input"
              aria-label="WebM target file size in kilobytes"
              title="Target WebM file size in KB (2-pass VP9 + Opus)"
            />
          </div>
        ) : (
          <div className="input-group">
            <label htmlFor="quality-preset-select">Quality</label>
            <select
              id="quality-preset-select"
              value={qualityPreset}
              onChange={handleQualityPresetChange}
              disabled={codec === 'copy'}
              className="text-input select-input"
              aria-label="Encoding quality preset"
              title={
                codec === 'copy'
                  ? 'Quality does not apply to Stream Copy'
                  : 'Select encoding quality preset'
              }
            >
              <option value="high">High</option>
              <option value="balanced">Balanced</option>
              <option value="compact">Compact</option>
            </select>
          </div>
        )}
      </div>

      {outputFormat === 'gif' ? (
        <div className="select-grid">
          <div className="input-group">
            <label htmlFor="gif-speed-select">Speed</label>
            <select
              id="gif-speed-select"
              value={gifSpeed}
              onChange={handleGifSpeedChange}
              className="text-input select-input"
              aria-label="GIF playback speed"
              title="Playback speed multiplier (e.g. 0.5x = half, 2x = double)"
            >
              <option value={0.5}>0.5×</option>
              <option value={0.75}>0.75×</option>
              <option value={1}>1×</option>
              <option value={1.5}>1.5×</option>
              <option value={2}>2×</option>
              <option value={3}>3×</option>
            </select>
          </div>

          <div className="input-group">
            <label htmlFor="gif-max-dim-select">Max Size</label>
            <select
              id="gif-max-dim-select"
              value={gifMaxDimension}
              onChange={handleGifMaxDimensionChange}
              className="text-input select-input"
              aria-label="GIF maximum dimension"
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
            </select>
          </div>
        </div>
      ) : outputFormat === 'webm' ? (
        <>
          <div className="select-grid">
            <div className="input-group">
              <label htmlFor="webm-video-codec-select">Video Codec</label>
              <select
                id="webm-video-codec-select"
                value="vp9"
                disabled
                className="text-input select-input"
                aria-label="WebM video codec"
                title="WebM uses 2-pass VP9 (libvpx-vp9)"
              >
                <option value="vp9">VP9 (2-pass)</option>
              </select>
            </div>

            <div className="input-group">
              <label htmlFor="webm-audio-codec-select">Audio Codec</label>
              <select
                id="webm-audio-codec-select"
                value={audioCodec === 'none' ? 'none' : 'libopus'}
                onChange={handleAudioCodecChange}
                className="text-input select-input"
                aria-label="WebM audio codec"
                title="WebM uses Opus (64 kbps) or no audio"
              >
                <option value="libopus">Opus (64k)</option>
                <option value="none">None</option>
              </select>
            </div>
          </div>

          <div className="input-group">
            <label htmlFor="scale-preset-select">Resolution / Scale</label>
            <select
              id="scale-preset-select"
              value={scalePreset}
              onChange={handleScalePresetChange}
              className="text-input select-input"
              aria-label="Output resolution scale"
              title="Scale output video resolution"
            >
              <option value="original">Original</option>
              <option value="1080p">1080p</option>
              <option value="720p">720p</option>
              <option value="480p">480p</option>
              <option value="50%">50%</option>
            </select>
          </div>
        </>
      ) : (
        <>
          <div className="select-grid">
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
                <option value="h264_videotoolbox">h264_vt</option>
                <option value="hevc_videotoolbox">hevc_vt</option>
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
                <option value="none">None</option>
              </select>
            </div>
          </div>

          <div className="input-group">
            <label htmlFor="scale-preset-select">Resolution / Scale</label>
            <select
              id="scale-preset-select"
              value={scalePreset}
              onChange={handleScalePresetChange}
              disabled={codec === 'copy'}
              className="text-input select-input"
              aria-label="Output resolution scale"
              title={
                codec === 'copy'
                  ? 'Scaling cannot be combined with Stream Copy'
                  : 'Scale output video resolution'
              }
            >
              <option value="original">Original</option>
              <option value="1080p">1080p</option>
              <option value="720p">720p</option>
              <option value="480p">480p</option>
              <option value="50%">50%</option>
            </select>
          </div>
        </>
      )}

      <div className="input-group">
        <div className="checkbox-row">
          <input
            type="checkbox"
            id="burn-subtitles"
            checked={burnSubtitles}
            onChange={handleBurnSubtitlesChange}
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

      {burnSubtitles && codec === 'copy' && outputFormat !== 'gif' && outputFormat !== 'webm' ? (
        <div className="warning-banner" role="alert">
          Burning subtitles needs re-encoding. Switch Video Codec away from Stream Copy.
        </div>
      ) : null}

      {codec === 'copy' && outputFormat !== 'gif' && outputFormat !== 'webm' && (useCrop || scalePreset !== 'original') && (
        <div className="warning-banner" role="alert">
          Stream Copy ignores crop and scale filters. Switch Video Codec to re-encode if you want crop or scaling applied.
        </div>
      )}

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
          {ffmpegSetupPrompted && !keepSetupCardOpen && renderDownloadProgress()}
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
            aria-pressed={Boolean(showCommand && command)}
            aria-label={showCommand && command ? 'Hide FFmpeg command' : 'Show FFmpeg command'}
            title={showCommand && command ? 'Hide the FFmpeg command' : 'Generate and display the FFmpeg command'}
          >
            {showCommand && command ? 'Hide Command' : 'Show Command'}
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
          <span className="progress-text">
            {progressLabel ? `${progressLabel} · ` : ''}
            {progress.toFixed(1)}%
          </span>
        </div>
      )}

      {showCommand && command && (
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
          {command.includes(' && \\\n') ? (
            <div className="command-passes">
              {command.split(' && \\\n').map((passCmd, idx) => (
                <div key={idx} className="command-pass-card">
                  <div className="command-pass-label">Pass {idx + 1}</div>
                  <pre>{passCmd}</pre>
                </div>
              ))}
            </div>
          ) : (
            <pre>{command}</pre>
          )}
        </div>
      )}

      {resultMessage && (
        <div
          className={`result-message ${resultMessage.error ? 'error' : 'success'}`}
        >
          <div className="result-text">{resultMessage.text}</div>
          {!resultMessage.error && resultMessage.outputPath && (
            <button
              type="button"
              onClick={handleRevealOutput}
              className="action-btn reveal-btn"
              aria-label="Reveal output file in Finder"
              title="Reveal exported file in Finder"
            >
              Reveal in Finder
            </button>
          )}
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
