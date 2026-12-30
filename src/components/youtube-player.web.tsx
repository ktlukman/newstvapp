import { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef } from 'react';
import { StyleSheet, View } from 'react-native';

import { buildEmbedRequestUrl, isValidVideoId } from '@/lib/youtube';

import type { YoutubePlayerHandle, YoutubePlayerProps } from './youtube-player.types';

const YOUTUBE_ORIGIN = 'https://www.youtube.com';
const IFRAME_ID = 'newstv-youtube-player';

function getWebOrigin(): string {
  if (typeof window !== 'undefined' && window.location?.origin) {
    return window.location.origin;
  }
  return 'https://localhost';
}

/**
 * Web fallback player: an iframe pointing at YouTube's embed URL. Native
 * builds use the WebView-based implementation in `youtube-player.tsx`.
 */
const YoutubePlayer = forwardRef<YoutubePlayerHandle, YoutubePlayerProps>(function YoutubePlayer(
  { videoId, onReady, onStateChange, onError },
  ref
) {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const readyRef = useRef(false);
  const pendingCommandsRef = useRef<string[]>([]);
  const origin = getWebOrigin();
  const frameKey = videoId;
  const src = useMemo(
    () => (isValidVideoId(videoId) ? buildEmbedRequestUrl(videoId, origin) : null),
    [origin, videoId]
  );

  const postToFrame = useCallback((payload: Record<string, unknown>) => {
    const frame = iframeRef.current;
    if (!frame?.contentWindow) {
      return false;
    }
    frame.contentWindow.postMessage(JSON.stringify(payload), YOUTUBE_ORIGIN);
    return true;
  }, []);

  const postCommand = useCallback(
    (func: string) => {
      const sent = postToFrame({ event: 'command', func, args: [] });
      if (!sent) {
        pendingCommandsRef.current.push(func);
      }
    },
    [postToFrame]
  );

  useImperativeHandle(
    ref,
    () => ({
      play: () => postCommand('playVideo'),
      pause: () => postCommand('pauseVideo'),
    }),
    [postCommand]
  );

  useEffect(() => {
    readyRef.current = false;
    pendingCommandsRef.current = [];
  }, [frameKey]);

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      const frame = iframeRef.current;
      if (event.origin !== YOUTUBE_ORIGIN || !frame || event.source !== frame.contentWindow) {
        return;
      }

      let data: unknown;
      try {
        data = typeof event.data === 'string' ? JSON.parse(event.data) : event.data;
      } catch {
        return;
      }
      if (!data || typeof data !== 'object') {
        return;
      }

      const message = data as { event?: unknown; info?: unknown };
      const info =
        message.info && typeof message.info === 'object'
          ? (message.info as { playerState?: unknown })
          : null;

      const markReady = () => {
        if (!readyRef.current) {
          readyRef.current = true;
          onReady();
        }
      };

      if (message.event === 'onReady') {
        markReady();
        return;
      }

      if (message.event === 'infoDelivery') {
        markReady();
        if (info && typeof info.playerState === 'number') {
          onStateChange(info.playerState);
        }
        return;
      }

      if (message.event === 'onStateChange') {
        markReady();
        if (typeof message.info === 'number') {
          onStateChange(message.info);
        }
        return;
      }

      if (message.event === 'onError') {
        const code =
          typeof message.info === 'number'
            ? message.info
            : typeof (message.info as { code?: unknown } | null)?.code === 'number'
              ? ((message.info as { code: number }).code)
              : -1;
        onError(code);
      }
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [onError, onReady, onStateChange]);

  const handleLoad = useCallback(() => {
    postToFrame({ event: 'listening', id: IFRAME_ID, channel: 'widget' });
    const pending = pendingCommandsRef.current;
    pendingCommandsRef.current = [];
    for (const func of pending) {
      postToFrame({ event: 'command', func, args: [] });
    }
    if (!readyRef.current) {
      readyRef.current = true;
      onReady();
    }
  }, [onReady, postToFrame]);

  return (
    <View style={styles.container}>
      {src ? (
        <iframe
          key={frameKey}
          ref={iframeRef}
          id={IFRAME_ID}
          title="Live news stream"
          src={src}
          onLoad={handleLoad}
          allow="autoplay; encrypted-media; picture-in-picture"
          allowFullScreen
          style={iframeStyle}
        />
      ) : null}
    </View>
  );
});

export default YoutubePlayer;
export type { YoutubePlayerHandle, YoutubePlayerProps } from './youtube-player.types';

const iframeStyle = {
  border: 0,
  width: '100%',
  height: '100%',
  display: 'block',
  backgroundColor: '#000000',
} as const;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000000',
  },
});
