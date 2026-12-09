import type {
  BackendToOverlayMessages,
  BackendToSidebarMessages,
  OverlayToBackendMessages,
  SidebarToBackendMessages,
} from '../../src/types';

export type WebviewToBackendMessages = SidebarToBackendMessages & OverlayToBackendMessages;
type BackendToWebviewMessages = BackendToSidebarMessages & BackendToOverlayMessages;

/**
 * Sends a typed message from a webview (sidebar or overlay) to the plugin backend.
 * Does nothing outside IINA, where the `window.iina` bridge doesn't exist.
 */
export function postToBackend<Channel extends keyof WebviewToBackendMessages>(
  name: Channel,
  data: WebviewToBackendMessages[Channel],
): void {
  window.iina?.postMessage(name, data);
}

/**
 * Listens for a typed message from the plugin backend. IINA keeps one handler per channel,
 * so registering a channel again replaces its handler. Does nothing outside IINA.
 */
export function onBackendMessage<Channel extends keyof BackendToWebviewMessages>(
  name: Channel,
  handler: (data: BackendToWebviewMessages[Channel]) => void,
): void {
  window.iina?.onMessage(name, handler);
}
