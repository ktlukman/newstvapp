export type YoutubePlayerHandle = {
  play: () => void;
  pause: () => void;
};

export type YoutubePlayerProps = {
  /** Current live stream video id resolved for the channel. */
  videoId: string;
  /** Fired when the YouTube player is created and ready to receive commands. */
  onReady: () => void;
  /** Fired with the raw YouTube player state (-1, 0, 1, 2, 3, 5). */
  onStateChange: (state: number) => void;
  /** Fired with the YouTube IFrame API error code. */
  onError: (code: number) => void;
  /** Fired when the player cannot be loaded or the process dies. */
  onFatalError: (message: string) => void;
};
