/**
 * Decides whether a click on a rendered Markdown link is a plain navigation to a route of this
 * application, so the router can handle it instead of the browser requesting a new document.
 *
 * Everything the browser handles well on its own is left to it: modified or non-primary clicks
 * (new tab, new window, download), links with a `target` or `download`, other origins, and any
 * scheme other than http(s). Fragment-only links are not left to it: the document has a
 * `<base href="/">`, so the browser would resolve `#id` against the site root and load that page.
 * See `fragmentTarget`.
 *
 * @param event The click, as received by the container that holds the rendered links.
 * @param baseUri Absolute base URI of the document (`document.baseURI`).
 * @returns The app URL (path, query and fragment, relative to the base) to navigate to, or `null`
 * when the browser must follow the link itself.
 */
export function internalNavigationTarget(event: MouseEvent, baseUri: string): string | null {
  const anchor = plainSameTabAnchor(event);
  if (!anchor) return null;

  const href = anchor.getAttribute('href') ?? '';
  if (href.startsWith('#')) return null;

  let destination: URL;
  let base: URL;
  try {
    base = new URL(baseUri);
    destination = new URL(href, base);
  } catch {
    return null;
  }
  if (!['http:', 'https:'].includes(destination.protocol)) return null;
  if (destination.origin !== base.origin) return null;

  // The router works relative to the base href, so a link outside it is not an app route.
  const basePath = base.pathname.endsWith('/') ? base.pathname : `${base.pathname}/`;
  const path = destination.pathname.endsWith('/')
    ? destination.pathname
    : `${destination.pathname}/`;
  if (!path.startsWith(basePath)) return null;

  const appPath = `/${destination.pathname.slice(basePath.length)}`.replace(/^\/{2,}/, '/');
  return `${appPath}${destination.search}${destination.hash}`;
}

/**
 * The id a plain click on a fragment-only link (`#answer`) points at, or `null` for any other
 * click. The caller scrolls to that element itself instead of letting the browser follow the link.
 */
export function fragmentTarget(event: MouseEvent): string | null {
  const href = plainSameTabAnchor(event)?.getAttribute('href') ?? '';
  if (!href.startsWith('#') || href.length < 2) return null;
  try {
    return decodeURIComponent(href.slice(1));
  } catch {
    return href.slice(1);
  }
}

/** The link a plain primary click landed on: no modifiers, no `download`, no other `target`. */
function plainSameTabAnchor(event: MouseEvent): Element | null {
  if (event.defaultPrevented || event.button !== 0) return null;
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return null;

  const origin = event.target;
  if (!(origin instanceof Element)) return null;
  const anchor = origin.closest('a[href]');
  if (!anchor) return null;

  const target = anchor.getAttribute('target');
  if (anchor.hasAttribute('download') || (target && target !== '_self')) return null;
  return anchor;
}
