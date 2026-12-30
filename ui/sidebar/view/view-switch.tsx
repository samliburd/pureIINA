import React, { memo } from 'react';
import type { SidebarPageView } from '../../../src/types';
import { postToBackend } from '../../shared/webview-ipc';

interface ViewSwitchProps {
  view: SidebarPageView | null;
}

/** Button that moves the controls between the sidebar and the standalone window. Hidden until the backend says which this is. */
export const ViewSwitch = memo(function ViewSwitch({ view }: ViewSwitchProps) {
  if (view === null) return null;
  const inSidebar = view === 'sidebar';

  return (
    <div className="view-switch">
      <button
        type="button"
        className="action-btn"
        aria-describedby="view-switch-help"
        onClick={() => postToBackend(inSidebar ? 'open-standalone-window' : 'open-sidebar', {})}
      >
        {inSidebar ? 'Open standalone window' : 'Open sidebar'}
      </button>
      <p id="view-switch-help" className="view-switch-help">
        {inSidebar
          ? 'Moves these controls off the video, which can make it easier to get the right crop.'
          : 'Moves these controls back into the player and closes this window.'}
      </p>
    </div>
  );
});
