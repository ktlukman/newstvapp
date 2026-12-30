import {
  buildLivePageUrl,
  classifyLivePageHtml,
  LiveStreamError,
  parseLiveStreamsPage,
  type LiveStream,
} from './youtube';

const WEB_LIVE_PAGE_TIMEOUT_MS = 12_000;
const WEB_ALTERNATE_TIMEOUT_MS = 5_000;

/**
 * Browsers cannot fetch youtube.com directly because YouTube's pages don't
 * send CORS headers. A public CORS proxy lets the web build read the same
 * `/live` page native builds fetch, so both platforms resolve the exact live
 * video id (and can tell when a channel is offline).
 */
const CORS_PROXY_PREFIX = 'https://proxy.cors.dev/';

async function fetchProxiedText(
  url: string,
  signal?: AbortSignal,
  timeoutMs = WEB_LIVE_PAGE_TIMEOUT_MS
): Promise<string> {
  const controller = new AbortController();
  const abortFromCaller = () => controller.abort();
  if (signal) {
    if (signal.aborted) {
      controller.abort();
    } else {
      signal.addEventListener('abort', abortFromCaller, { once: true });
    }
  }

  let timedOut = false;
  const timeout = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  try {
    // Keep this a simple GET with no custom headers so the browser doesn't
    // send a CORS preflight request to the proxy.
    const response = await fetch(`${CORS_PROXY_PREFIX}${url}`, {
      method: 'GET',
      redirect: 'follow',
      credentials: 'omit',
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new LiveStreamError('network', `YouTube responded with HTTP ${response.status}.`);
    }

    return await response.text();
  } catch (error) {
    if (signal?.aborted) {
      // The caller cancelled the request (channel changed or screen unmounted).
      throw error;
    }
    if (error instanceof LiveStreamError) {
      throw error;
    }
    if (timedOut) {
      throw new LiveStreamError('timeout', 'YouTube took too long to respond.');
    }
    throw new LiveStreamError('network', 'Could not reach YouTube. Check your internet connection.');
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener('abort', abortFromCaller);
  }
}

function buildProxiedLivePageUrl(channelId: string): string {
  // Cache-buster so a newly started live stream isn't hidden by a cached page.
  return `${buildLivePageUrl(channelId)}&_=${Date.now()}`;
}

function buildProxiedStreamsPageUrl(channelId: string): string {
  const encodedChannelId = encodeURIComponent(channelId);
  return `https://www.youtube.com/channel/${encodedChannelId}/streams?hl=en&gl=US&_=${Date.now()}`;
}

async function fetchStreamsPage(
  channelId: string,
  signal?: AbortSignal,
  timeoutMs?: number
): Promise<ReturnType<typeof parseLiveStreamsPage>> {
  const html = await fetchProxiedText(buildProxiedStreamsPageUrl(channelId), signal, timeoutMs);
  return parseLiveStreamsPage(html, channelId);
}

/**
 * Resolves the current live stream for a YouTube channel (web builds).
 * Returns `null` when the channel is not currently live.
 * Throws `LiveStreamError` for network/timeout problems, or an `AbortError`
 * when the caller's signal is aborted.
 */
export async function resolveLiveStream(
  channelId: string,
  signal?: AbortSignal
): Promise<LiveStream | null> {
  const html = await fetchProxiedText(buildProxiedLivePageUrl(channelId), signal);
  const result = classifyLivePageHtml(html, channelId);

  if (result.status === 'live') {
    return result.stream;
  }
  if (result.status === 'offline') {
    return null;
  }

  // YouTube occasionally serves a login/bot interstitial for `/live` through
  // the proxy. The channel's `/streams` tab is still served normally and lists
  // its active live broadcasts with a LIVE badge.
  const streamsResult = await fetchStreamsPage(channelId, signal);
  if (streamsResult.status === 'ok') {
    return streamsResult.streams[0] ?? null;
  }

  throw new LiveStreamError(
    'network',
    'YouTube did not return the live status for this channel. Please try again.'
  );
}

/**
 * Returns other live broadcasts on the same channel, ordered with the oldest
 * (usually the permanent 24/7 feed) first. Used on web when the resolved
 * broadcast is geo-blocked or has embedding disabled.
 */
export async function resolveAlternateLiveStreams(
  channelId: string,
  excludeVideoIds?: ReadonlySet<string>,
  signal?: AbortSignal
): Promise<LiveStream[]> {
  const result = await fetchStreamsPage(channelId, signal, WEB_ALTERNATE_TIMEOUT_MS);
  if (result.status !== 'ok') {
    return [];
  }

  const excluded = excludeVideoIds ?? new Set<string>();
  return result.streams.filter((stream) => !excluded.has(stream.videoId)).reverse();
}
