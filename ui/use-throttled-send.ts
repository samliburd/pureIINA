import { useEffect, useRef } from 'react';

/** How often a throttled control may message the backend while it is being dragged. */
export const THROTTLED_SEND_INTERVAL_MS = 50;

/**
 * Returns a function that sends at most once every `THROTTLED_SEND_INTERVAL_MS`, always with the
 * latest value it was given, so the final value of a drag is never dropped. Use it for controls
 * that fire on every step, like range sliders. Uses a timer rather than `requestAnimationFrame`,
 * which doesn't fire while the webview is hidden or off-screen.
 */
export function useThrottledSend<T>(send: (value: T) => void): (value: T) => void {
  const sendRef = useRef(send);
  useEffect(() => {
    sendRef.current = send;
  }, [send]);
  const pendingRef = useRef<{ value: T } | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Send whatever is still pending if the component unmounts mid-drag.
  useEffect(
    () => () => {
      if (timerRef.current !== null) clearTimeout(timerRef.current);
      const pending = pendingRef.current;
      pendingRef.current = null;
      if (pending) sendRef.current(pending.value);
    },
    [],
  );

  return (value: T) => {
    pendingRef.current = { value };
    if (timerRef.current !== null) return;
    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      const pending = pendingRef.current;
      pendingRef.current = null;
      if (pending) sendRef.current(pending.value);
    }, THROTTLED_SEND_INTERVAL_MS);
  };
}
