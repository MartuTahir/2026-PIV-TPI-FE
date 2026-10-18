import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  model,
  signal,
  untracked,
} from '@angular/core';

import {
  GenericButton,
  GenericDisclosure,
  GenericInput,
  GenericSelect,
  GenericSelectOption,
  GenericCheckbox,
} from '@2026-p4-fe/ui';

import { I18nParams, I18nPort, TPipe } from '../../../../core/i18n';
import { FieldHelpComponent } from '../field-help/field-help.component';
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
  EMPTY_SETTINGS_CONTEXT,
  MAX_ITEMS_PER_ATTEMPT,
  SettingsContext,
  allowsSingleAttempt,
  changedSettings,
  hasCustomRetryOptions,
  unknownItemEffects,
  withoutRetryOptions,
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

/** Settings groups in display order, with the fields each one holds. */
export const SETTINGS_SECTION_FIELDS = {
  window: [
    'latePolicy',
    'latePenaltyPercent',
    'timeLimitMinutes',
    'onTimeLimit',
    'cooldownMinutes',
  ],
  grading: [
    'gradingMode',
    'maxScore',
    'thresholdInclusive',
    'scoreRounding',
    'countedAttempt',
    'retryPenaltyPercent',
  ],
  rewards: ['coins', 'xpMultiplier', 'qualityVariationEnabled', 'aiAdjustmentEnabled'],
  items: ['itemsAllowed', 'allowedItemEffects', 'maxItemsPerAttempt'],
  lives: ['llmAllowed'],
  visibility: ['resultsVisibility'],
} as const satisfies Record<string, readonly (keyof ChallengeSettings)[]>;

export type SettingsSectionId = keyof typeof SETTINGS_SECTION_FIELDS;

const SETTINGS_SECTION_IDS = Object.keys(SETTINGS_SECTION_FIELDS) as SettingsSectionId[];

/** Label of the option holding `value`, or an empty text when none does. */
const optionLabel = (list: GenericSelectOption[], value: string | null): string =>
  list.find(option => String(option.value) === String(value))?.label ?? '';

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
    GenericButton,
    FieldHelpComponent,
  ],
  templateUrl: './challenge-settings-form.component.html',
  styleUrl: './challenge-settings-form.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChallengeSettingsFormComponent {
  private readonly i18n = inject(I18nPort);

  readonly settings = model<ChallengeSettings>({ ...CHALLENGE_SETTINGS_DEFAULTS });
  readonly disabled = input(false);
  /** Values of the basic fields that some options below depend on. */
  readonly context = input<SettingsContext>(EMPTY_SETTINGS_CONTEXT);

  /** Retries 0 means one attempt: there is no wait, penalty or choice of attempt to configure. */
  readonly singleAttempt = computed(() => allowsSingleAttempt(this.context()));
  /** Whether the options that need a second attempt are locked. */
  readonly isRetryOptionDisabled = computed(() => this.disabled() || this.singleAttempt());

  constructor() {
    // Only a change to "one attempt" puts those options back on their standard value: an edited
    // challenge that already has them set keeps what it has until the retries are changed.
    let wasSingle: boolean | null = null;
    effect(() => {
      const single = this.singleAttempt();
      const becameSingle = wasSingle === false && single;
      wasSingle = single;
      if (becameSingle && !this.disabled()) {
        untracked(() =>
          this.settings.update(current =>
            hasCustomRetryOptions(current) ? withoutRetryOptions(current) : current,
          ),
        );
      }
    });
  }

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

  /** Groups the professor has open; the first one starts open so the form is never a blank list. */
  private readonly openSections = signal<ReadonlySet<SettingsSectionId>>(
    new Set<SettingsSectionId>(['window']),
  );

  /** Whether every group is open, which decides the label of the expand/collapse control. */
  readonly allOpen = computed(() => SETTINGS_SECTION_IDS.every(id => this.openSections().has(id)));

  isOpen(id: SettingsSectionId): boolean {
    return this.openSections().has(id);
  }

  setOpen(id: SettingsSectionId, open: boolean): void {
    this.openSections.update(current => {
      const next = new Set(current);
      if (open) {
        next.add(id);
      } else {
        next.delete(id);
      }
      return next;
    });
  }

  expandAll(): void {
    this.openSections.set(new Set(SETTINGS_SECTION_IDS));
  }

  collapseAll(): void {
    this.openSections.set(new Set());
  }

  /** Groups that hold a value the engine would reject, in display order. */
  readonly sectionsWithErrors = computed<SettingsSectionId[]>(() => {
    const errors = this.errors();
    return SETTINGS_SECTION_IDS.filter(id =>
      SETTINGS_SECTION_FIELDS[id].some(field => field in errors),
    );
  });

  /**
   * Opens every group with an error, so none hides its invalid field, and returns the first
   * one for the caller to move focus to. Null when nothing is wrong.
   */
  revealErrors(): SettingsSectionId | null {
    const withErrors = this.sectionsWithErrors();
    if (withErrors.length === 0) {
      return null;
    }
    this.openSections.update(current => new Set([...current, ...withErrors]));
    return withErrors[0];
  }

  /** One line per group, shown while it is closed; a group with errors says so instead. */
  readonly summaries = computed<Record<SettingsSectionId, string>>(() => {
    this.i18n.lang();
    const settings = this.settings();
    const options = this.options();
    const errors = this.errors();
    const t = (key: string, params?: I18nParams): string =>
      this.i18n.t('challengeSettings.summary.' + key, params);
    const labelOf = optionLabel;

    const summaries: Record<SettingsSectionId, string> = {
      window: [
        labelOf(options.latePolicy, settings.latePolicy),
        settings.timeLimitMinutes === null
          ? t('noTimeLimit')
          : t('timeLimit', { minutes: settings.timeLimitMinutes }),
      ].join(' · '),
      grading: [
        labelOf(options.gradingMode, settings.gradingMode),
        t('maxScore', { max: settings.maxScore }),
        this.singleAttempt()
          ? t('singleAttempt')
          : labelOf(options.countedAttempt, settings.countedAttempt),
      ].join(' · '),
      rewards: [
        settings.coins === null ? t('coinsDefault') : t('coins', { coins: settings.coins }),
        settings.xpMultiplier === null ? t('xpDefault') : t('xp', { xp: settings.xpMultiplier }),
      ].join(' · '),
      items: !settings.itemsAllowed
        ? t('itemsOff')
        : settings.allowedItemEffects.length === 0
          ? t('itemsAll')
          : t('effects', { count: settings.allowedItemEffects.length }),
      lives: settings.llmAllowed ? t('llmOn') : t('llmOff'),
      visibility: labelOf(options.resultsVisibility, settings.resultsVisibility),
    };

    const changed = new Set<string>(changedSettings(settings));
    for (const id of SETTINGS_SECTION_IDS) {
      if (SETTINGS_SECTION_FIELDS[id].some(field => changed.has(field))) {
        summaries[id] = summaries[id] + ' · ' + t('modified');
      }
    }

    for (const id of SETTINGS_SECTION_IDS) {
      const count = SETTINGS_SECTION_FIELDS[id].filter(field => field in errors).length;
      if (count > 0) {
        summaries[id] = t('errors', { count });
      }
    }
    return summaries;
  });

  /** Why the options that need a second attempt are locked, shown instead of their standard. */
  readonly singleAttemptHints = computed(() => {
    this.i18n.lang();
    const t = (key: string): string => this.i18n.t('challengeSettings.singleAttempt.' + key);
    return {
      cooldown: t('cooldown'),
      retryPenalty: t('retryPenalty'),
      countedAttempt: t('countedAttempt'),
    };
  });

  /**
   * The engine keeps the standard coin amount while this stays empty. Obligatoriness is not part
   * of the catalog any more (G09-HU39): Roadmap decides it per attempt, so the placeholder cannot
   * name an amount tied to the challenge.
   */
  readonly coinsPlaceholder = computed(() => {
    this.i18n.lang();
    return this.i18n.t('challengeSettings.placeholders.coinsStandard');
  });

  /** The score scale cannot end below the approval threshold set in the basic fields. */
  readonly maxScoreHint = computed(() => {
    this.i18n.lang();
    const threshold = this.context().approvalThreshold;
    return threshold === null
      ? ''
      : this.i18n.t('challengeSettings.grading.maxScoreMinimum', { threshold });
  });

  /** Settings that differ from the engine defaults. */
  private readonly changed = computed(() => new Set<string>(changedSettings(this.settings())));

  /** Whether the group holds at least one value that is not the standard one. */
  customizedIn(id: SettingsSectionId): boolean {
    const changed = this.changed();
    return SETTINGS_SECTION_FIELDS[id].some(field => changed.has(field));
  }

  /** Puts every value of the group back to the engine standard. */
  resetSection(id: SettingsSectionId): void {
    if (this.disabled()) {
      return;
    }
    const standard: Record<string, unknown> = {};
    for (const field of SETTINGS_SECTION_FIELDS[id]) {
      const value = CHALLENGE_SETTINGS_DEFAULTS[field];
      standard[field] = Array.isArray(value) ? [...value] : value;
    }
    this.settings.update(current => ({ ...current, ...standard }));
  }

  /**
   * "Standard: X" for every control that has a default the engine applies when it is left alone.
   * The values mirror `CHALLENGE_SETTINGS_DEFAULTS`, the same source the form already resets to.
   */
  readonly standards = computed(() => {
    this.i18n.lang();
    const options = this.options();
    const defaults = CHALLENGE_SETTINGS_DEFAULTS;
    const standard = (value: string): string =>
      this.i18n.t('challengeSettings.standard', { value });
    const state = (on: boolean): string =>
      this.i18n.t(on ? 'challengeSettings.state.on' : 'challengeSettings.state.off');
    return {
      latePolicy: standard(optionLabel(options.latePolicy, defaults.latePolicy)),
      gradingMode: standard(optionLabel(options.gradingMode, defaults.gradingMode)),
      scoreRounding: standard(optionLabel(options.scoreRounding, defaults.scoreRounding)),
      countedAttempt: standard(optionLabel(options.countedAttempt, defaults.countedAttempt)),
      resultsVisibility: standard(
        optionLabel(options.resultsVisibility, defaults.resultsVisibility),
      ),
      thresholdInclusive: standard(state(defaults.thresholdInclusive)),
      qualityVariationEnabled: standard(state(defaults.qualityVariationEnabled)),
      aiAdjustmentEnabled: standard(state(defaults.aiAdjustmentEnabled)),
      itemsAllowed: standard(state(defaults.itemsAllowed)),
      llmAllowed: standard(state(defaults.llmAllowed)),
    };
  });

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
          if (this.isRetryOptionDisabled()) {
            return current;
          }
          return {
            ...current,
            cooldownMinutes: parsed ?? CHALLENGE_SETTINGS_DEFAULTS.cooldownMinutes,
          };
        case 'maxScore':
          return { ...current, maxScore: parsed ?? CHALLENGE_SETTINGS_DEFAULTS.maxScore };
        case 'retryPenaltyPercent':
          if (this.isRetryOptionDisabled()) {
            return current;
          }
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
    if (this.isRetryOptionDisabled()) {
      return;
    }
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
