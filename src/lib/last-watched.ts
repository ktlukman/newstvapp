/**
 * Remembers the channel the viewer last opened, so the home grid can restore
 * TV focus to that tile after returning from the player (including after
 * channel zapping inside the player).
 */
let lastWatchedChannelId: string | null = null;

export function getLastWatchedChannelId(): string | null {
  return lastWatchedChannelId;
}

export function setLastWatchedChannelId(channelId: string): void {
  lastWatchedChannelId = channelId;
}
