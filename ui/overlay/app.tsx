import React, { useState, useEffect, useRef } from "react";
import { IPCUpdateMessage, IPCCropUpdateMessage } from "../../src/types";
import { keepIfUnchanged } from "../shared/keep-if-unchanged";
import { onBackendMessage, postToBackend } from "../shared/webview-ipc";
import { KeybindsOverlay } from "./keybinds-overlay";

const App: React.FC = () => {
    const [videoFrame, setVideoFrame] = useState<{ x: number; y: number; width: number; height: number } | null>(null);
    const [videoDimensions, setVideoDimensions] = useState<{ width: number; height: number }>({ width: 0, height: 0 });
    const [videoScale, setVideoScale] = useState<number>(1);
    const [offsetX, setOffsetX] = useState<number>(0);
    const [offsetY, setOffsetY] = useState<number>(0);
    const [showHud, setShowHud] = useState<boolean>(false);
    const [previewCrop, setPreviewCrop] = useState<boolean>(false);
    const [cropBox, setCropBox] = useState<{ width: number; height: number; x: number; y: number } | null>(null);

    const [showKeybinds, setShowKeybinds] = useState<boolean>(false);

    const dragStartRef = useRef<{ x: number; y: number } | null>(null);
    const [draftBox, setDraftBox] = useState<{ width: number; height: number; x: number; y: number } | null>(null);

    /** Removes the window listeners of a drag in progress (set while the mouse button is down). */
    const stopDragRef = useRef<(() => void) | null>(null);
    useEffect(() => () => stopDragRef.current?.(), []);

    useEffect(() => {
        onBackendMessage("video-update", (data: IPCUpdateMessage) => {
            // Window moves and resizes repeat this message: keep unchanged objects (no re-render).
            const frame = data.videoFrame;
            if (frame) setVideoFrame((previous) => keepIfUnchanged(previous, frame));
            if (data.scale !== undefined) setVideoScale(data.scale);
            if (data.offsetX !== undefined) setOffsetX(data.offsetX);
            if (data.offsetY !== undefined) setOffsetY(data.offsetY);
            if (data.showHud !== undefined) setShowHud(data.showHud);
            if (data.previewCrop !== undefined) setPreviewCrop(data.previewCrop);
            if (data.videoWidth && data.videoHeight) {
                const dimensions = { width: data.videoWidth, height: data.videoHeight };
                setVideoDimensions((previous) => keepIfUnchanged(previous, dimensions));
            }
        });

        onBackendMessage("crop-update", (data: IPCCropUpdateMessage) => {
            setCropBox(data.cropBox);
        });

        onBackendMessage("keybinds-overlay-update", (data) => setShowKeybinds(data.visible));

        postToBackend("overlay-ready", {});
    }, []);

    const safeScale = videoScale || 1;
    const displayWidth = videoDimensions.width / safeScale;
    const displayHeight = videoDimensions.height / safeScale;

    const toVideoBox = (
        start: { x: number; y: number },
        current: { x: number; y: number }
    ): { x: number; y: number; width: number; height: number } => {
        // Both corners in whole video pixels, clamped to the frame, so the box always fits.
        // Even rounding is left to the backend (alignCropRectToEvenBounds), which answers with crop-update.
        const toVideoX = (clientX: number) =>
            Math.round(Math.max(0, Math.min(videoDimensions.width, (clientX - offsetX) * safeScale)));
        const toVideoY = (clientY: number) =>
            Math.round(Math.max(0, Math.min(videoDimensions.height, (clientY - offsetY) * safeScale)));

        const x1 = toVideoX(start.x);
        const y1 = toVideoY(start.y);
        const x2 = toVideoX(current.x);
        const y2 = toVideoY(current.y);

        return { x: Math.min(x1, x2), y: Math.min(y1, y2), width: Math.abs(x2 - x1), height: Math.abs(y2 - y1) };
    };

    const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
        if (e.button !== 0 || videoDimensions.width === 0 || videoDimensions.height === 0) return;
        e.preventDefault();
        const start = { x: e.clientX, y: e.clientY };
        dragStartRef.current = start;
        setDraftBox({ x: 0, y: 0, width: 0, height: 0 });

        const onMouseMove = (moveEvent: MouseEvent) => {
            if (!dragStartRef.current) return;
            const nextBox = toVideoBox(dragStartRef.current, { x: moveEvent.clientX, y: moveEvent.clientY });
            setDraftBox(nextBox);
        };

        const stopDrag = () => {
            window.removeEventListener("mousemove", onMouseMove);
            window.removeEventListener("mouseup", onMouseUp);
            stopDragRef.current = null;
        };

        const onMouseUp = (upEvent: MouseEvent) => {
            stopDrag();
            if (!dragStartRef.current) return;
            const finalBox = toVideoBox(dragStartRef.current, { x: upEvent.clientX, y: upEvent.clientY });
            dragStartRef.current = null;
            setDraftBox(null);

            if (finalBox.width >= 4 && finalBox.height >= 4) {
                setCropBox(finalBox);
                postToBackend("set-crop-string", {
                    cropString: `${finalBox.width}:${finalBox.height}:${finalBox.x}:${finalBox.y}`,
                });
            }
        };

        stopDragRef.current?.();
        window.addEventListener("mousemove", onMouseMove);
        window.addEventListener("mouseup", onMouseUp);
        stopDragRef.current = stopDrag;
    };

    const activeBox = draftBox && draftBox.width > 0 && draftBox.height > 0 ? draftBox : cropBox;

    const getBoxStyles = (): React.CSSProperties => {
        if (!activeBox || activeBox.width === 0 || activeBox.height === 0 || !videoFrame) {
            return { display: "none" };
        }

        // Scale cropBox to display points and offset by letterbox/pillarbox margins
        const left = offsetX + (activeBox.x / safeScale);
        const top = offsetY + (activeBox.y / safeScale);
        const width = activeBox.width / safeScale;
        const height = activeBox.height / safeScale;

        return {
            left: `${left}px`,
            top: `${top}px`,
            width: `${width}px`,
            height: `${height}px`,
            position: "absolute" as const,
            border: previewCrop ? "1px dashed rgba(255, 64, 129, 0.5)" : "2px solid #ff4081",
            backgroundColor: previewCrop ? "transparent" : "rgba(255, 64, 129, 0.2)",
            pointerEvents: "none",
            boxSizing: "border-box",
            zIndex: 9999,
        };
    };

    const renderPreviewMasks = () => {
        if (!previewCrop || !showHud || !activeBox || activeBox.width <= 0 || activeBox.height <= 0 || displayWidth <= 0 || displayHeight <= 0) {
            return null;
        }

        const boxLeft = offsetX + activeBox.x / safeScale;
        const boxTop = offsetY + activeBox.y / safeScale;
        const boxW = activeBox.width / safeScale;
        const boxH = activeBox.height / safeScale;

        const maskBase: React.CSSProperties = {
            position: "absolute",
            backgroundColor: "#000",
            pointerEvents: "none",
            zIndex: 9997,
        };

        return (
            <>
                <div style={{ ...maskBase, left: `${offsetX}px`, top: `${offsetY}px`, width: `${displayWidth}px`, height: `${Math.max(0, boxTop - offsetY)}px` }} />
                <div style={{ ...maskBase, left: `${offsetX}px`, top: `${boxTop + boxH}px`, width: `${displayWidth}px`, height: `${Math.max(0, offsetY + displayHeight - (boxTop + boxH))}px` }} />
                <div style={{ ...maskBase, left: `${offsetX}px`, top: `${boxTop}px`, width: `${Math.max(0, boxLeft - offsetX)}px`, height: `${boxH}px` }} />
                <div style={{ ...maskBase, left: `${boxLeft + boxW}px`, top: `${boxTop}px`, width: `${Math.max(0, offsetX + displayWidth - (boxLeft + boxW))}px`, height: `${boxH}px` }} />
            </>
        );
    };

    const drawSurfaceStyle: React.CSSProperties =
        showHud && displayWidth > 0 && displayHeight > 0
            ? {
                  position: "absolute",
                  left: `${offsetX}px`,
                  top: `${offsetY}px`,
                  width: `${displayWidth}px`,
                  height: `${displayHeight}px`,
                  pointerEvents: "auto",
                  cursor: "crosshair",
                  zIndex: 9998,
              }
            : { display: "none" };

    return (
        <div>
            {renderPreviewMasks()}
            <div id="drawSurface" data-clickable="true" style={drawSurfaceStyle} onMouseDown={handleMouseDown}></div>
            <div id="cropBox" style={getBoxStyles()}></div>
            {showKeybinds ? <KeybindsOverlay /> : null}
        </div>
    );
};

export default App;
