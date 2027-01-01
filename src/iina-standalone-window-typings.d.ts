/** IINA API members that exist at runtime but are missing from the published iina-plugin-definition types. */
declare namespace IINA {
  namespace API {
    interface StandaloneWindow {
      /** Whether the standalone window is on screen (false while closed or minimised). */
      isOpen(): boolean;
    }
  }
}
