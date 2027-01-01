import {
  BackendToOverlayMessages,
  BackendToSidebarMessages,
  IPCSyncStateMessage,
  OverlayToBackendMessages,
  SidebarPageView,
  SidebarToBackendMessages,
} from "./types";

const { sidebar, overlay, standaloneWindow } = iina;

/**
 * Typed IPC bridge between the plugin backend and its webviews. Channel names and payload
 * types come from the channel maps in src/types.ts, so an unknown channel or a payload of the
 * wrong shape fails the TypeScript build instead of being silently dropped at runtime.
 */

/** The sidebar page runs in the sidebar tab and, once opened, in the standalone window too. */
export const SIDEBAR_PAGE_PATH = "dist/ui/sidebar/index.html";

type SidebarMessageHandler = (payload: unknown, view: SidebarPageView) => void | Promise<void>;

/** Handlers by channel, kept so the standalone window can be given the same ones when it loads. */
const sidebarMessageHandlers = new Map<string, SidebarMessageHandler>();
let isStandaloneWindowLoaded = false;
let buildSyncStateForOtherView: (() => IPCSyncStateMessage) | null = null;

/**
 * Runs the handler for a message. A `request-sync` also tells the page which view it is; any other
 * message syncs the other view, because each view applies its own edits locally first.
 */
function handleSidebarPageMessage(view: SidebarPageView, channel: string, payload: unknown): void {
  void sidebarMessageHandlers.get(channel)?.(payload, view);
  if (channel === "request-sync") {
    const requestingView = view === "sidebar" ? sidebar : standaloneWindow;
    requestingView.postMessage("sidebar-page-view", { view });
    return;
  }
  if (!isStandaloneWindowLoaded || !buildSyncStateForOtherView) return;
  const otherView = view === "sidebar" ? standaloneWindow : sidebar;
  otherView.postMessage("sync-state", buildSyncStateForOtherView());
}

/** Sets how the state snapshot is built that keeps the sidebar and standalone window showing the same settings. */
export function setSidebarViewSyncBuilder(build: () => IPCSyncStateMessage): void {
  buildSyncStateForOtherView = build;
}

/**
 * Loads the sidebar page into the standalone window on first use, with the sidebar's message
 * handlers. Returns false when it was already loaded. IINA's loadFile clears the window's
 * listeners, so handlers are registered after it.
 */
export function loadSidebarPageInStandaloneWindow(): boolean {
  if (isStandaloneWindowLoaded) return false;
  standaloneWindow.loadFile(SIDEBAR_PAGE_PATH);
  isStandaloneWindowLoaded = true;
  sidebarMessageHandlers.forEach((_handler, channel) => {
    standaloneWindow.onMessage(channel, (payload: unknown) =>
      handleSidebarPageMessage("standaloneWindow", channel, payload),
    );
  });
  return true;
}

/** Sends a message to the sidebar page (sidebar and standalone window) on a channel declared in BackendToSidebarMessages. */
export function postToSidebar<Channel extends keyof BackendToSidebarMessages>(
  channel: Channel,
  payload: BackendToSidebarMessages[Channel],
): void {
  sidebar.postMessage(channel, payload);
  if (isStandaloneWindowLoaded) standaloneWindow.postMessage(channel, payload);
}

/**
 * Handles a message from the sidebar page (sidebar or standalone window) on a channel declared
 * in SidebarToBackendMessages. Register at window load, before the standalone window can open.
 */
export function onSidebarMessage<Channel extends keyof SidebarToBackendMessages>(
  channel: Channel,
  handler: (payload: SidebarToBackendMessages[Channel], view: SidebarPageView) => void | Promise<void>,
): void {
  sidebarMessageHandlers.set(channel, handler as SidebarMessageHandler);
  sidebar.onMessage(channel, (payload: unknown) => handleSidebarPageMessage("sidebar", channel, payload));
}

/** Sends a message to the overlay webview on a channel declared in BackendToOverlayMessages. */
export function postToOverlay<Channel extends keyof BackendToOverlayMessages>(
  channel: Channel,
  payload: BackendToOverlayMessages[Channel],
): void {
  overlay.postMessage(channel, payload);
}

/**
 * Handles a message from the overlay webview on a channel declared in OverlayToBackendMessages.
 * Must be called inside the `iina.plugin-overlay-loaded` event (see AGENTS.md).
 */
export function onOverlayMessage<Channel extends keyof OverlayToBackendMessages>(
  channel: Channel,
  handler: (payload: OverlayToBackendMessages[Channel]) => void | Promise<void>,
): void {
  overlay.onMessage(channel, handler);
}
