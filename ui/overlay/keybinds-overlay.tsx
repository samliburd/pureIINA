import "./keybinds-overlay.scss";
import React from "react";
import { PLUGIN_KEYBOARD_SHORTCUTS, formatShortcutForMac } from "../../src/keyboard-shortcuts";
import { postToBackend } from "../shared/webview-ipc";

const shortcutRows = Object.values(PLUGIN_KEYBOARD_SHORTCUTS);

/**
 * Lists the keyboard shortcuts over the video until the user clicks. IINA only passes on clicks
 * whose exact target has data-clickable, so the backdrop has no children and the text ignores the mouse.
 */
export const KeybindsOverlay: React.FC = () => (
    <>
        <div
            id="keybindsBackdrop"
            data-clickable="true"
            onMouseUp={() => postToBackend("close-keybinds-overlay", {})}
            onContextMenu={(event) => event.preventDefault()}
        ></div>
        <div className="keybinds-text">
            <div className="keybinds-content">
                <h1>pureIINA keybinds</h1>
                <p>Click anywhere to close</p>
                <dl>
                    {shortcutRows.map(({ title, keyBinding }) => (
                        <div className="keybinds-row" key={keyBinding}>
                            <dt>{formatShortcutForMac(keyBinding)}</dt>
                            <dd>{title.replace("…", "")}</dd>
                        </div>
                    ))}
                </dl>
            </div>
        </div>
    </>
);
