/**
 * Helpers for turning a YouTube channel ID into its current live stream.
 *
 * We resolve the live video ID on the device by loading the channel's `/live`
 * page and reading YouTube's own metadata (canonical watch URL + `isLive`
 * flag). The video is then played with YouTube's official IFrame Player API
 * inside a WebView.
 */

export const APP_ORIGIN = 'https://com.newstvapp.tv';

const VIDEO_ID_PATTERN = /^[A-Za-z0-9_-]{11}$/;
const IS_LIVE_PATTERN = /"isLive"\s*:\s*true/;
const WATCH_URL_PREFIX_PATTERN = /^https?:\/\/(?:www\.|m\.)?youtube\.com\/watch\?/i;
const WATCH_URL_VIDEO_PARAM_PATTERN = /[?&]v=([A-Za-z0-9_-]{11})(?:[&#]|$)/;

export type LiveStreamErrorKind = 'network' | 'timeout' | 'unknown';

export class LiveStreamError extends Error {
  readonly kind: LiveStreamErrorKind;

  constructor(kind: LiveStreamErrorKind, message: string) {
    super(message);
    this.name = 'LiveStreamError';
    this.kind = kind;
  }
}

export type LiveStream = {
  videoId: string;
  title: string | null;
};

export function isValidVideoId(value: string): boolean {
  return VIDEO_ID_PATTERN.test(value);
}

const NAMED_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
};

export function decodeHtmlEntities(value: string): string {
  return value.replace(/&(#x[0-9a-fA-F]+|#\d+|[a-zA-Z]+);/g, (match, entity: string) => {
    if (entity.startsWith('#')) {
      const isHex = entity[1] === 'x' || entity[1] === 'X';
      const code = Number.parseInt(isHex ? entity.slice(2) : entity.slice(1), isHex ? 16 : 10);
      if (!Number.isFinite(code) || code <= 0 || code > 0x10ffff) {
        return match;
      }
      try {
        return String.fromCodePoint(code);
      } catch {
        return match;
      }
    }
    return NAMED_ENTITIES[entity.toLowerCase()] ?? match;
  });
}

function cleanTitle(value: string): string {
  return value.replace(/\s+/g, ' ').trim();
}

function extractVideoDetailsTitle(html: string): string | null {
  const marker = '"videoDetails":';
  const markerIndex = html.indexOf(marker);
  if (markerIndex === -1) {
    return null;
  }

  const slice = html.slice(markerIndex, markerIndex + 5000);
  const match = slice.match(/"title":"((?:[^"\\]|\\.)*)"/);
  if (!match) {
    return null;
  }

  try {
    const parsed: unknown = JSON.parse(`"${match[1]}"`);
    if (typeof parsed !== 'string') {
      return null;
    }
    const title = cleanTitle(parsed);
    return title.length > 0 ? title : null;
  } catch {
    return null;
  }
}

function extractAttribute(tag: string, attribute: string): string | null {
  const pattern = new RegExp(`\\b${attribute}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'i');
  const match = tag.match(pattern);
  if (!match) {
    return null;
  }
  return match[1] ?? match[2] ?? null;
}

function extractLinkHref(html: string, relValue: string): string | null {
  const linkTags = html.match(/<link\b[^>]*>/gi);
  if (!linkTags) {
    return null;
  }
  for (const tag of linkTags) {
    if (extractAttribute(tag, 'rel')?.toLowerCase() !== relValue) {
      continue;
    }
    const href = extractAttribute(tag, 'href');
    if (href) {
      return decodeHtmlEntities(href);
    }
  }
  return null;
}

function extractMetaContent(html: string, keyValue: string): string | null {
  const metaTags = html.match(/<meta\b[^>]*>/gi);
  if (!metaTags) {
    return null;
  }
  for (const tag of metaTags) {
    const key = extractAttribute(tag, 'property') ?? extractAttribute(tag, 'name');
    if (key?.toLowerCase() !== keyValue) {
      continue;
    }
    const content = extractAttribute(tag, 'content');
    if (content !== null) {
      return decodeHtmlEntities(content);
    }
  }
  return null;
}

function extractStreamTitle(html: string): string | null {
  const fromVideoDetails = extractVideoDetailsTitle(html);
  if (fromVideoDetails) {
    return fromVideoDetails;
  }

  const metaTitle = extractMetaContent(html, 'title');
  if (metaTitle) {
    const title = cleanTitle(metaTitle);
    if (title.length > 0) {
      return title;
    }
  }

  const ogTitle = extractMetaContent(html, 'og:title');
  if (ogTitle) {
    const title = cleanTitle(ogTitle.replace(/\s+-\s+YouTube$/i, ''));
    if (title.length > 0) {
      return title;
    }
  }

  return null;
}

function extractVideoIdFromWatchUrl(value: string): string | null {
  if (!WATCH_URL_PREFIX_PATTERN.test(value)) {
    return null;
  }
  const match = value.match(WATCH_URL_VIDEO_PARAM_PATTERN);
  if (!match?.[1] || !isValidVideoId(match[1])) {
    return null;
  }
  return match[1];
}

function extractLiveVideoId(html: string): string | null {
  const candidates = [extractLinkHref(html, 'canonical'), extractMetaContent(html, 'og:url')];
  for (const candidate of candidates) {
    if (!candidate) {
      continue;
    }
    const videoId = extractVideoIdFromWatchUrl(candidate);
    if (videoId) {
      return videoId;
    }
  }
  return null;
}

/**
 * Reads YouTube's channel `/live` page HTML and extracts the current live
 * video. Returns `null` when the page does not point at a playable live stream.
 */
export function parseLivePageHtml(html: string): LiveStream | null {
  if (!IS_LIVE_PATTERN.test(html)) {
    return null;
  }

  const videoId = extractLiveVideoId(html);
  if (!videoId) {
    // No watch URL means there is no playable live video on this page.
    return null;
  }

  return { videoId, title: extractStreamTitle(html) };
}

export type LivePageClassification =
  | { status: 'live'; stream: LiveStream }
  | { status: 'offline' }
  | { status: 'unrecognized' };

function isChannelPageUrl(value: string, channelId: string): boolean {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }

  if (!/^(?:www\.|m\.)?youtube\.com$/i.test(url.hostname)) {
    return false;
  }

  const basePath = `/channel/${channelId}`.toLowerCase();
  const pathname = url.pathname.replace(/\/+$/, '').toLowerCase();
  return (
    pathname === basePath ||
    pathname === `${basePath}/live` ||
    pathname === `${basePath}/streams`
  );
}

/**
 * Classifies a channel `/live` page. YouTube sometimes serves a login/bot
 * interstitial; that must be treated as an error, not as an offline channel.
 */
export function classifyLivePageHtml(
  html: string,
  channelId: string
): LivePageClassification {
  const stream = parseLivePageHtml(html);
  if (stream) {
    return { status: 'live', stream };
  }

  if (/"playabilityStatus"\s*:\s*\{\s*"status"\s*:\s*"LOGIN_REQUIRED"/.test(html)) {
    return { status: 'unrecognized' };
  }

  const canonical = extractLinkHref(html, 'canonical');
  if (canonical && isChannelPageUrl(canonical, channelId)) {
    return { status: 'offline' };
  }

  return { status: 'unrecognized' };
}

const LIVE_BADGE_MARKER = '"badgeStyle":"THUMBNAIL_OVERLAY_BADGE_STYLE_LIVE"';

function extractLiveBadgeVideoIds(html: string): string[] {
  const videoIds: string[] = [];
  const seen = new Set<string>();
  let markerIndex = html.indexOf(LIVE_BADGE_MARKER);

  while (markerIndex !== -1) {
    const afterBadge = html.slice(markerIndex, markerIndex + 600);
    const targetMatch = afterBadge.match(
      /"animationActivationTargetId"\s*:\s*"([A-Za-z0-9_-]{11})"/
    );
    let videoId = targetMatch?.[1] ?? null;

    if (!videoId) {
      // Older/alternate layouts only expose the video in the thumbnail URL.
      const beforeBadge = html.slice(Math.max(0, markerIndex - 3000), markerIndex);
      const thumbnails = [...beforeBadge.matchAll(/\/vi\/([A-Za-z0-9_-]{11})\//g)];
      const lastThumbnail = thumbnails[thumbnails.length - 1];
      videoId = lastThumbnail?.[1] ?? null;
    }

    if (videoId && isValidVideoId(videoId) && !seen.has(videoId)) {
      seen.add(videoId);
      videoIds.push(videoId);
    }

    markerIndex = html.indexOf(LIVE_BADGE_MARKER, markerIndex + LIVE_BADGE_MARKER.length);
  }

  return videoIds;
}

export type LiveStreamsPageResult =
  | { status: 'ok'; streams: LiveStream[] }
  | { status: 'unrecognized' };

/**
 * Reads a channel's `/streams` page, which lists currently live broadcasts
 * with a LIVE badge. Returns `unrecognized` for bot/consent interstitials.
 */
export function parseLiveStreamsPage(
  html: string,
  channelId: string
): LiveStreamsPageResult {
  const canonical = extractLinkHref(html, 'canonical');
  if (!canonical || !isChannelPageUrl(canonical, channelId)) {
    return { status: 'unrecognized' };
  }

  return {
    status: 'ok',
    streams: extractLiveBadgeVideoIds(html).map((videoId) => ({ videoId, title: null })),
  };
}

/**
 * URL of the channel's `/live` page, which resolves to the current stream for
 * the viewer's region. No `gl` override, so YouTube uses the viewer's IP.
 */
export function buildLivePageUrl(channelId: string): string {
  return `https://www.youtube.com/channel/${encodeURIComponent(channelId)}/live?hl=en`;
}

/** Human-friendly explanation for a YouTube IFrame Player error code. */
export function getPlayerErrorMessage(code: number | null | undefined): string {
  switch (code) {
    case 2:
      return 'The video request was invalid.';
    case 5:
      return 'This stream cannot be played in the in-app player.';
    case 100:
      return 'This live stream is unavailable or has been removed.';
    case 101:
    case 150:
      return 'The channel owner has disabled playback outside YouTube.';
    case 153:
      return 'YouTube rejected the in-app player request. Open it on YouTube or try again.';
    default:
      return 'YouTube could not play this live stream right now.';
  }
}

function buildEmbedQuery(origin: string): string {
  const params: [string, string | number][] = [
    ['autoplay', 1],
    ['controls', 1],
    ['rel', 0],
    ['playsinline', 1],
    ['modestbranding', 1],
    ['iv_load_policy', 3],
    ['fs', 0],
    ['hl', 'en'],
    ['enablejsapi', 1],
    ['origin', origin],
    ['widget_referrer', origin],
  ];
  return params
    .map(([key, value]) => `${key}=${encodeURIComponent(String(value))}`)
    .join('&');
}

/** Standard YouTube embed URL for a known video id (used by the web player). */
export function buildEmbedRequestUrl(videoId: string, origin: string): string {
  return `https://www.youtube.com/embed/${encodeURIComponent(videoId)}?${buildEmbedQuery(origin)}`;
}
