/**
 * Pure helpers that recognise YouTube links. The RAG indexes a YouTube **video** only when the
 * content is published as an external video; a YouTube page published as a link (the home, a
 * channel or a playlist) has no text to extract and ends in the dead-letter queue. These helpers
 * let the screens detect that case before publishing, without asking the backend.
 */

/** A YouTube address that points at one video, with the id and the optional start time. */
export interface YouTubeVideoLink {
  readonly kind: 'video';
  readonly videoId: string;
  /** Second to start at (`t=90`, `t=1m30s`), or null when the link has none. */
  readonly startSeconds: number | null;
  /** True for `youtube-nocookie.com`, a host the RAG rejects as an external video. */
  readonly noCookieHost: boolean;
}

/** What a pasted address is for the external-content forms. */
export type YouTubeParse =
  YouTubeVideoLink | { readonly kind: 'youtube-not-a-video' } | { readonly kind: 'not-youtube' };

/** Notice a form shows after reading a URL; the copy lives in the i18n dictionaries. */
export type YouTubeLinkNotice =
  { readonly kind: 'switched'; readonly normalized: boolean } | { readonly kind: 'not-a-video' };

/** Types an external content can be published with. */
export type ExternalContentKind = 'LINK' | 'VIDEO_EXTERNAL';

/**
 * Result of deciding what to publish for an external content: the corrected type and URL, or the
 * reason the form must block the submit.
 */
export type ExternalContentResolution =
  | {
      readonly kind: 'ok';
      readonly type: ExternalContentKind;
      readonly url: string;
    }
  | { readonly kind: 'blocked'; readonly reason: 'youtube-not-a-video' };

/** Video ids are exactly eleven characters; the same pattern the RAG uses. */
const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/;
/** Paths that carry the id of a video as their first segment. */
const YOUTUBE_VIDEO_PATH = /^\/(?:shorts|embed|live|v)\/([^/]+)/;

/**
 * Classifies an address: a YouTube video, a YouTube page that is not a video, or any other site.
 * A scheme-less `www.youtube.com/watch?v=...` is read as `https` so the form can switch it; the
 * URL validators still reject it when it is published without the protocol.
 */
export function parseYouTubeUrl(raw: string): YouTubeParse {
  const url = parseWebUrl(raw);
  if (!url) return { kind: 'not-youtube' };
  const host = youTubeHostOf(url.hostname);
  if (!host) return { kind: 'not-youtube' };

  const videoId = videoIdOf(url, host);
  if (!videoId) return { kind: 'youtube-not-a-video' };
  return {
    kind: 'video',
    videoId,
    startSeconds: startSecondsOf(url),
    noCookieHost: host === 'no-cookie',
  };
}

/**
 * `https://www.youtube.com/watch?v=<id>`, keeping the start time. It is used only to rewrite a
 * `youtube-nocookie.com` address, the one YouTube host the RAG does not accept as a video; every
 * other address is published as the teacher wrote it.
 */
export function canonicalYouTubeWatchUrl(video: YouTubeVideoLink): string {
  const start = video.startSeconds ? `&t=${video.startSeconds}` : '';
  return `https://www.youtube.com/watch?v=${video.videoId}${start}`;
}

/**
 * Decides the type and address to publish for an external content:
 * - a YouTube video is always published as an external video (a `youtube-nocookie.com` address is
 *   rewritten to the watch format the RAG accepts);
 * - a YouTube page that is not a video is blocked, whatever the chosen type;
 * - anything else keeps the type and address the teacher chose.
 */
export function resolveExternalContent(
  type: ExternalContentKind,
  rawUrl: string,
): ExternalContentResolution {
  const parsed = parseYouTubeUrl(rawUrl);
  if (parsed.kind === 'youtube-not-a-video') {
    return { kind: 'blocked', reason: 'youtube-not-a-video' };
  }
  const url = rawUrl.trim();
  if (parsed.kind === 'video') {
    return {
      kind: 'ok',
      type: 'VIDEO_EXTERNAL',
      url: parsed.noCookieHost ? canonicalYouTubeWatchUrl(parsed) : url,
    };
  }
  return { kind: 'ok', type, url };
}

type YouTubeHost = 'youtube' | 'youtu-be' | 'no-cookie';

/** Exact host or dot-suffix, never `includes`, so `notyoutube.com` is not YouTube. */
function youTubeHostOf(hostname: string): YouTubeHost | null {
  const host = hostname.toLowerCase();
  if (host === 'youtu.be' || host.endsWith('.youtu.be')) return 'youtu-be';
  if (host === 'youtube-nocookie.com' || host.endsWith('.youtube-nocookie.com')) {
    return 'no-cookie';
  }
  if (host === 'youtube.com' || host.endsWith('.youtube.com')) return 'youtube';
  return null;
}

/** Reads a web address; only `http` and `https` count. A missing protocol is read as `https`. */
function parseWebUrl(raw: string): URL | null {
  const value = raw.trim();
  if (!value) return null;
  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(value) ? value : `https://${value}`;
  let url: URL;
  try {
    url = new URL(withScheme);
  } catch {
    return null;
  }
  return url.protocol === 'http:' || url.protocol === 'https:' ? url : null;
}

function videoIdOf(url: URL, host: YouTubeHost): string | null {
  const id =
    host === 'youtu-be'
      ? (url.pathname.split('/').find(Boolean) ?? null)
      : url.pathname === '/watch'
        ? url.searchParams.get('v')
        : (YOUTUBE_VIDEO_PATH.exec(url.pathname)?.[1] ?? null);
  return id && YOUTUBE_ID.test(id) ? id : null;
}

/** Start time of a YouTube link (`t=90`, `t=1m30s` or `start=90`), or null when it has none. */
function startSecondsOf(url: URL): number | null {
  const value = url.searchParams.get('t') ?? url.searchParams.get('start');
  if (!value) return null;
  if (/^\d+s?$/.test(value)) {
    const seconds = Number.parseInt(value, 10);
    return seconds > 0 ? seconds : null;
  }
  const match = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/.exec(value);
  if (!match) return null;
  const [, hours = '0', minutes = '0', seconds = '0'] = match;
  const total = Number(hours) * 3600 + Number(minutes) * 60 + Number(seconds);
  return total > 0 ? total : null;
}
