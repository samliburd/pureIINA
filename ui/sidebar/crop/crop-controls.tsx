import React, { memo, type ChangeEvent, type FocusEvent } from 'react';
import { useThrottledSend } from '../../shared/use-throttled-send';
import { postToBackend } from '../../shared/webview-ipc';
import type { SidebarDispatch, VideoDimensions } from '../state/sidebar-state';

/** Preset ratios offered in the Aspect Ratio menu. */
const CROP_ASPECT_RATIOS = ['4:3', '5:4', '16:9', '16:10', '1:1', '3:2', '2.21:1', '2.35:1', '2.39:1'];

interface CropControlsProps {
  useCrop: boolean;
  previewCrop: boolean;
  cropString: string;
  selectedAspect: string;
  videoDimensions: VideoDimensions | null;
  dispatch: SidebarDispatch;
}

/**
 * Crop mode toggle and, while it is on, the W:H:X:Y field, offset sliders, aspect presets and
 * crop preview. Edits post `set-crop-string`; the backend's `crop-update` is authoritative.
 */
export const CropControls = memo(function CropControls(props: CropControlsProps) {
  const { useCrop, previewCrop, cropString, selectedAspect, videoDimensions, dispatch } = props;

  const cropParts = cropString.split(':');
  const cropW = parseInt(cropParts[0]) || 0;
  const cropH = parseInt(cropParts[1]) || 0;
  const cropX = parseInt(cropParts[2]) || 0;
  const cropY = parseInt(cropParts[3]) || 0;

  const isCropValid = cropParts.length === 4 && cropW > 0 && cropH > 0;
  const maxCropX = videoDimensions ? Math.max(0, videoDimensions.width - cropW) : 0;
  const maxCropY = videoDimensions ? Math.max(0, videoDimensions.height - cropH) : 0;

  const setCropString = (newCropString: string) => {
    dispatch({ type: 'update', changes: { cropString: newCropString } });
  };

  const handleToggleCrop = () => {
    postToBackend('toggle-crop', {});
    const nextUseCrop = !useCrop;
    dispatch({ type: 'update', changes: nextUseCrop ? { useCrop: true } : { useCrop: false, previewCrop: false } });
  };

  const handleTogglePreviewCrop = () => {
    postToBackend('toggle-preview-crop', {});
    dispatch({ type: 'update', changes: { previewCrop: !previewCrop } });
  };

  const postCropBox = (w: number, h: number, x: number, y: number) => {
    if (!videoDimensions) return;
    // Whole pixels inside the frame (the backend rejects anything else). The backend's
    // alignCropRectToEvenBounds does the even rounding and answers with crop-update.
    const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(value, max));
    const pixelX = clamp(Math.round(x), 0, videoDimensions.width - 1);
    const pixelY = clamp(Math.round(y), 0, videoDimensions.height - 1);
    const pixelW = clamp(Math.round(w), 1, videoDimensions.width - pixelX);
    const pixelH = clamp(Math.round(h), 1, videoDimensions.height - pixelY);
    const newCropString = `${pixelW}:${pixelH}:${pixelX}:${pixelY}`;
    setCropString(newCropString);
    postToBackend('set-crop-string', { cropString: newCropString });
  };

  /**
   * Resizes the crop to `targetRatio` (width / height). With `keepTopLeft` it grows from the
   * current box's top-left corner and stays inside the frame; otherwise it takes the largest
   * centred box of that ratio.
   */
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

  const setSelectedAspect = (aspect: string) => {
    dispatch({ type: 'update', changes: { selectedAspect: aspect } });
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
    dispatch({ type: 'update', changes: { cropString: '', selectedAspect: '', previewCrop: false } });
    postToBackend('reset-crop', {});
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
    postToBackend('set-crop-string', { cropString: e.target.value });
  };

  // Sliders fire on every step while dragging: update the field at once, throttle the messages.
  const sendSliderCropString = useThrottledSend((cropStringToSend: string) =>
    postToBackend('set-crop-string', { cropString: cropStringToSend }),
  );

  const handleSliderXChange = (e: ChangeEvent<HTMLInputElement>) => {
    const newCropString = `${cropW}:${cropH}:${e.target.value}:${cropY}`;
    setCropString(newCropString);
    sendSliderCropString(newCropString);
  };

  const handleSliderYChange = (e: ChangeEvent<HTMLInputElement>) => {
    const newCropString = `${cropW}:${cropH}:${cropX}:${e.target.value}`;
    setCropString(newCropString);
    sendSliderCropString(newCropString);
  };

  return (
    <>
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
              step="2"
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
              step="2"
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
          {CROP_ASPECT_RATIOS.map((ratio) => (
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
    </>
  );
});
