import { useCallback } from 'react';
import { Platform, useTVEventHandler } from 'react-native';
import type { TVRemoteEvent } from 'react-native';

export type TvRemoteHandler = (eventType: string) => void;

/**
 * Listens for hardware TV remote buttons on Android TV and Apple TV.
 *
 * - Does nothing on phones/tablets/web.
 * - Only reports key-up events (`eventKeyAction === 1` on both Android TV and
 *   tvOS) so a single press never triggers the handler twice.
 * - Ignores long-press event types (`longSelect`, `longUp`, ...) to keep
 *   navigation predictable.
 */
export function useTvRemote(enabled: boolean, handler: TvRemoteHandler): void {
  const onEvent = useCallback(
    (event: TVRemoteEvent) => {
      if (!enabled || !Platform.isTV) {
        return;
      }
      if (event.eventKeyAction !== 1) {
        return;
      }
      const type = event.eventType;
      if (!type || type.startsWith('long')) {
        return;
      }
      handler(type);
    },
    [enabled, handler]
  );

  useTVEventHandler(onEvent);
}
