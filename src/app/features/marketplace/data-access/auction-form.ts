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
import { toLocalDateTimeInput, toMarketDateTime } from './goal-closes-at';
import { LOT_ICON_CHOICE_AVAILABLE, type ItemIconColor, itemIconOf } from './item-icon';
import {
  aiCreditsPackageOf,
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
  /** Icon shape the professor picked for the lot (the kit `tier`). */
  readonly iconShape: number;
  /** Icon colour the professor picked for the lot. */
  readonly iconVariant: ItemIconColor;
  readonly charges: string;
  readonly applies: ApplicableChallenges;
  readonly usableInExams: boolean;
  readonly multiplier: string;
  readonly boostMode: BoostMode;
  readonly boostDuration: string;
  readonly attempts: string;
  readonly consumption: ConsumptionRule;
  /** AI credits in the package of an `AI_CREDITS` lot. */
  readonly credits: string;
  readonly mode: AuctionMode;
  /** Blind auctions only: a student who withdrew can bid again once the coins are released. */
  readonly allowRebidAfterWithdrawal: boolean;
  /** Close of the auction, `yyyy-MM-ddTHH:mm`: the duration runs from the opening to it. */
  readonly closes: string;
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
  // Three days from the next full hour, so it reads as a whole three days.
  const now = new Date();
  now.setHours(now.getHours() + 1, 0, 0, 0);
  return {
    templateId: '',
    itemType: '',
    name: '',
    description: '',
    iconShape: 1,
    iconVariant: 'default',
    charges: '1',
    applies: 'ALL',
    usableInExams: true,
    multiplier: '1,5',
    boostMode: 'TTL',
    boostDuration: '120',
    attempts: '1',
    consumption: 'ALWAYS_CONSUME',
    credits: '',
    mode: 'VISIBLE',
    allowRebidAfterWithdrawal: false,
    closes: closesOf(now.getTime(), 3 * 1440),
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

/** Strict positive decimal with `.` or `,` (rejects signs, scientific notation and hex). */
const DECIMAL_PATTERN = /^\d+(?:[.,]\d+)?$/;
/** Strict non-negative integer digits only (rejects signs, decimals, scientific notation). */
const WHOLE_PATTERN = /^\d+$/;

/** A typed non-negative number with either decimal mark ("1,5" or "1.5"); `null` when empty or invalid. */
function numberOf(text: string): number | null {
  const trimmed = text.trim();
  if (!DECIMAL_PATTERN.test(trimmed)) return null;
  const value = Number(trimmed.replace(',', '.'));
  return Number.isFinite(value) ? value : null;
}

/** A typed non-negative whole number (plain digits only); `null` when empty or invalid. */
function wholeOf(text: string): number | null {
  const trimmed = text.trim();
  if (!WHOLE_PATTERN.test(trimmed)) return null;
  const value = Number(trimmed);
  return Number.isSafeInteger(value) ? value : null;
}

/**
 * Minutes from the opening to the picked close: the scheduled start, else now (an auction opened
 * now, or a draft, which tpi-market stores as a duration). `null` while the close is unset.
 */
export function durationOf(value: AuctionFormValue, now = Date.now()): number | null {
  if (!value.closes) return null;
  const opening =
    value.launch === 'SCHEDULED' && value.start ? new Date(value.start).getTime() : now;
  const minutes = Math.round((new Date(value.closes).getTime() - opening) / 60000);
  return Number.isFinite(minutes) ? minutes : null;
}

function isDurationValid(duration: number | null): duration is number {
  return duration !== null && duration >= AUCTION_MIN_MINUTES && duration <= AUCTION_MAX_MINUTES;
}

/** The close of an auction that opens at `opening` and lasts `minutes`, as the field takes it. */
function closesOf(opening: number, minutes: number): string {
  return localDateTimeValue(new Date(opening + minutes * 60000));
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
    } else if (value.itemType === 'AI_CREDITS') {
      // Keys of `marketplace.offerForm.error`: the same rules and texts as the offer form.
      if (aiCreditsPackageOf(value.credits) === null) {
        errors.credits = value.credits.trim() ? 'aiCreditsInvalid' : 'aiCreditsRequired';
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
    if (!isDurationValid(duration)) {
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
      // Compared with the duration only once the duration itself is valid; still capped at max duration.
      const durationValid = !errors.duration && duration !== null;
      if (
        finalPhase === null ||
        finalPhase < 1 ||
        finalPhase >= AUCTION_MAX_MINUTES ||
        (durationValid && finalPhase >= duration)
      ) {
        errors.finalPhase = 'finalPhase';
      }
    }
  }
  if (step === 3 && value.launch === 'SCHEDULED') {
    if (!value.start || new Date(value.start).getTime() <= Date.now()) {
      errors.start = 'start';
    } else if (!isDurationValid(durationOf(value))) {
      // The close was picked in the rules step: a later opening can leave it too near or too far.
      errors.start = 'startClose';
    }
  }
  return errors;
}

function validWholeInRange(text: string, min: number, max: number): number | undefined {
  const n = wholeOf(text);
  return n !== null && n >= min && n <= max ? n : undefined;
}

function validMultiplier(text: string): number | undefined {
  const n = numberOf(text);
  return n !== null && n >= 1.1 && isBoostMultiplierWithinCap(n) ? n : undefined;
}

/** The lot override: name and description only when typed, the mechanics of its type. */
function lotOf(value: AuctionFormValue): AuctionLaunchLot {
  const name = value.name.trim();
  const description = value.description.trim();
  // Shields and boosts share where they apply and whether they work in exams.
  const scope = { applicableChallenges: value.applies, usableInExams: value.usableInExams };
  const configuration = !value.itemType
    ? {}
    : value.itemType === 'AI_CREDITS'
      ? { creditsQuantity: aiCreditsPackageOf(value.credits) ?? undefined }
      : value.itemType === 'SHIELD'
        ? {
            // An empty field is one charge, as before: drafts skip the full validation.
            charges:
              value.charges.trim() === ''
                ? 1
                : validWholeInRange(value.charges, 1, MAX_ITEM_CHARGES),
            ...scope,
          }
        : value.boostMode === 'TTL'
          ? {
              multiplier: validMultiplier(value.multiplier),
              boostMode: 'TTL' as const,
              durationMinutes: validWholeInRange(
                value.boostDuration,
                1,
                MAX_BOOST_DURATION_MINUTES,
              ),
              ...scope,
            }
          : {
              multiplier: validMultiplier(value.multiplier),
              boostMode: 'PER_EXAM' as const,
              attempts: validWholeInRange(value.attempts, 1, MAX_ITEM_ATTEMPTS),
              consumptionRule: value.consumption,
              ...scope,
            };
  return {
    templateId: value.templateId,
    ...(name ? { name } : {}),
    ...(description ? { description } : {}),
    // tpi-market rejects the lot icon fields until it stores them (LOT_ICON_CHOICE_AVAILABLE).
    ...(LOT_ICON_CHOICE_AVAILABLE && (value.iconShape !== 1 || value.iconVariant !== 'default')
      ? { iconShape: value.iconShape, iconVariant: value.iconVariant }
      : {}),
    configuration,
  };
}

/** Body of `POST /auctions` and `POST /auctions/drafts` (`AuctionLaunchDto`). */
export function toLaunchRequest(value: AuctionFormValue): AuctionLaunchRequest {
  const visible = value.mode === 'VISIBLE';
  // 0 means "no base", as before; signs, decimals and other text are left out.
  const base = validWholeInRange(value.base, 0, MAX_AUCTION_AMOUNT);
  const increment = validWholeInRange(value.increment, 1, MAX_AUCTION_AMOUNT);
  const finalPhase = validWholeInRange(value.finalPhase, 1, AUCTION_MAX_MINUTES - 1);
  const duration = durationOf(value);
  return {
    mode: value.mode,
    ...(duration !== null ? { durationMinutes: duration } : {}),
    ...(visible && finalPhase !== undefined ? { finalPhaseMinutes: finalPhase } : {}),
    ...(visible && increment !== undefined ? { minIncrement: increment } : {}),
    ...(base !== undefined ? { baseAmount: base } : {}),
    // tpi-market only accepts it for a blind auction; absent means false.
    ...(!visible && value.allowRebidAfterWithdrawal ? { allowRebidAfterWithdrawal: true } : {}),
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
    // Always sent, so a switch to a visible auction resets a stored true.
    allowRebidAfterWithdrawal: !visible && value.allowRebidAfterWithdrawal,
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
  const start = toLocalDateTimeInput(auction.scheduledStartAt);
  const opening = start ? new Date(start).getTime() : Date.now();
  const icon = itemIconOf(auction.lot?.itemType, auction.lot, config);
  return {
    ...empty,
    templateId: auction.lot?.templateId ?? '',
    itemType: auction.lot?.itemType ?? '',
    name: auction.lot?.name ?? '',
    description: auction.lot?.description ?? '',
    iconShape: icon.shape,
    iconVariant: icon.variant,
    charges: text(config?.charges, empty.charges),
    applies: config?.applicableChallenges ?? empty.applies,
    usableInExams: config?.usableInExams ?? empty.usableInExams,
    multiplier: text(config?.multiplier, empty.multiplier),
    boostMode: config?.boostMode ?? empty.boostMode,
    boostDuration: text(config?.durationMinutes, empty.boostDuration),
    attempts: text(config?.attempts, empty.attempts),
    consumption: config?.consumptionRule ?? empty.consumption,
    credits: text(config?.creditsQuantity, empty.credits),
    mode: auction.mode,
    allowRebidAfterWithdrawal: auction.allowRebidAfterWithdrawal ?? empty.allowRebidAfterWithdrawal,
    closes: auction.durationMinutes ? closesOf(opening, auction.durationMinutes) : '',
    base: text(auction.baseAmount, ''),
    increment: text(auction.minIncrement, ''),
    finalPhase: text(auction.finalPhaseMinutes, ''),
    launch: auction.status === 'SCHEDULED' ? 'SCHEDULED' : 'DRAFT',
    start,
  };
}
