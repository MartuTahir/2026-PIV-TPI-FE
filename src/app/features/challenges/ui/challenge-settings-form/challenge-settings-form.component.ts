import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input, model } from '@angular/core';

import {
  GenericDisclosure,
  GenericInput,
  GenericSelect,
  GenericSelectOption,
  GenericCheckbox,
} from '@2026-p4-fe/ui';

import { I18nParams, I18nPort, TPipe } from '../../../../core/i18n';
import {
  CHALLENGE_ITEM_EFFECTS,
  CHALLENGE_SETTINGS_DEFAULTS,
  ChallengeCountedAttempt,
  ChallengeGradingMode,
  ChallengeItemEffect,
  ChallengeLatePolicy,
  ChallengeResultsVisibility,
  ChallengeScoreRounding,
  ChallengeSettings,
  ChallengeTimeLimitAction,
  MAX_ITEMS_PER_ATTEMPT,
  unknownItemEffects,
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
  | 'llmAllowed';

/** Engine limits mirrored so the form blocks what the backend would answer 400 for. */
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

/** More decimals than the engine stores for the XP multiplier. */
const exceedsXpDecimals = (value: number): boolean =>
  Math.abs(value * 100 - Math.round(value * 100)) > 1e-9;

/** Text of a control value, ignoring anything that is not a string or a number. */
const asText = (value: unknown): string =>
  typeof value === 'string' || typeof value === 'number' ? String(value) : '';

/** Sequence for ids that must not repeat between form instances. */
let nextFormId = 0;

/** Both names of an effect: the alias the form offers and the Accounting wire code. */
const effectNames = (alias: ChallengeItemEffect): readonly string[] => {
  const effect = CHALLENGE_ITEM_EFFECTS.find(candidate => candidate.alias === alias);
  return effect ? [effect.alias, effect.wireCode] : [alias];
};

/**
 * Configurable behavior of a challenge version (G09-HU37), presentational only.
 * Cross-field combinations the engine rejects are normalized as they are edited.
 */
@Component({
  selector: 'app-challenge-settings-form',
  imports: [
    NgTemplateOutlet,
    TPipe,
    GenericDisclosure,
    GenericInput,
    GenericSelect,
    GenericCheckbox,
  ],
  templateUrl: './challenge-settings-form.component.html',
  styleUrl: './challenge-settings-form.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChallengeSettingsFormComponent {
  private readonly i18n = inject(I18nPort);

  readonly settings = model<ChallengeSettings>({ ...CHALLENGE_SETTINGS_DEFAULTS });
  readonly disabled = input(false);
  readonly activeSection = input<string | null>(null);

  /** Effects the engine accepts, offered one checkbox each. */
  readonly itemEffects = CHALLENGE_ITEM_EFFECTS.map(effect => effect.alias);
  /** Ties the effects hint and error to their group; unique because two forms can share a page. */
  private readonly formId = nextFormId++;
  readonly effectsHintId = `challenge-settings-effects-hint-${this.formId}`;
  readonly effectsErrorId = `challenge-settings-effects-error-${this.formId}`;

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

    // The engine refuses these names; dropping them quietly could leave the list empty,
    // which allows every effect, so the professor has to choose the effects again.
    const unknownEffects = unknownItemEffects(settings.allowedItemEffects);
    if (unknownEffects.length > 0) {
      errors['allowedItemEffects'] = t('challengeSettings.items.unknownEffects', {
        effects: unknownEffects.join(', '),
      });
    }

    return errors;
  });

  /** Effect names the engine no longer accepts, waiting for the professor to choose again. */
  readonly effectsError = computed(() => this.errors()['allowedItemEffects'] ?? '');

  /** Whether any setting would be rejected on save. */
  readonly hasErrors = computed(() => Object.keys(this.errors()).length > 0);

  /** Penalty required by the policy, or out of the accepted range. */
  readonly latePenaltyError = computed(() => this.errors()['latePenaltyPercent'] ?? '');

  errorFor(field: string): string {
    return this.errors()[field] ?? '';
  }

  numberValue(field: IntegerField): string {
    const value = this.settings()[field];
    return value === null ? '' : String(value);
  }

  /** Whether the effect is allowed, by its alias or by its Accounting wire code. */
  effectChecked(alias: ChallengeItemEffect): boolean {
    const names = effectNames(alias);
    return this.settings().allowedItemEffects.some(effect => names.includes(effect));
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

  /**
   * Allows or forbids one effect. Other effects keep the name they were saved with, so an
   * untouched effect saved as its wire code is not reported as a change. Names the engine no
   * longer accepts are dropped here: checking or unchecking is the professor's explicit choice.
   */
  setEffect(alias: ChallengeItemEffect, allowed: boolean): void {
    if (this.isItemsDisabled()) {
      return;
    }
    const names = effectNames(alias);
    this.settings.update(current => {
      const unknown = unknownItemEffects(current.allowedItemEffects);
      const others = current.allowedItemEffects.filter(
        effect => !names.includes(effect) && !unknown.includes(effect),
      );
      return { ...current, allowedItemEffects: allowed ? [...others, alias] : others };
    });
  }

  setBoolean(field: BooleanField, value: boolean): void {
    this.settings.update(current => {
      switch (field) {
        case 'itemsAllowed':
          return value
            ? { ...current, itemsAllowed: value }
            : { ...current, itemsAllowed: value, allowedItemEffects: [], maxItemsPerAttempt: null };
        case 'llmAllowed':
          return { ...current, llmAllowed: value };
        case 'thresholdInclusive':
          return { ...current, thresholdInclusive: value };
        case 'qualityVariationEnabled':
          return { ...current, qualityVariationEnabled: value };
        case 'aiAdjustmentEnabled':
          return { ...current, aiAdjustmentEnabled: value };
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

  setResultsVisibility(value: ChallengeResultsVisibility): void {
    this.settings.update(current => ({ ...current, resultsVisibility: value }));
  }

  private toOptions(
    values: readonly string[],
    prefix: string,
    t: (key: string) => string,
  ): GenericSelectOption[] {
    return values.map(value => ({ value, label: t(`${prefix}.${value}`) }));
  }
}
