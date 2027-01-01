import { onSidebarMessage } from "./plugin-ipc-bridge";
import {
  openSidebarAndCloseStandaloneWindow,
  openStandaloneSidebarWindow,
  updateSidebarOpenState,
} from "./standalone-window";

/** Registers the buttons that move the controls between the sidebar and the standalone window, and tracks whether the sidebar is open. */
export function registerSidebarViewHandlers(): void {
  onSidebarMessage("open-standalone-window", openStandaloneSidebarWindow);
  onSidebarMessage("open-sidebar", openSidebarAndCloseStandaloneWindow);
  onSidebarMessage("sidebar-page-visibility", (data, view) => {
    if (view === "sidebar" && typeof data?.visible === "boolean") updateSidebarOpenState(data.visible);
  });
}
