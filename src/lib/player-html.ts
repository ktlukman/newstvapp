import { APP_ORIGIN, isValidVideoId } from './youtube';

/**
 * Builds the self-contained HTML document loaded in the native WebView.
 *
 * The document is loaded with `baseUrl = APP_ORIGIN/` so its origin (and the
 * Referer sent for sub-resources) is the reversed-DNS app id, as required by
 * YouTube's embed requirements for WebView-based apps. YouTube's official
 * IFrame Player API creates the player and talks back to React Native through
 * `window.ReactNativeWebView.postMessage`.
 */
export function buildPlayerHtml(videoId: string): string {
  if (!isValidVideoId(videoId)) {
    throw new Error(`Invalid YouTube video id: ${videoId}`);
  }

  const videoIdLiteral = JSON.stringify(videoId);
  const originLiteral = JSON.stringify(APP_ORIGIN);

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no">
<meta name="referrer" content="strict-origin-when-cross-origin">
<style>
  html, body {
    margin: 0;
    padding: 0;
    width: 100%;
    height: 100%;
    background: #000;
    overflow: hidden;
  }
  #player, iframe {
    position: absolute;
    top: 0;
    left: 0;
    width: 100% !important;
    height: 100% !important;
    border: 0;
    display: block;
  }
  #boot {
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    bottom: 0;
    z-index: 2;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 14px;
    background: #000;
    color: #A9B8CF;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    font-size: 15px;
    letter-spacing: 0.04em;
    transition: opacity 0.25s ease;
  }
  #boot.hidden {
    opacity: 0;
    pointer-events: none;
  }
  #boot .ring {
    width: 34px;
    height: 34px;
    border-radius: 50%;
    border: 3px solid rgba(255, 255, 255, 0.14);
    border-top-color: #FF3B30;
    animation: spin 0.9s linear infinite;
  }
  @keyframes spin {
    to { transform: rotate(360deg); }
  }
</style>
</head>
<body>
<div id="player"></div>
<div id="boot"><div class="ring"></div><div>Connecting to live stream&hellip;</div></div>
<script>
(function () {
  var APP_ORIGIN = ${originLiteral};
  var VIDEO_ID = ${videoIdLiteral};

  var player = null;
  var playerReady = false;
  var queue = [];
  var bootRemoved = false;

  function post(type, payload) {
    try {
      if (window.ReactNativeWebView && typeof window.ReactNativeWebView.postMessage === 'function') {
        window.ReactNativeWebView.postMessage(JSON.stringify({ type: type, payload: payload }));
      }
    } catch (e) {}
  }

  function hideBoot() {
    if (bootRemoved) return;
    bootRemoved = true;
    var boot = document.getElementById('boot');
    if (!boot) return;
    boot.className = 'hidden';
    setTimeout(function () {
      if (boot && boot.parentNode) {
        boot.parentNode.removeChild(boot);
      }
    }, 320);
  }

  function run(name, args) {
    if (!player || !playerReady || typeof player[name] !== 'function') {
      queue.push([name, args || []]);
      return;
    }
    try {
      player[name].apply(player, args || []);
    } catch (err) {
      post('exception', String(err));
    }
  }

  window.__ytCommand = run;

  window.onYouTubeIframeAPIReady = function () {
    try {
      player = new YT.Player('player', {
        width: '100%',
        height: '100%',
        videoId: VIDEO_ID,
        playerVars: {
          autoplay: 1,
          controls: 1,
          rel: 0,
          playsinline: 1,
          modestbranding: 1,
          iv_load_policy: 3,
          fs: 0,
          hl: 'en',
          enablejsapi: 1,
          origin: APP_ORIGIN,
          widget_referrer: APP_ORIGIN
        },
        events: {
          onReady: function (e) {
            playerReady = true;
            hideBoot();
            post('ready', null);
            try {
              e.target.playVideo();
            } catch (err) {
              post('exception', String(err));
            }
            var pending = queue;
            queue = [];
            for (var i = 0; i < pending.length; i++) {
              run(pending[i][0], pending[i][1]);
            }
          },
          onStateChange: function (e) {
            post('state', e.data);
          },
          onError: function (e) {
            hideBoot();
            post('error', e.data);
          }
        }
      });
    } catch (err) {
      hideBoot();
      post('exception', String(err));
    }
  };

  var tag = document.createElement('script');
  tag.src = 'https://www.youtube.com/iframe_api';
  tag.onerror = function () {
    hideBoot();
    post('apierror', null);
  };
  document.head.appendChild(tag);
})();
</script>
</body>
</html>`;
}
