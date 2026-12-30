import { onSidebarMessage } from "./plugin-ipc-bridge";
import { openSidebarAndCloseStandaloneWindow, openStandaloneSidebarWindow } from "./standalone-window";

/** Registers the buttons that move the controls between the sidebar and the standalone window. */
export function registerSidebarViewHandlers(): void {
  onSidebarMessage("open-standalone-window", openStandaloneSidebarWindow);
  onSidebarMessage("open-sidebar", openSidebarAndCloseStandaloneWindow);
}
