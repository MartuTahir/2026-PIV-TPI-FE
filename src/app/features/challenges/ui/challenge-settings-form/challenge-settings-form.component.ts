import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  model,
} from '@angular/core';

import { GenericInput, GenericSelect, GenericSelectOption, GenericSwitch } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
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

const parseEffects = (text: string): string[] =>
  text
    .split(',')
    .map(effect => effect.trim().toUpperCase())
    .filter(effect => ITEM_EFFECT.test(effect));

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
  imports: [TPipe, GenericInput, GenericSelect, GenericSwitch],
  templateUrl: './challenge-settings-form.component.html',
  styleUrl: './challenge-settings-form.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChallengeSettingsFormComponent {
  private readonly i18n = inject(I18nPort);

  readonly settings = model.required<ChallengeSettings>();
  readonly disabled = input(false);

  /** Raw effect list being typed: separators survive while the parsed set is unchanged. */
  readonly effectsDraft = linkedSignal<string[], string>({
    source: () => this.settings().allowedItemEffects,
    computation: (effects, previous) =>
      previous && sameEffects(parseEffects(previous.value), effects)
        ? previous.value
        : effects.join(', '),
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

  /** Both bounds must arrive in order; the engine answers 400 otherwise. */
  readonly windowError = computed(() => {
    this.i18n.lang();
    const { opensAt, closesAt } = this.settings();
    if (opensAt && closesAt && new Date(opensAt) >= new Date(closesAt)) {
      return this.i18n.t('challengeSettings.window.orderError');
    }
    return '';
  });

  readonly latePenaltyError = computed(() => {
    this.i18n.lang();
    const { latePolicy, latePenaltyPercent } = this.settings();
    return latePolicy === 'ACCEPT_WITH_PENALTY' && latePenaltyPercent === null
      ? this.i18n.t('challengeSettings.window.latePenaltyRequired')
      : '';
  });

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

  llmValue(): string {
    return this.settings().llmComplexity ?? '';
  }

  setInteger(field: IntegerField, value: unknown): void {
    const text = asText(value).replace(/[^0-9]/g, '');
    const parsed = text === '' ? null : parseInt(text, 10);
    this.settings.update(current => {
      switch (field) {
        case 'latePenaltyPercent':
          return { ...current, latePenaltyPercent: parsed };
        case 'timeLimitMinutes':
          return {
            ...current,
            timeLimitMinutes: parsed,
            onTimeLimit: parsed === null ? null : (current.onTimeLimit ?? 'MARK_LATE'),
          };
        case 'coins':
          return { ...current, coins: parsed };
        case 'maxItemsPerAttempt':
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

  setLlmComplexity(value: unknown): void {
    const text = asText(value).trim();
    this.settings.update(current => ({ ...current, llmComplexity: text === '' ? null : text }));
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

  setEffects(value: unknown): void {
    const text = asText(value);
    this.effectsDraft.set(text);
    this.settings.update(current => ({ ...current, allowedItemEffects: parseEffects(text) }));
  }

  private toOptions(
    values: readonly string[],
    prefix: string,
    t: (key: string) => string,
  ): GenericSelectOption[] {
    return values.map(value => ({ value, label: t(`${prefix}.${value}`) }));
  }
}
