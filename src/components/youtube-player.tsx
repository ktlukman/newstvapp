import {
  forwardRef,
  useCallback,
  useImperativeHandle,
  useMemo,
  useRef,
  type ComponentType,
  type Ref,
} from 'react';
import { StyleSheet, View } from 'react-native';
import { WebView } from 'react-native-webview';
import type { WebViewMessageEvent, WebViewProps } from 'react-native-webview';
import type { ShouldStartLoadRequest } from 'react-native-webview/lib/WebViewTypes';

import { APP_ORIGIN } from '@/lib/youtube';
import { buildPlayerHtml } from '@/lib/player-html';

import type { YoutubePlayerHandle, YoutubePlayerProps } from './youtube-player.types';

type WebViewHandle = {
  injectJavaScript: (script: string) => void;
};

// react-native-webview@14 declares `class WebView<P = undefined> extends
// Component<WebViewProps & P>`, which collapses the props type to `never`
// under strict TypeScript. Re-type it with the real props and the methods we use.
const NativeWebView = WebView as unknown as ComponentType<
  WebViewProps & { ref?: Ref<WebViewHandle> }
>;

type PlayerBridgeMessage = {
  type: string;
  payload?: unknown;
};

function parseBridgeMessage(raw: string): PlayerBridgeMessage | null {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') {
      const candidate = parsed as { type?: unknown };
      if (typeof candidate.type === 'string') {
        return parsed as PlayerBridgeMessage;
      }
    }
  } catch {
    // Ignore malformed messages from page scripts.
  }
  return null;
}

function isAllowedTopLevelUrl(url: string): boolean {
  return (
    url.startsWith(APP_ORIGIN) ||
    url.startsWith('about:blank') ||
    url.startsWith('data:') ||
    url.startsWith('https://www.youtube.com/embed/')
  );
}

/**
 * Native YouTube player: a WebView running a local HTML document that hosts
 * YouTube's official IFrame Player API (inside the same document, so no RN
 * views are ever laid over the video).
 */
const YoutubePlayer = forwardRef<YoutubePlayerHandle, YoutubePlayerProps>(function YoutubePlayer(
  { videoId, onReady, onStateChange, onError, onFatalError },
  ref
) {
  const webViewRef = useRef<WebViewHandle>(null);

  const source = useMemo(
    // The trailing slash keeps the page URL (and the Referer sent to YouTube)
    // valid for YouTube's embedded-player requirements in WebViews.
    () => ({ html: buildPlayerHtml(videoId), baseUrl: `${APP_ORIGIN}/` }),
    [videoId]
  );

  const sendCommand = useCallback((name: 'playVideo' | 'pauseVideo') => {
    const script = `(function(){try{if(window.__ytCommand){window.__ytCommand(${JSON.stringify(
      name
    )}, []);}}catch(e){}})();true;`;
    webViewRef.current?.injectJavaScript(script);
  }, []);

  useImperativeHandle(
    ref,
    () => ({
      play: () => sendCommand('playVideo'),
      pause: () => sendCommand('pauseVideo'),
    }),
    [sendCommand]
  );

  const handleMessage = useCallback(
    (event: WebViewMessageEvent) => {
      const message = parseBridgeMessage(event.nativeEvent.data);
      if (!message) {
        return;
      }

      switch (message.type) {
        case 'ready':
          onReady();
          break;
        case 'state':
          if (typeof message.payload === 'number') {
            onStateChange(message.payload);
          }
          break;
        case 'error':
          onError(typeof message.payload === 'number' ? message.payload : -1);
          break;
        case 'apierror':
          onFatalError('Could not load the YouTube player. Check your internet connection.');
          break;
        case 'exception':
          if (__DEV__) {
            console.warn('[NewsTV] YouTube player exception:', message.payload);
          }
          break;
        default:
          break;
      }
    },
    [onError, onFatalError, onReady, onStateChange]
  );

  const handleShouldStartLoad = useCallback((request: ShouldStartLoadRequest) => {
    if (!request.isTopFrame) {
      return true;
    }
    return isAllowedTopLevelUrl(request.url);
  }, []);

  const handleLoadError = useCallback(() => {
    onFatalError('The player could not be loaded. Check your internet connection.');
  }, [onFatalError]);

  const handleProcessTerminated = useCallback(() => {
    onFatalError('The video player stopped unexpectedly.');
  }, [onFatalError]);

  return (
    // On Android TV, tvFocusable={false} blocks D-pad focus from descending into
    // the WebView so the remote stays in control of channel switching.
    <View style={styles.container} tvFocusable={false} focusable={false}>
      <NativeWebView
        ref={webViewRef}
        source={source}
        originWhitelist={['*']}
        style={styles.webview}
        javaScriptEnabled
        domStorageEnabled
        mediaPlaybackRequiresUserAction={false}
        allowsInlineMediaPlayback
        allowsPictureInPictureMediaPlayback={false}
        allowsLinkPreview={false}
        setSupportMultipleWindows={false}
        javaScriptCanOpenWindowsAutomatically={false}
        scrollEnabled={false}
        bounces={false}
        overScrollMode="never"
        showsHorizontalScrollIndicator={false}
        showsVerticalScrollIndicator={false}
        focusable={false}
        webviewDebuggingEnabled={__DEV__}
        onMessage={handleMessage}
        onShouldStartLoadWithRequest={handleShouldStartLoad}
        onError={handleLoadError}
        onRenderProcessGone={handleProcessTerminated}
        onContentProcessDidTerminate={handleProcessTerminated}
      />
    </View>
  );
});

export default YoutubePlayer;
export type { YoutubePlayerHandle, YoutubePlayerProps } from './youtube-player.types';

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000000',
  },
  webview: {
    flex: 1,
    backgroundColor: '#000000',
  },
});
