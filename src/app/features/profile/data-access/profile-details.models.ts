/** Max length of `city` and `workplace`, counted after whitespace normalization. */
export const CITY_MAX_LENGTH = 100;

/** Max length of one social profile address. */
export const SOCIAL_LINK_MAX_LENGTH = 300;

/** How many social profile addresses the form and the service accept. */
export const SOCIAL_LINK_LIMIT = 4;

/** Max length of `description`; longer texts get a `validation` problem from users-service. */
export const DESCRIPTION_MAX_LENGTH = 250;

/** Which mark to draw next to a saved address. `website` is any other http(s) address. */
export type SocialNetwork = 'linkedin' | 'github' | 'instagram' | 'website' | 'generic';

/** A saved address, ready to show as a row. */
export interface SocialLinkView {
  network: SocialNetwork;
  name: string;
  /** Host and path, without the scheme. */
  visible: string;
  href: string;
}

/**
 * The caller's own extended profile, from GET /api/users/me/profile-details.
 *
 * The endpoint never answers 404: a field never set comes back `null`
 * (`false` for `emailVisibleToCourse`). The access timestamps stay `null`
 * until the first successful login.
 */
export interface ProfileDetails {
  /** ISO-3166-1 alpha-2 code. */
  country: string | null;
  city: string | null;
  /** IANA time zone id, e.g. `America/Argentina/Cordoba`. */
  timeZone: string | null;
  /** Short bio, shown and edited in place on the identity card (task #4489). */
  description: string | null;
  emailVisibleToCourse: boolean;
  firstAccessAt: string | null;
  lastAccessAt: string | null;
  /** Free-text workplace, or `null` until set. */
  workplace: string | null;
  /** Absolute profile addresses. Empty when none are set. */
  socialLinks: string[];
}

/**
 * Partial update for PATCH /api/users/me/profile-details: a field left out
 * keeps its current value. `city` and `description` are cleared by sending a blank
 * string; `country` and `timeZone` cannot be cleared, only changed. `socialLinks`
 * replaces the whole list; an empty array clears it.
 */
export interface UpdateProfileDetailsRequest {
  country?: string;
  city?: string;
  description?: string;
  timeZone?: string;
  emailVisibleToCourse?: boolean;
  workplace?: string;
  socialLinks?: string[];
}

/** What the edit form holds; every text field is the raw input value. */
export interface ProfileDetailsFormValue {
  country: string;
  city: string;
  timeZone: string;
  emailVisibleToCourse: boolean;
  workplace: string;
  /** Four slots. Empty strings are not sent. */
  socialLinks: readonly string[];
}

/** Same whitespace rule as the backend: trim and collapse runs of whitespace. */
export function normalizeText(value: string): string {
  return value.trim().replace(/\s+/g, ' ');
}

/** Same rule as the backend: `<` followed by a letter, `/letter`, `!` or `?` is a tag. */
const HTML_TAG = /<(?:\/?[A-Za-z]|[!?])/;

/** Whether the text would be rejected by the backend for containing HTML. */
export function containsHtml(value: string): boolean {
  return HTML_TAG.test(value);
}

/** A network the profile form has its own field for. */
export type ProfileNetwork = Exclude<SocialNetwork, 'generic'>;

/** One field per network, in the order the form and the read view show them. */
export const PROFILE_NETWORKS: readonly ProfileNetwork[] = [
  'github',
  'linkedin',
  'website',
  'instagram',
];

const KNOWN_NETWORKS: {
  domain: string;
  network: ProfileNetwork;
  name: string;
}[] = [
  { domain: 'linkedin.com', network: 'linkedin', name: 'LinkedIn' },
  { domain: 'github.com', network: 'github', name: 'GitHub' },
  { domain: 'instagram.com', network: 'instagram', name: 'Instagram' },
];

/** GitHub paths that are site sections, not a person's profile. */
const GITHUB_RESERVED = new Set([
  'about',
  'account',
  'apps',
  'codespaces',
  'collections',
  'contact',
  'customer-stories',
  'enterprise',
  'events',
  'explore',
  'features',
  'git-guides',
  'issues',
  'join',
  'login',
  'logout',
  'marketplace',
  'new',
  'notifications',
  'organizations',
  'orgs',
  'pricing',
  'pulls',
  'readme',
  'search',
  'security',
  'settings',
  'signup',
  'site',
  'sponsors',
  'team',
  'topics',
  'trending',
]);

/** Instagram paths that are site sections, not a person's profile. */
const INSTAGRAM_RESERVED = new Set([
  'about',
  'accounts',
  'developer',
  'direct',
  'directory',
  'emails',
  'explore',
  'legal',
  'p',
  'privacy',
  'reel',
  'reels',
  'stories',
  'tags',
  'tv',
]);

/** `/in/{slug}`: 3 to 100 letters, digits or hyphens, not starting or ending with a hyphen. */
const LINKEDIN_PROFILE = /^\/in\/[a-z0-9][a-z0-9-]{1,98}[a-z0-9]$/i;

/** `/{username}`: GitHub's 1 to 39 character name, no leading, trailing or doubled hyphen. */
const GITHUB_USER = /^\/[a-z0-9](?:[a-z0-9]|-(?=[a-z0-9])){0,38}$/i;

/** `/{username}`: Instagram's 1 to 30 character name, no leading, trailing or doubled dot. */
const INSTAGRAM_USER = /^\/(?!\.)(?!.*\.\.)[a-z0-9._]{1,30}(?<!\.)$/i;

const PROFILE_ERROR: Record<Exclude<ProfileNetwork, 'website'>, string> = {
  linkedin: 'profile.details.errors.linkedin',
  github: 'profile.details.errors.github',
  instagram: 'profile.details.errors.instagram',
};

/** Host without a trailing dot or a leading `www.`. */
function bareHost(hostname: string): string {
  const host = hostname.toLowerCase().replace(/\.+$/, '');
  return host.startsWith('www.') ? host.slice(4) : host;
}

function matchesDomain(host: string, domain: string): boolean {
  return host === domain || host.endsWith(`.${domain}`);
}

/** Same rule as the backend: only LinkedIn has subdomains with profiles (`ar.linkedin.com`). */
function knownNetwork(hostname: string): (typeof KNOWN_NETWORKS)[number] | undefined {
  const host = bareHost(hostname);
  return KNOWN_NETWORKS.find(item =>
    item.network === 'linkedin' ? matchesDomain(host, item.domain) : host === item.domain,
  );
}

/** Path used to recognize a profile. A single trailing slash does not count. */
function profilePath(pathname: string): string {
  if (pathname.length > 1 && pathname.endsWith('/')) return pathname.slice(0, -1);
  return pathname || '/';
}

function isGitHubProfile(host: string, path: string): boolean {
  const username = path.slice(1).toLowerCase();
  return host === 'github.com' && GITHUB_USER.test(path) && !GITHUB_RESERVED.has(username);
}

function isInstagramProfile(host: string, path: string): boolean {
  return (
    host === 'instagram.com' &&
    INSTAGRAM_USER.test(path) &&
    !INSTAGRAM_RESERVED.has(path.slice(1).toLowerCase())
  );
}

/** Whether the address is a profile of that one network. A website is any other http(s) address. */
function isProfileOf(url: URL, network: ProfileNetwork): boolean {
  const host = bareHost(url.hostname);
  const path = profilePath(url.pathname);
  if (network === 'linkedin')
    return matchesDomain(host, 'linkedin.com') && LINKEDIN_PROFILE.test(path);
  if (network === 'github') return isGitHubProfile(host, path);
  if (network === 'instagram') return isInstagramProfile(host, path);
  return network === 'website';
}

/**
 * Message key when a known network's address is not a profile of that network.
 * Empty for a real profile, and for any other http(s) address.
 */
function knownProfileError(url: URL): string {
  const host = bareHost(url.hostname);
  const path = profilePath(url.pathname);
  const known = knownNetwork(url.hostname);
  if (known?.network === 'linkedin')
    return LINKEDIN_PROFILE.test(path) ? '' : PROFILE_ERROR.linkedin;
  if (known?.network === 'github') return isGitHubProfile(host, path) ? '' : PROFILE_ERROR.github;
  if (known?.network === 'instagram') {
    return isInstagramProfile(host, path) ? '' : PROFILE_ERROR.instagram;
  }
  return '';
}

interface ParsedHttpUrl {
  url: URL;
  /** What we store: the address as the URL parser writes it, with `https://` added when it had no scheme. */
  stored: string;
}

/**
 * Parses an http(s) address. `null` when the text is blank, HTML, too long,
 * or not an http(s) URL. Does not check that a known network is a profile.
 */
function parseHttpUrl(value: string): ParsedHttpUrl | null {
  const trimmed = value.trim();
  if (!trimmed || containsHtml(trimmed) || trimmed.length > SOCIAL_LINK_MAX_LENGTH) return null;
  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(trimmed) ? trimmed : `https://${trimmed}`;
  if (withScheme.length > SOCIAL_LINK_MAX_LENGTH) return null;
  let url: URL;
  try {
    url = new URL(withScheme);
  } catch {
    return null;
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
  if (!url.hostname) return null;
  return { url, stored: url.href };
}

/**
 * Turns what the person typed into the absolute URL the service stores.
 * A blank slot is `null`. An address without a scheme is stored as `https://`.
 * Returns `null` when the text is not an http(s) address. A known network that is
 * not a profile is dropped, whatever field it came from (the backend rejects it too).
 */
export function normalizeSocialLink(value: string): string | null {
  const parsed = parseHttpUrl(value);
  if (!parsed) return null;
  if (knownProfileError(parsed.url)) return null;
  return parsed.stored;
}

/**
 * Message key for one network's field. Empty when the slot is blank or a
 * profile of that network. A GitHub address in the LinkedIn field is an error.
 * The card translates the key.
 */
export function socialLinkError(value: string, network: ProfileNetwork): string {
  const trimmed = value.trim();
  if (!trimmed) return '';
  if (containsHtml(trimmed)) return 'profile.details.errors.html';
  if (trimmed.length > SOCIAL_LINK_MAX_LENGTH) return 'profile.details.errors.maxLength';
  const parsed = parseHttpUrl(trimmed);
  if (!parsed) return 'profile.details.errors.http';
  if (network === 'website') return knownProfileError(parsed.url);
  return isProfileOf(parsed.url, network) ? '' : PROFILE_ERROR[network];
}

/** How a stored address is drawn: mark, site name, and the part without the scheme. */
export function describeSocialLink(url: string): SocialLinkView | null {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
  const host = bareHost(parsed.hostname);
  const path = profilePath(parsed.pathname);
  const visiblePath = `${parsed.pathname}${parsed.search}`.replace(/\/$/, '');
  const visible = `${host}${visiblePath && visiblePath !== '/' ? visiblePath : ''}`;
  const network = describedNetwork(host, path);
  return {
    network,
    name: knownNetwork(parsed.hostname)?.name ?? host,
    visible,
    href: url,
  };
}

/** A real profile stays on its network. Any other address is the website slot. */
function describedNetwork(host: string, path: string): SocialNetwork {
  if (matchesDomain(host, 'linkedin.com') && LINKEDIN_PROFILE.test(path)) return 'linkedin';
  if (isGitHubProfile(host, path)) return 'github';
  if (isInstagramProfile(host, path)) return 'instagram';
  return 'website';
}

/** The address as the URL parser writes it, so two spellings of one address compare equal. */
function canonicalLink(link: string): string {
  try {
    return new URL(link).href;
  } catch {
    return link;
  }
}

/** Same addresses, whatever their order. */
function sameLinks(left: readonly string[], right: readonly string[]): boolean {
  const rightSet = new Set(right.map(canonicalLink));
  return left.length === right.length && left.every(link => rightSet.has(canonicalLink(link)));
}

/** Puts each stored address in the field of its network. The backend allows one per network. */
export function assignLinkSlots(
  links: readonly string[] | null | undefined,
): Record<ProfileNetwork, string> {
  const slots: Record<ProfileNetwork, string> = {
    linkedin: '',
    github: '',
    instagram: '',
    website: '',
  };
  for (const link of links ?? []) {
    const described = describeSocialLink(link);
    if (!described || described.network === 'generic' || slots[described.network]) continue;
    slots[described.network] = link;
  }
  return slots;
}

/**
 * Builds the PATCH body with only what changed, so an untouched field is never
 * re-sent. Returns `null` when nothing changed (no request needed).
 */
export function buildProfileDetailsUpdate(
  current: ProfileDetails,
  form: ProfileDetailsFormValue,
): UpdateProfileDetailsRequest | null {
  const body: UpdateProfileDetailsRequest = {};

  if (form.country && form.country !== current.country) body.country = form.country;
  if (form.timeZone && form.timeZone !== current.timeZone) body.timeZone = form.timeZone;

  const city = normalizeText(form.city);
  if (city !== (current.city ?? '')) body.city = city;

  const workplace = normalizeText(form.workplace);
  if (workplace !== (current.workplace ?? '')) body.workplace = workplace;

  const socialLinks = form.socialLinks
    .map(link => normalizeSocialLink(link))
    .filter((link): link is string => link !== null)
    .filter((link, index, all) => all.indexOf(link) === index);
  if (!sameLinks(socialLinks, current.socialLinks ?? [])) body.socialLinks = socialLinks;

  if (form.emailVisibleToCourse !== current.emailVisibleToCourse) {
    body.emailVisibleToCourse = form.emailVisibleToCourse;
  }

  return Object.keys(body).length > 0 ? body : null;
}
