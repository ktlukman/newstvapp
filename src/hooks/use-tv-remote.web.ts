import type { TvRemoteHandler } from './use-tv-remote';

/** Web has no TV remote hardware events; this is a no-op. */
export function useTvRemote(enabled: boolean, handler: TvRemoteHandler): void {
  void enabled;
  void handler;
}
