/**
 * Publication state of a managed offer as the professor sees it.
 *
 * tpi-market only reports `active`/`status` (`ACTIVE`/`INACTIVE`): an offer whose
 * `publicationExpiresAt` has passed keeps `active = true` in the database while
 * the storefront hides it (US-2402), so "expired" is derived here from the date.
 */
export type OfferPublicationState = 'ACTIVE' | 'INACTIVE' | 'EXPIRED';

export interface OfferPublicationStatusView {
  readonly state: OfferPublicationState;
  readonly label: string;
  readonly tone: 'green' | 'red' | 'gold';
}

const STATUS_VIEWS: Readonly<Record<OfferPublicationState, OfferPublicationStatusView>> = {
  ACTIVE: { state: 'ACTIVE', label: 'Activa', tone: 'green' },
  INACTIVE: { state: 'INACTIVE', label: 'Inactiva', tone: 'red' },
  EXPIRED: { state: 'EXPIRED', label: 'Vencida', tone: 'gold' },
};

const LOCAL_DATE_TIME = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/;
const HAS_OFFSET = /(Z|[+-]\d{2}:?\d{2})$/i;

/**
 * Parses a tpi-market date-time. The backend serializes a `LocalDateTime`
 * (no offset), which is read as local time; an ISO string with an offset is
 * honoured as such.
 *
 * @returns the instant, or `undefined` when the value is missing or malformed
 */
export function parseMarketDateTime(value: string | null | undefined): Date | undefined {
  if (!value) {
    return undefined;
  }
  if (HAS_OFFSET.test(value)) {
    const time = Date.parse(value);
    return Number.isNaN(time) ? undefined : new Date(time);
  }
  const match = LOCAL_DATE_TIME.exec(value);
  if (!match) {
    return undefined;
  }
  const [, year, month, day, hours, minutes] = match.map(Number);
  return new Date(year, month - 1, day, hours, minutes);
}

/** True when the publication has a deadline and it has already been reached. */
export function isPublicationExpired(
  publicationExpiresAt: string | null | undefined,
  now: Date = new Date(),
): boolean {
  const expiresAt = parseMarketDateTime(publicationExpiresAt);
  return expiresAt !== undefined && expiresAt.getTime() <= now.getTime();
}

/** Expiry wins over `active`: an expired offer is never visible, whatever its flag says. */
export function publicationState(
  offer: { readonly active: boolean; readonly publicationExpiresAt?: string },
  now: Date = new Date(),
): OfferPublicationState {
  if (isPublicationExpired(offer.publicationExpiresAt, now)) {
    return 'EXPIRED';
  }
  return offer.active ? 'ACTIVE' : 'INACTIVE';
}

export function publicationStatusView(
  offer: { readonly active: boolean; readonly publicationExpiresAt?: string },
  now: Date = new Date(),
): OfferPublicationStatusView {
  return STATUS_VIEWS[publicationState(offer, now)];
}

const DATE_TIME_FORMAT = new Intl.DateTimeFormat('es-AR', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

/** "dd/mm/aaaa, hh:mm" for a publication deadline, or "" when there is none. */
export function formatPublicationExpiry(publicationExpiresAt: string | null | undefined): string {
  const expiresAt = parseMarketDateTime(publicationExpiresAt);
  return expiresAt ? DATE_TIME_FORMAT.format(expiresAt) : '';
}
