/**
 * Turns a `t.me` start link into the Telegram app protocol.
 * `https://t.me/bot?start=…` is the public homepage, so a missing bot name does not open.
 */
export function telegramAppHref(deepLink: string | null | undefined): string | null {
  if (!deepLink) return null;
  let url: URL;
  try {
    url = new URL(deepLink);
  } catch {
    return null;
  }
  const domain = url.pathname.split('/').filter(part => part.length > 0)[0] ?? '';
  const start = url.searchParams.get('start');
  if (!start || domain.length === 0 || domain.toLowerCase() === 'bot') {
    return null;
  }
  return `tg://resolve?domain=${encodeURIComponent(domain)}&start=${encodeURIComponent(start)}`;
}
