import type {
  BackendToOverlayMessages,
  BackendToSidebarMessages,
  OverlayToBackendMessages,
  SidebarToBackendMessages,
} from "../src/types";

/** Every channel a webview may send to the backend (sidebar and overlay share this global). */
type WebviewToBackendMessages = SidebarToBackendMessages & OverlayToBackendMessages;
/** Every channel the backend may send to a webview. */
type BackendToWebviewMessages = BackendToSidebarMessages & BackendToOverlayMessages;

declare global {
  interface Window {
    /** IINA's webview IPC bridge, typed by the channel maps in src/types.ts. */
    iina: {
      postMessage<Channel extends keyof WebviewToBackendMessages>(
        name: Channel,
        data: WebviewToBackendMessages[Channel],
      ): void;
      onMessage<Channel extends keyof BackendToWebviewMessages>(
        name: Channel,
        callback: (data: BackendToWebviewMessages[Channel]) => void,
      ): void;
    };
  }
}
export {};
