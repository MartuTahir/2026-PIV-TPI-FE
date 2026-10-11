import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  model,
} from '@angular/core';

import {
  GenericDisclosure,
  GenericInput,
  GenericSelect,
  GenericSelectOption,
  GenericSwitch,
} from '@2026-p4-fe/ui';

import { I18nParams, I18nPort, TPipe } from '../../../../core/i18n';
import {
  ChallengeCountedAttempt,
  ChallengeGradingMode,
  ChallengeLatePolicy,
  ChallengeLifeAtStakePolicy,
  ChallengeResultsVisibility,
  ChallengeScoreRounding,
  ChallengeSettings,
  ChallengeTimeLimitAction,
  CHALLENGE_SETTINGS_DEFAULTS,
} from '../../types/challenge-settings';

/** Integer options; an empty input falls back to the engine default where the field is required. */
type IntegerField =
  | 'latePenaltyPercent'
  | 'timeLimitMinutes'
  | 'cooldownMinutes'
  | 'maxScore'
  | 'retryPenaltyPercent'
  | 'coins'
  | 'maxItemsPerAttempt';

type BooleanField =
  | 'thresholdInclusive'
  | 'qualityVariationEnabled'
  | 'aiAdjustmentEnabled'
  | 'itemsAllowed'
  | 'recoveryAllowed'
  | 'llmAllowed'
  | 'visibleBeforeOpen';

type InstantField = 'opensAt' | 'closesAt';

/** Item effects accepted by the engine. */
const ITEM_EFFECT = /^[A-Z][A-Z0-9_]{0,39}$/;

/** Engine limits mirrored so the form blocks what the backend would answer 400 for. */
const MAX_EFFECTS = 20;
const MAX_ITEMS_PER_ATTEMPT = 20;
const MAX_XP_MULTIPLIER = 10;
const XP_MULTIPLIER_DECIMALS = 2;

/** Accepted range of every integer setting, as `SettingsValidation` enforces it. */
const INTEGER_RANGES: Record<IntegerField, { min: number; max: number }> = {
  latePenaltyPercent: { min: 1, max: 100 },
  timeLimitMinutes: { min: 1, max: 10080 },
  cooldownMinutes: { min: 0, max: 10080 },
  maxScore: { min: 1, max: 1000 },
  retryPenaltyPercent: { min: 0, max: 100 },
  coins: { min: 0, max: 100000 },
  maxItemsPerAttempt: { min: 0, max: MAX_ITEMS_PER_ATTEMPT },
};

/** Names typed in the effects field, uppercased and without empty entries. */
const parseEffectTokens = (text: string): string[] =>
  text
    .split(',')
    .map(effect => effect.trim().toUpperCase())
    .filter(effect => effect !== '');

/** More decimals than the engine stores for the XP multiplier. */
const exceedsXpDecimals = (value: number): boolean =>
  Math.abs(value * 100 - Math.round(value * 100)) > 1e-9;

const sameEffects = (left: string[], right: string[]): boolean =>
  left.length === right.length && left.every((effect, index) => effect === right[index]);

/** Text of a control value, ignoring anything that is not a string or a number. */
const asText = (value: unknown): string =>
  typeof value === 'string' || typeof value === 'number' ? String(value) : '';

/** Local value a datetime-local input handles, in the browser zone. */
export function toLocalInputValue(instant: string | null): string {
  if (!instant) {
    return '';
  }
  const date = new Date(instant);
  if (Number.isNaN(date.getTime())) {
    return '';
  }
  const pad = (part: number): string => String(part).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours(),
  )}:${pad(date.getMinutes())}`;
}

/** Engine instant from a datetime-local value, or null when the field is empty. */
export function fromLocalInputValue(value: string): string | null {
  if (!value) {
    return null;
  }
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

/**
 * Configurable behavior of a challenge version (G09-HU37), presentational only.
 * Cross-field combinations the engine rejects are normalized as they are edited.
 */
@Component({
  selector: 'app-challenge-settings-form',
  imports: [NgTemplateOutlet, TPipe, GenericDisclosure, GenericInput, GenericSelect, GenericSwitch],
  templateUrl: './challenge-settings-form.component.html',
  styleUrl: './challenge-settings-form.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChallengeSettingsFormComponent {
  private readonly i18n = inject(I18nPort);

  readonly settings = model.required<ChallengeSettings>();
  readonly disabled = input(false);
  readonly activeSection = input<string | null>(null);

  /** Raw effect list being typed: separators survive while the parsed set is unchanged. */
  readonly effectsDraft = linkedSignal<string[], string>({
    source: () => this.settings().allowedItemEffects,
    computation: (effects, previous) =>
      previous && sameEffects(parseEffectTokens(previous.value), effects)
        ? previous.value
        : effects.join(', '),
  });

  /** Whether the time-limit expiration action is disabled (timeLimitMinutes has no value). */
  readonly isTimeLimitDisabled = computed(() => {
    if (this.disabled()) {
      return true;
    }
    const minutes = this.settings().timeLimitMinutes;
    return minutes === null || minutes === undefined || minutes <= 0;
  });

  /** Whether the late penalty is disabled (only enabled when latePolicy is ACCEPT_WITH_PENALTY). */
  readonly isLatePenaltyDisabled = computed(() => {
    if (this.disabled()) {
      return true;
    }
    return this.settings().latePolicy !== 'ACCEPT_WITH_PENALTY';
  });

  /** Whether item-specific fields are disabled (items are not allowed). */
  readonly isItemsDisabled = computed(() => {
    if (this.disabled()) {
      return true;
    }
    return !this.settings().itemsAllowed;
  });

  readonly options = computed(() => {
    this.i18n.lang();
    const t = (key: string): string => this.i18n.t(key);
    return {
      latePolicy: this.toOptions(
        ['ACCEPT', 'ACCEPT_WITH_PENALTY', 'REJECT'],
        'challengeSettings.options.latePolicy',
        t,
      ),
      onTimeLimit: this.toOptions(
        ['SUBMIT', 'CLOSE', 'MARK_LATE'],
        'challengeSettings.options.onTimeLimit',
        t,
      ),
      gradingMode: this.toOptions(
        ['AUTOMATIC', 'MANUAL', 'MIXED'],
        'challengeSettings.options.gradingMode',
        t,
      ),
      scoreRounding: this.toOptions(
        ['HALF_UP', 'DOWN', 'NONE'],
        'challengeSettings.options.scoreRounding',
        t,
      ),
      countedAttempt: this.toOptions(
        ['BEST', 'LAST', 'FIRST_PASSED'],
        'challengeSettings.options.countedAttempt',
        t,
      ),
      lifeAtStakePolicy: this.toOptions(
        ['NEVER', 'LAST_ATTEMPT', 'EVERY_ATTEMPT'],
        'challengeSettings.options.lifeAtStakePolicy',
        t,
      ),
      resultsVisibility: this.toOptions(
        ['ON_CORRECTION', 'AFTER_CLOSE'],
        'challengeSettings.options.resultsVisibility',
        t,
      ),
    };
  });

  /**
   * Every value the engine would reject, keyed by field. The parent form blocks
   * the submit while this is not empty, instead of letting the backend answer 400.
   */
  readonly errors = computed<Record<string, string>>(() => {
    this.i18n.lang();
    const settings = this.settings();
    const t = (key: string, params?: I18nParams): string => this.i18n.t(key, params);
    const errors: Record<string, string> = {};

    if (
      settings.opensAt &&
      settings.closesAt &&
      new Date(settings.opensAt) >= new Date(settings.closesAt)
    ) {
      errors['window'] = t('challengeSettings.window.orderError');
    }

    for (const field of Object.keys(INTEGER_RANGES) as IntegerField[]) {
      const value = settings[field];
      if (value === null) {
        continue;
      }
      const { min, max } = INTEGER_RANGES[field];
      if (!Number.isInteger(value) || value < min || value > max) {
        errors[field] = t('challengeSettings.validation.range', { min, max });
      }
    }

    if (settings.latePolicy === 'ACCEPT_WITH_PENALTY' && settings.latePenaltyPercent === null) {
      errors['latePenaltyPercent'] = t('challengeSettings.window.latePenaltyRequired');
    }

    const xpMultiplier = settings.xpMultiplier;
    if (
      xpMultiplier !== null &&
      (!Number.isFinite(xpMultiplier) ||
        xpMultiplier < 0 ||
        xpMultiplier > MAX_XP_MULTIPLIER ||
        exceedsXpDecimals(xpMultiplier))
    ) {
      errors['xpMultiplier'] = t('challengeSettings.validation.xpMultiplier', {
        maximum: MAX_XP_MULTIPLIER,
        decimals: XP_MULTIPLIER_DECIMALS,
      });
    }

    if (settings.itemsAllowed) {
      const effects = parseEffectTokens(this.effectsDraft());
      const invalid = effects.find(effect => !ITEM_EFFECT.test(effect));
      if (invalid !== undefined) {
        errors['allowedItemEffects'] = t('challengeSettings.validation.effectsInvalid', {
          value: invalid,
        });
      } else if (effects.length > MAX_EFFECTS) {
        errors['allowedItemEffects'] = t('challengeSettings.validation.effectsTooMany', {
          maximum: MAX_EFFECTS,
        });
      }
    }

    return errors;
  });

  /** Whether any setting would be rejected on save. */
  readonly hasErrors = computed(() => Object.keys(this.errors()).length > 0);

  /** Both bounds must arrive in order; the engine answers 400 otherwise. */
  readonly windowError = computed(() => this.errors()['window'] ?? '');

  /** Penalty required by the policy, or out of the accepted range. */
  readonly latePenaltyError = computed(() => this.errors()['latePenaltyPercent'] ?? '');

  errorFor(field: string): string {
    return this.errors()[field] ?? '';
  }

  numberValue(field: IntegerField): string {
    const value = this.settings()[field];
    return value === null ? '' : String(value);
  }

  instantValue(field: InstantField): string {
    return toLocalInputValue(this.settings()[field]);
  }

  xpValue(): string {
    const value = this.settings().xpMultiplier;
    return value === null ? '' : String(value);
  }

  setInteger(field: IntegerField, value: unknown): void {
    const text = asText(value).replace(/[^0-9]/g, '');
    const parsed = text === '' ? null : parseInt(text, 10);
    this.settings.update(current => {
      switch (field) {
        case 'latePenaltyPercent':
          if (this.isLatePenaltyDisabled()) {
            return current;
          }
          return { ...current, latePenaltyPercent: parsed };
        case 'timeLimitMinutes':
          return {
            ...current,
            timeLimitMinutes: parsed,
            onTimeLimit:
              parsed === null || parsed <= 0 ? null : (current.onTimeLimit ?? 'MARK_LATE'),
          };
        case 'coins':
          return { ...current, coins: parsed };
        case 'maxItemsPerAttempt':
          if (this.isItemsDisabled()) {
            return current;
          }
          return { ...current, maxItemsPerAttempt: parsed };
        case 'cooldownMinutes':
          return {
            ...current,
            cooldownMinutes: parsed ?? CHALLENGE_SETTINGS_DEFAULTS.cooldownMinutes,
          };
        case 'maxScore':
          return { ...current, maxScore: parsed ?? CHALLENGE_SETTINGS_DEFAULTS.maxScore };
        case 'retryPenaltyPercent':
          return {
            ...current,
            retryPenaltyPercent: parsed ?? CHALLENGE_SETTINGS_DEFAULTS.retryPenaltyPercent,
          };
      }
    });
  }

  setXpMultiplier(value: unknown): void {
    const text = asText(value).replace(/[^0-9.]/g, '');
    const parsed = text === '' ? NaN : Number(text);
    this.settings.update(current => ({
      ...current,
      xpMultiplier: Number.isNaN(parsed) ? null : parsed,
    }));
  }

  setInstant(field: InstantField, value: unknown): void {
    const instant = fromLocalInputValue(asText(value));
    this.settings.update(current =>
      field === 'opensAt' ? { ...current, opensAt: instant } : { ...current, closesAt: instant },
    );
  }

  setBoolean(field: BooleanField, value: boolean): void {
    this.settings.update(current => {
      switch (field) {
        case 'itemsAllowed':
          return value
            ? { ...current, itemsAllowed: value }
            : { ...current, itemsAllowed: value, allowedItemEffects: [], maxItemsPerAttempt: null };
        case 'llmAllowed':
          return value
            ? { ...current, llmAllowed: value }
            : { ...current, llmAllowed: value, llmComplexity: null };
        case 'thresholdInclusive':
          return { ...current, thresholdInclusive: value };
        case 'qualityVariationEnabled':
          return { ...current, qualityVariationEnabled: value };
        case 'aiAdjustmentEnabled':
          return { ...current, aiAdjustmentEnabled: value };
        case 'recoveryAllowed':
          return { ...current, recoveryAllowed: value };
        case 'visibleBeforeOpen':
          return { ...current, visibleBeforeOpen: value };
      }
    });
  }

  setLatePolicy(value: ChallengeLatePolicy): void {
    this.settings.update(current => ({
      ...current,
      latePolicy: value,
      latePenaltyPercent: value === 'ACCEPT_WITH_PENALTY' ? current.latePenaltyPercent : null,
    }));
  }

  setTimeLimitAction(value: ChallengeTimeLimitAction): void {
    if (this.isTimeLimitDisabled()) {
      return;
    }
    this.settings.update(current => ({ ...current, onTimeLimit: value }));
  }

  setGradingMode(value: ChallengeGradingMode): void {
    this.settings.update(current => ({ ...current, gradingMode: value }));
  }

  setScoreRounding(value: ChallengeScoreRounding): void {
    this.settings.update(current => ({ ...current, scoreRounding: value }));
  }

  setCountedAttempt(value: ChallengeCountedAttempt): void {
    this.settings.update(current => ({ ...current, countedAttempt: value }));
  }

  setLifeAtStakePolicy(value: ChallengeLifeAtStakePolicy): void {
    this.settings.update(current => ({ ...current, lifeAtStakePolicy: value }));
  }

  setResultsVisibility(value: ChallengeResultsVisibility): void {
    this.settings.update(current => ({ ...current, resultsVisibility: value }));
  }

  /** Keeps every typed name; invalid ones are reported instead of silently dropped. */
  setEffects(value: unknown): void {
    if (this.isItemsDisabled()) {
      return;
    }
    const text = asText(value);
    this.effectsDraft.set(text);
    this.settings.update(current => ({ ...current, allowedItemEffects: parseEffectTokens(text) }));
  }

  private toOptions(
    values: readonly string[],
    prefix: string,
    t: (key: string) => string,
  ): GenericSelectOption[] {
    return values.map(value => ({ value, label: t(`${prefix}.${value}`) }));
  }
}
