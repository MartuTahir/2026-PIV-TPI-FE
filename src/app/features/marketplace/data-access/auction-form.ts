import {
  ApplicableChallenges,
  BoostMode,
  ConsumptionRule,
  ItemType,
} from './catalog-manage.models';
import {
  AuctionLaunchLot,
  AuctionLaunchRequest,
  AuctionMode,
  AuctionPatchRequest,
  AuctionResponse,
} from './auction-manage.models';
import { minutesFromParts, partsFromMinutes } from './auction-manage-view';
import { toLocalDateTimeInput, toMarketDateTime } from './goal-closes-at';
import {
  isBoostMultiplierWithinCap,
  MAX_AUCTION_AMOUNT,
  MAX_BOOST_DURATION_MINUTES,
  MAX_ITEM_ATTEMPTS,
  MAX_ITEM_CHARGES,
} from './market-input-limits';

/** How the professor wants the auction to start. */
export type AuctionLaunch = 'DRAFT' | 'SCHEDULED' | 'OPEN';

/** Steps of the form: item type, details and mechanics, rules, opening. */
export const AUCTION_FORM_STEPS = ['type', 'info', 'rules', 'launch'] as const;

/** Duration limits of tpi-market (`duration_minutes`, 60 to 20160). */
export const AUCTION_MIN_MINUTES = 60;
export const AUCTION_MAX_MINUTES = 20160;

/** Every field as typed: numbers stay text until the payload is built. */
export interface AuctionFormValue {
  readonly templateId: string;
  readonly itemType: ItemType | '';
  readonly name: string;
  readonly description: string;
  readonly charges: string;
  readonly applies: ApplicableChallenges;
  readonly usableInExams: boolean;
  readonly multiplier: string;
  readonly boostMode: BoostMode;
  readonly boostDuration: string;
  readonly attempts: string;
  readonly consumption: ConsumptionRule;
  readonly mode: AuctionMode;
  readonly days: string;
  readonly hours: string;
  readonly base: string;
  readonly increment: string;
  readonly finalPhase: string;
  readonly launch: AuctionLaunch;
  /** Opening of a scheduled auction, `yyyy-MM-ddTHH:mm`. */
  readonly start: string;
}

/** Field → error key (`marketplace.professor.auctions.form.errors.<key>`). */
export type AuctionFormErrors = Partial<Record<keyof AuctionFormValue | 'duration', string>>;

export function emptyAuctionForm(): AuctionFormValue {
  return {
    templateId: '',
    itemType: '',
    name: '',
    description: '',
    charges: '1',
    applies: 'ALL',
    usableInExams: true,
    multiplier: '1,5',
    boostMode: 'TTL',
    boostDuration: '120',
    attempts: '1',
    consumption: 'ALWAYS_CONSUME',
    mode: 'VISIBLE',
    days: '3',
    hours: '0',
    base: '',
    increment: '',
    finalPhase: '30',
    launch: 'DRAFT',
    start: '',
  };
}

/** `yyyy-MM-ddTHH:mm` of a moment in the browser's own time zone, as a date-time field takes it. */
export function localDateTimeValue(moment: Date): string {
  const pad = (value: number): string => String(value).padStart(2, '0');
  return `${moment.getFullYear()}-${pad(moment.getMonth() + 1)}-${pad(moment.getDate())}T${pad(
    moment.getHours(),
  )}:${pad(moment.getMinutes())}`;
}

/** A typed number with either decimal mark ("1,5" or "1.5"); `null` when empty or not a number. */
function numberOf(text: string): number | null {
  const trimmed = text.trim().replace(',', '.');
  if (trimmed === '') return null;
  const value = Number(trimmed);
  return Number.isFinite(value) ? value : null;
}

/** A typed whole number (no decimal part); `null` when empty or not one. */
function wholeOf(text: string): number | null {
  const value = numberOf(text);
  return value !== null && Number.isInteger(value) ? value : null;
}

function durationOf(value: AuctionFormValue): number | null {
  return minutesFromParts(value.days, value.hours);
}

/** The errors of one step; an empty object means the step can be left. */
export function auctionFormErrors(value: AuctionFormValue, step: number): AuctionFormErrors {
  const errors: AuctionFormErrors = {};
  if (step === 0 && !value.templateId) {
    errors.templateId = 'template';
  }
  if (step === 1) {
    if (value.name.length > 150) errors.name = 'name';
    if (value.description.length > 500) errors.description = 'description';
    if (value.itemType === 'SHIELD') {
      const charges = wholeOf(value.charges);
      if (charges === null || charges < 1 || charges > MAX_ITEM_CHARGES) {
        errors.charges = 'charges';
      }
    } else {
      const multiplier = numberOf(value.multiplier);
      if (multiplier === null || multiplier < 1.1 || !isBoostMultiplierWithinCap(multiplier)) {
        errors.multiplier = 'multiplier';
      }
      if (value.boostMode === 'TTL') {
        const minutes = wholeOf(value.boostDuration);
        if (minutes === null || minutes < 1 || minutes > MAX_BOOST_DURATION_MINUTES) {
          errors.boostDuration = 'boostDuration';
        }
      } else {
        const attempts = wholeOf(value.attempts);
        if (attempts === null || attempts < 1 || attempts > MAX_ITEM_ATTEMPTS) {
          errors.attempts = 'attempts';
        }
      }
    }
  }
  if (step === 2) {
    const duration = durationOf(value);
    if (duration === null || duration < AUCTION_MIN_MINUTES || duration > AUCTION_MAX_MINUTES) {
      errors.duration = 'duration';
    }
    const base = wholeOf(value.base);
    if (value.base.trim() !== '' && (base === null || base < 0 || base > MAX_AUCTION_AMOUNT)) {
      errors.base = 'base';
    }
    if (value.mode === 'VISIBLE') {
      const increment = wholeOf(value.increment);
      if (
        value.increment.trim() !== '' &&
        (increment === null || increment < 1 || increment > MAX_AUCTION_AMOUNT)
      ) {
        errors.increment = 'increment';
      }
      const finalPhase = wholeOf(value.finalPhase);
      // Compared with the duration only once the duration itself is valid.
      const durationValid = !errors.duration && duration !== null;
      if (finalPhase === null || finalPhase < 1 || (durationValid && finalPhase >= duration)) {
        errors.finalPhase = 'finalPhase';
      }
    }
  }
  if (step === 3 && value.launch === 'SCHEDULED') {
    if (!value.start || new Date(value.start).getTime() <= Date.now()) errors.start = 'start';
  }
  return errors;
}

/** The lot override: name and description only when typed, the mechanics of its type. */
function lotOf(value: AuctionFormValue): AuctionLaunchLot {
  const name = value.name.trim();
  const description = value.description.trim();
  const configuration =
    value.itemType === 'SHIELD'
      ? {
          charges: numberOf(value.charges) ?? 1,
          applicableChallenges: value.applies,
          usableInExams: value.usableInExams,
        }
      : value.boostMode === 'TTL'
        ? {
            multiplier: numberOf(value.multiplier) ?? undefined,
            boostMode: 'TTL' as const,
            durationMinutes: numberOf(value.boostDuration) ?? undefined,
          }
        : {
            multiplier: numberOf(value.multiplier) ?? undefined,
            boostMode: 'PER_EXAM' as const,
            attempts: numberOf(value.attempts) ?? undefined,
            consumptionRule: value.consumption,
          };
  return {
    templateId: value.templateId,
    ...(name ? { name } : {}),
    ...(description ? { description } : {}),
    configuration,
  };
}

/** Body of `POST /auctions` and `POST /auctions/drafts` (`AuctionLaunchDto`). */
export function toLaunchRequest(value: AuctionFormValue): AuctionLaunchRequest {
  const visible = value.mode === 'VISIBLE';
  const base = numberOf(value.base);
  const increment = numberOf(value.increment);
  const finalPhase = numberOf(value.finalPhase);
  const duration = durationOf(value);
  return {
    mode: value.mode,
    ...(duration !== null ? { durationMinutes: duration } : {}),
    ...(visible && finalPhase !== null ? { finalPhaseMinutes: finalPhase } : {}),
    ...(visible && increment !== null ? { minIncrement: increment } : {}),
    ...(base !== null ? { baseAmount: base } : {}),
    lot: lotOf(value),
  };
}

/**
 * The opening picked in the form (`yyyy-MM-ddTHH:mm`, browser local time) as tpi-market takes it:
 * the same instant in UTC, with seconds and no offset. tpi-market compares it with its own UTC
 * clock, so sending the local digits as they are made a start later today look like the past
 * in Argentina (UTC-3) and the backend rejected it with MARKET_AUCTION_START_NOT_IN_FUTURE.
 */
export function toAuctionStart(local: string): string {
  return toMarketDateTime(local) ?? local;
}

/**
 * Merge patch of a draft or scheduled auction: every field is sent, `null` clears an emptied
 * optional one. `scheduledStartAt` only goes while the auction is scheduled.
 */
export function toAuctionPatch(
  value: AuctionFormValue,
  version: number,
  scheduled: boolean,
): AuctionPatchRequest {
  const visible = value.mode === 'VISIBLE';
  const launch = toLaunchRequest(value);
  return {
    version,
    mode: value.mode,
    durationMinutes: launch.durationMinutes ?? null,
    finalPhaseMinutes: visible ? (launch.finalPhaseMinutes ?? null) : null,
    minIncrement: visible ? (launch.minIncrement ?? null) : null,
    baseAmount: launch.baseAmount ?? null,
    // A cleared name or description is `null` (clear); `lotOf` leaves them out when empty.
    lot: {
      ...launch.lot,
      name: launch.lot.name ?? null,
      description: launch.lot.description ?? null,
    },
    ...(scheduled && value.start ? { scheduledStartAt: toAuctionStart(value.start) } : {}),
  };
}

function text(value: number | null | undefined, fallback: string): string {
  return value == null ? fallback : String(value).replace('.', ',');
}

/** The form of a saved draft or scheduled auction. */
export function formFromAuction(auction: AuctionResponse): AuctionFormValue {
  const empty = emptyAuctionForm();
  const config = auction.lot?.configuration;
  const duration = auction.durationMinutes ? partsFromMinutes(auction.durationMinutes) : null;
  return {
    ...empty,
    templateId: auction.lot?.templateId ?? '',
    itemType: auction.lot?.itemType ?? '',
    name: auction.lot?.name ?? '',
    description: auction.lot?.description ?? '',
    charges: text(config?.charges, empty.charges),
    applies: config?.applicableChallenges ?? empty.applies,
    usableInExams: config?.usableInExams ?? empty.usableInExams,
    multiplier: text(config?.multiplier, empty.multiplier),
    boostMode: config?.boostMode ?? empty.boostMode,
    boostDuration: text(config?.durationMinutes, empty.boostDuration),
    attempts: text(config?.attempts, empty.attempts),
    consumption: config?.consumptionRule ?? empty.consumption,
    mode: auction.mode,
    days: duration ? String(duration.days) : '',
    hours: duration ? String(duration.hours) : '',
    base: text(auction.baseAmount, ''),
    increment: text(auction.minIncrement, ''),
    finalPhase: text(auction.finalPhaseMinutes, ''),
    launch: auction.status === 'SCHEDULED' ? 'SCHEDULED' : 'DRAFT',
    start: toLocalDateTimeInput(auction.scheduledStartAt),
  };
}
