import { loadSidebarPageInStandaloneWindow } from "./plugin-ipc-bridge";

const { core, sidebar, standaloneWindow } = iina;

/** IINA's default sidebar width. */
const STANDALONE_WINDOW_WIDTH = 360;
const STANDALONE_WINDOW_MIN_HEIGHT = 500;

let hasOpenedStandaloneWindow = false;

/** Sizes the standalone window like the sidebar and puts it beside the player, or over its left edge when there's no room. */
function placeStandaloneWindowBesidePlayer(): void {
  const player = core.window.frame;
  if (!player) return;
  const screen = core.window.screens?.find((candidate) => candidate.current)?.frame;
  const width = STANDALONE_WINDOW_WIDTH;
  const height = Math.max(player.height, STANDALONE_WINDOW_MIN_HEIGHT);

  let x = player.x;
  if (screen && player.x - width >= screen.x) {
    x = player.x - width;
  } else if (screen && player.x + player.width + width <= screen.x + screen.width) {
    x = player.x + player.width;
  }
  // macOS measures y from the bottom, so this lines up the top edges.
  const y = player.y + player.height - height;
  standaloneWindow.setFrame(width, height, x, screen ? Math.max(y, screen.y) : y);
}

/** Opens the sidebar's controls in a standalone window and hides the sidebar. Reopening keeps the size and position the user chose. */
export function openStandaloneSidebarWindow(): void {
  if (loadSidebarPageInStandaloneWindow()) {
    standaloneWindow.setProperty({ title: "Controls" });
    placeStandaloneWindowBesidePlayer();
  }
  hasOpenedStandaloneWindow = true;
  standaloneWindow.open();
  sidebar.hide();
}

/** Shows the sidebar and closes the standalone window. */
export function openSidebarAndCloseStandaloneWindow(): void {
  sidebar.show();
  closeStandaloneSidebarWindow();
}

/** Closes the standalone window with its player. IINA's close() would create the window if it had never been opened. */
export function closeStandaloneSidebarWindow(): void {
  if (hasOpenedStandaloneWindow) standaloneWindow.close();
}
