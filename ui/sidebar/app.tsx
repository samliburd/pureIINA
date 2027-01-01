import './sidebar.scss';
import React, { useReducer } from 'react';
import { CommandPanel } from './export/command-panel';
import { CropControls } from './crop/crop-controls';
import { DebugPanel } from './debug/debug-panel';
import { ExportFooter } from './export/export-footer';
import { FFmpegSettingsSection } from './ffmpeg/ffmpeg-settings-section';
import { FFmpegSetupCard } from './ffmpeg/ffmpeg-setup-card';
import { OutputSettings } from './output/output-settings';
import { ResultMessage } from './export/result-message';
import { INITIAL_SIDEBAR_STATE, sidebarReducer } from './state/sidebar-state';
import { SegmentList } from './trim/segment-list';
import { TimeControls } from './trim/time-controls';
import { ViewSwitch } from './view/view-switch';
import { useBackendSync } from './state/use-backend-sync';

/**
 * The sidebar. All state lives in one reducer (`sidebar-state.ts`) fed by backend messages
 * (`useBackendSync`) and local edits; each section is a memoised component that gets only the
 * fields it shows, plus the stable `dispatch`.
 */
const App = () => {
  const [state, dispatch] = useReducer(sidebarReducer, INITIAL_SIDEBAR_STATE);
  useBackendSync(dispatch);

  const isFFmpegTaskRunning = Boolean(state.downloadProgress && !state.downloadProgress.done);
  const isCheckingFFmpegUpdate = isFFmpegTaskRunning && Boolean(state.downloadProgress?.isUpdateCheck);
  const isDownloadingFFmpeg = isFFmpegTaskRunning && !isCheckingFFmpegUpdate;
  const inputUrl = state.inputFileUrl.toLowerCase();
  const isNetworkInput = inputUrl.startsWith('http://') || inputUrl.startsWith('https://');

  return (
    <div className="sidebar-container">
      <ViewSwitch view={state.view} />

      {(!state.ffmpegSetupPrompted || state.keepSetupCardOpen) && (
        <FFmpegSetupCard
          ffmpegSetupPrompted={state.ffmpegSetupPrompted}
          isSearchingFFmpeg={state.isSearchingFFmpeg}
          isDownloadingFFmpeg={isDownloadingFFmpeg}
          setupSearchMessage={state.setupSearchMessage}
          downloadProgress={state.downloadProgress}
          downloadSteps={state.downloadSteps}
          dispatch={dispatch}
        />
      )}

      <TimeControls
        startTime={state.startTime}
        endTime={state.endTime}
        isPaused={state.isPaused}
        previewLoop={state.previewLoop}
        segmentNumber={
          state.segments.length > 1
            ? state.segments.findIndex(({ id }) => id === state.selectedSegmentId) + 1
            : null
        }
      />

      <SegmentList
        segments={state.segments}
        selectedSegmentId={state.selectedSegmentId}
        usesStreamCopy={
          state.outputFormat !== 'gif' &&
          state.outputFormat !== 'webm' &&
          (state.codec === 'copy' || state.audioCodec === 'copy')
        }
      />

      <OutputSettings
        filename={state.filename}
        outputFormat={state.outputFormat}
        codec={state.codec}
        audioCodec={state.audioCodec}
        qualityPreset={state.qualityPreset}
        scalePreset={state.scalePreset}
        gifFps={state.gifFps}
        gifSpeed={state.gifSpeed}
        gifMaxDimension={state.gifMaxDimension}
        webmTargetSizeKb={state.webmTargetSizeKb}
        burnSubtitles={state.burnSubtitles}
        subtitleTrack={state.subtitleTrack}
        ffmpegCanBurnSubtitles={state.ffmpegCanBurnSubtitles}
        isDownloadingFFmpeg={isDownloadingFFmpeg}
        ffmpegSetupPrompted={state.ffmpegSetupPrompted}
        useCrop={state.useCrop}
        dispatch={dispatch}
      />

      <FFmpegSettingsSection
        isFFMPEGSectionCollapsed={state.isFFMPEGSectionCollapsed}
        ffmpegPath={state.ffmpegPath}
        ffmpegPathStatus={state.ffmpegPathStatus}
        ffmpegSetupPrompted={state.ffmpegSetupPrompted}
        isSearchingFFmpeg={state.isSearchingFFmpeg}
        isDownloadingFFmpeg={isDownloadingFFmpeg}
        isCheckingFFmpegUpdate={isCheckingFFmpegUpdate}
        showDownloadProgress={state.ffmpegSetupPrompted && !state.keepSetupCardOpen}
        downloadProgress={state.downloadProgress}
        downloadSteps={state.downloadSteps}
        foundFFMPEGPaths={state.foundFFMPEGPaths}
        isTestingFFmpeg={state.isTestingFFmpeg}
        ffmpegTestResult={state.ffmpegTestResult}
        isNetworkInput={isNetworkInput}
        tlsVerify={state.tlsVerify}
        dispatch={dispatch}
      />

      <CropControls
        useCrop={state.useCrop}
        previewCrop={state.previewCrop}
        cropString={state.cropString}
        selectedAspect={state.selectedAspect}
        videoDimensions={state.videoDimensions}
        dispatch={dispatch}
      />

      <ExportFooter
        outputDir={state.outputDir}
        command={state.command}
        showCommand={state.showCommand}
        progress={state.progress}
        progressLabel={state.progressLabel}
        dispatch={dispatch}
      />

      {state.showCommand && state.command && <CommandPanel command={state.command} />}

      {state.resultMessage && <ResultMessage resultMessage={state.resultMessage} />}

      <DebugPanel
        videoFrame={state.videoFrame}
        videoScale={state.videoScale}
        videoOffset={state.videoOffset}
        segments={state.segments}
        useCrop={state.useCrop}
        cropString={state.cropString}
        burnSubtitles={state.burnSubtitles}
        subtitleTrack={state.subtitleTrack}
        refreshKey={`${state.command ?? ''}|${state.inputFileUrl}`}
      />
    </div>
  );
};

export default App;
