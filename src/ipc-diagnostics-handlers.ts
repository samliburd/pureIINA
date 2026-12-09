import { buildDiagnosticsSnapshot } from "./diagnostics-snapshot";
import { onSidebarMessage, postToSidebar } from "./plugin-ipc-bridge";
import { PluginWindowContext } from "./plugin-window-context";

/**
 * Registers the sidebar Debug panel handler: `request-diagnostics` answers with a read-only
 * `diagnostics` snapshot of versions, media details and export readiness.
 */
export function registerDiagnosticsHandlers(ctx: PluginWindowContext): void {
  onSidebarMessage("request-diagnostics", () => {
    if (ctx.isWindowClosing) return;
    postToSidebar("diagnostics", { diagnostics: buildDiagnosticsSnapshot(ctx) });
  });
}
