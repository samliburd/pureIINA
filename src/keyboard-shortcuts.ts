/**
 * pureIINA's keyboard shortcuts (keybinds): the only place keys are defined. The plugin menu binds
 * them and the keybinds overlay lists them, so this module must stay free of the `iina` global.
 * Keys use mpv's format in the order IINA normalises to (Ctrl, Alt, Shift, Meta); an uppercase
 * letter means Shift. IINA drops a key that the user's own key profile already uses.
 */
export const PLUGIN_KEYBOARD_SHORTCUTS = {
  toggleSidebar: { title: "Toggle pureIINA Sidebar", keyBinding: "Alt+Meta+p" },
  toggleStandaloneWindow: { title: "Toggle pureIINA Window", keyBinding: "Alt+Meta+P" },
  setStart: { title: "Set Start", keyBinding: "Alt+Meta+s" },
  setEnd: { title: "Set End", keyBinding: "Alt+Meta+e" },
  skipToStart: { title: "Skip to Start", keyBinding: "Alt+Meta+S" },
  skipToEnd: { title: "Skip to End", keyBinding: "Alt+Meta+E" },
  toggleCropMode: { title: "Toggle Crop Mode", keyBinding: "Alt+Meta+c" },
  togglePreviewLoop: { title: "Toggle Preview Loop", keyBinding: "Alt+Meta+l" },
  setOutputDir: { title: "Set Output Folder…", keyBinding: "Alt+Meta+f" },
  showKeybinds: { title: "Show Keybinds", keyBinding: "Alt+Meta+k" },
} as const;

/** Formats an mpv key binding as macOS shows it in menus, e.g. "Alt+Meta+P" becomes "⌥⇧⌘P". */
export function formatShortcutForMac(keyBinding: string): string {
  const parts = keyBinding.split("+");
  const key = parts[parts.length - 1];
  const has = (modifier: string) => parts.indexOf(modifier) !== -1;
  const isShifted = has("Shift") || key !== key.toLowerCase();
  return `${has("Ctrl") ? "⌃" : ""}${has("Alt") ? "⌥" : ""}${isShifted ? "⇧" : ""}${has("Meta") ? "⌘" : ""}${key.toUpperCase()}`;
}
