import { useEffect } from 'react';
import { onBackendMessage, postToBackend } from '../../shared/webview-ipc';
import type { SidebarDispatch } from './sidebar-state';

/**
 * Feeds every backend message into the sidebar reducer, then asks for the full state
 * (`request-sync`) on mount and again whenever the sidebar is focused or becomes visible.
 * Also reports when the page is shown or hidden (`sidebar-page-visibility`).
 */
export function useBackendSync(dispatch: SidebarDispatch): void {
  useEffect(() => {
    onBackendMessage('sidebar-page-view', (data) => dispatch({ type: 'sidebar-page-view', data }));
    onBackendMessage('segments-update', (data) => dispatch({ type: 'segments-update', data }));
    onBackendMessage('sync-state', (data) => dispatch({ type: 'sync-state', data }));
    onBackendMessage('ffmpeg-path-update', (data) => dispatch({ type: 'ffmpeg-path-update', data }));
    onBackendMessage('subtitle-burn-support', (data) => dispatch({ type: 'subtitle-burn-support', data }));
    onBackendMessage('crop-update', (data) => dispatch({ type: 'crop-update', data }));
    onBackendMessage('command-result', (data) => dispatch({ type: 'command-result', data }));
    onBackendMessage('ffmpeg-progress', (data) => dispatch({ type: 'ffmpeg-progress', data }));
    onBackendMessage('ffmpeg-result', (data) => dispatch({ type: 'ffmpeg-result', data }));
    onBackendMessage('video-update', (data) => dispatch({ type: 'video-update', data }));
    onBackendMessage('ffmpeg-paths-found', (data) => dispatch({ type: 'ffmpeg-paths-found', data }));
    onBackendMessage('ffmpeg-download-progress', (data) => dispatch({ type: 'ffmpeg-download-progress', data }));
    onBackendMessage('ffmpeg-test-result', (data) => dispatch({ type: 'ffmpeg-test-result', data }));

    postToBackend('request-sync', {});
    if (!document.hidden) postToBackend('sidebar-page-visibility', { visible: true });

    const syncOnFocus = () => {
      if (!document.hidden) {
        postToBackend('request-sync', {});
      }
    };
    const handleVisibilityChange = () => {
      postToBackend('sidebar-page-visibility', { visible: !document.hidden });
      syncOnFocus();
    };
    window.addEventListener('focus', syncOnFocus);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      window.removeEventListener('focus', syncOnFocus);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [dispatch]);
}
