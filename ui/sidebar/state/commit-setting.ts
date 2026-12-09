import type { SidebarToBackendMessages } from '../../../src/types';
import { postToBackend, type WebviewToBackendMessages } from '../../shared/webview-ipc';
import type { SidebarDispatch, SidebarState } from './sidebar-state';

/**
 * Applies an export setting to the sidebar state at once and tells the backend to save it.
 * The payload's keys must be `SidebarState` fields, so one object feeds both sides:
 * `commitSetting(dispatch, 'set-codec', { codec })`. The backend validates it and the
 * next `sync-state` corrects the sidebar if it refused.
 */
export function commitSetting<Channel extends keyof SidebarToBackendMessages>(
  dispatch: SidebarDispatch,
  channel: Channel,
  payload: SidebarToBackendMessages[Channel] & Partial<SidebarState>,
): void {
  const changes: Partial<SidebarState> = payload;
  dispatch({ type: 'update', changes });
  // TypeScript can't show that a sidebar channel's payload is also the webview map's payload for
  // the same channel (the maps are merged), though it is by construction.
  postToBackend(channel, payload as WebviewToBackendMessages[Channel]);
}
