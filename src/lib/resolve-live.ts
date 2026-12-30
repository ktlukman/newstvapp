import {
  buildLivePageUrl,
  classifyLivePageHtml,
  LiveStreamError,
  type LiveStream,
} from './youtube';

const LIVE_PAGE_TIMEOUT_MS = 12_000;

async function fetchLivePageHtml(channelId: string, signal?: AbortSignal): Promise<string> {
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
  }, LIVE_PAGE_TIMEOUT_MS);

  try {
    const response = await fetch(buildLivePageUrl(channelId), {
      method: 'GET',
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        Accept: 'text/html,application/xhtml+xml',
        'Accept-Language': 'en-US,en;q=0.9',
        'Cache-Control': 'no-cache',
      },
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

/**
 * Resolves the current live stream for a YouTube channel (native builds).
 * Returns `null` when the channel is not currently live.
 * Throws `LiveStreamError` for network/timeout problems, or an `AbortError`
 * when the caller's signal is aborted.
 */
export async function resolveLiveStream(
  channelId: string,
  signal?: AbortSignal
): Promise<LiveStream | null> {
  const html = await fetchLivePageHtml(channelId, signal);
  const result = classifyLivePageHtml(html, channelId);
  if (result.status === 'live') {
    return result.stream;
  }
  if (result.status === 'offline') {
    return null;
  }
  throw new LiveStreamError(
    'network',
    'YouTube did not return the live status for this channel. Please try again.'
  );
}

/**
 * Native builds fetch the channel's own `/live` page using the viewer's
 * connection, so YouTube already picks a stream playable in their region.
 * There are no regional alternate candidates to try.
 */
export async function resolveAlternateLiveStreams(
  _channelId: string,
  _excludeVideoIds?: ReadonlySet<string>,
  _signal?: AbortSignal
): Promise<LiveStream[]> {
  return [];
}
