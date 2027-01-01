import { chooseOutputDirForWindow } from "./ipc-export-settings-handlers";
import { handleSetTrimPoint } from "./ipc-playback-crop-handlers";
import { PLUGIN_KEYBOARD_SHORTCUTS } from "./keyboard-shortcuts";
import {
  PluginWindowContext,
  broadcastClipboardCommand,
  broadcastVideoState,
  postSidebarSyncState,
  setKeybindsOverlayVisible,
} from "./plugin-window-context";
import { toggleSidebar, toggleStandaloneSidebarWindow } from "./standalone-window";

const { menu } = iina;

/**
 * Adds the plugin menu items with their keyboard shortcuts, and installs ctx.syncCropMenuItem to
 * keep the crop tick in sync.
 */
export function registerPluginMenuItems(ctx: PluginWindowContext): void {
  const { appState, videoProcessor } = ctx;
  const shortcuts = PLUGIN_KEYBOARD_SHORTCUTS;

  const addShortcutItem = (shortcut: { title: string; keyBinding: string }, action: () => void) => {
    menu.addItem(menu.item(shortcut.title, action, { keyBinding: shortcut.keyBinding }));
  };

  addShortcutItem(shortcuts.toggleSidebar, toggleSidebar);
  addShortcutItem(shortcuts.toggleStandaloneWindow, toggleStandaloneSidebarWindow);

  let lastCropMenuSelected = appState.useCrop;
  const cropMenuItem = menu.item(
    shortcuts.toggleCropMode.title,
    () => {
      videoProcessor.toggleCrop();
      ctx.syncCropMenuItem();
      broadcastVideoState(ctx);
      broadcastClipboardCommand(ctx);
      postSidebarSyncState(ctx);
    },
    { selected: appState.useCrop, keyBinding: shortcuts.toggleCropMode.keyBinding },
  );
  menu.addItem(cropMenuItem);

  addShortcutItem(shortcuts.showKeybinds, () => setKeybindsOverlayVisible(ctx, !appState.showKeybindsOverlay));
  addShortcutItem(shortcuts.setOutputDir, () => chooseOutputDirForWindow(ctx));

  // IINA shows a plugin's first five items and puts the rest under More…
  addShortcutItem(shortcuts.setStart, () => handleSetTrimPoint(ctx, "start"));
  addShortcutItem(shortcuts.setEnd, () => handleSetTrimPoint(ctx, "end"));
  addShortcutItem(shortcuts.skipToStart, () => videoProcessor.seekToTrimPoint("start"));
  addShortcutItem(shortcuts.skipToEnd, () => videoProcessor.seekToTrimPoint("end"));
  addShortcutItem(shortcuts.togglePreviewLoop, () => {
    videoProcessor.togglePreviewLoop();
    broadcastVideoState(ctx);
  });

  ctx.syncCropMenuItem = () => {
    if (ctx.isWindowClosing || lastCropMenuSelected === appState.useCrop) {
      return;
    }
    lastCropMenuSelected = appState.useCrop;
    cropMenuItem.selected = appState.useCrop;
    menu.forceUpdate();
  };
}
