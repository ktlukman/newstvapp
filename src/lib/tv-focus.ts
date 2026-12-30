/**
 * Asks a native view to take TV focus using React Native TV's imperative
 * `requestTVFocus` command (exposed on View/Pressable refs).
 *
 * Unlike the `hasTVPreferredFocus` prop, this safely defers the request until
 * the view is attached to the window on both Android TV and tvOS.
 */
export function requestTvFocus(instance: unknown): void {
  const target = instance as { requestTVFocus?: () => void } | null | undefined;
  target?.requestTVFocus?.();
}
