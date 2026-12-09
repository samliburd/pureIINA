import {
  BackendToOverlayMessages,
  BackendToSidebarMessages,
  OverlayToBackendMessages,
  SidebarToBackendMessages,
} from "./types";

const { sidebar, overlay } = iina;

/**
 * Typed IPC bridge between the plugin backend and its webviews. Channel names and payload
 * types come from the channel maps in src/types.ts, so an unknown channel or a payload of the
 * wrong shape fails the TypeScript build instead of being silently dropped at runtime.
 */

/** Sends a message to the sidebar webview on a channel declared in BackendToSidebarMessages. */
export function postToSidebar<Channel extends keyof BackendToSidebarMessages>(
  channel: Channel,
  payload: BackendToSidebarMessages[Channel],
): void {
  sidebar.postMessage(channel, payload);
}

/** Handles a message from the sidebar webview on a channel declared in SidebarToBackendMessages. */
export function onSidebarMessage<Channel extends keyof SidebarToBackendMessages>(
  channel: Channel,
  handler: (payload: SidebarToBackendMessages[Channel]) => void | Promise<void>,
): void {
  sidebar.onMessage(channel, handler);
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
