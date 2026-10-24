import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  model,
  untracked,
} from '@angular/core';

import {
  GenericCard,
  GenericCheckbox,
  GenericInput,
  GenericSelect,
  GenericSelectOption,
} from '@2026-p4-fe/ui';

import { I18nParams, I18nPort, TPipe } from '../../../../core/i18n';
import { FieldHelpComponent } from '../field-help/field-help.component';
import {
  CHALLENGE_ITEM_EFFECTS,
  CHALLENGE_SETTINGS_DEFAULTS,
  ChallengeGradingMode,
  ChallengeScoreRounding,
  ChallengeSettings,
  ChallengeTimeLimitAction,
  EMPTY_SETTINGS_CONTEXT,
  SettingsContext,
  allowsSingleAttempt,
  hasCustomRetryOptions,
  withoutRetryOptions,
} from '../../types/challenge-settings';

/** Integer options the form offers; an empty input leaves the engine default. */
type IntegerField = 'timeLimitMinutes' | 'coins';

type BooleanField = 'itemsAllowed';

/** Engine limits mirrored so the form blocks what the backend would answer 400 for. */
const MAX_XP_MULTIPLIER = 10;
const XP_MULTIPLIER_DECIMALS = 2;

/** Accepted range of every integer setting, as `SettingsValidation` enforces it. */
const INTEGER_RANGES: Record<IntegerField, { min: number; max: number }> = {
  timeLimitMinutes: { min: 1, max: 10080 },
  coins: { min: 0, max: 100000 },
};

/** More decimals than the engine stores for the XP multiplier. */
const exceedsXpDecimals = (value: number): boolean =>
  Math.abs(value * 100 - Math.round(value * 100)) > 1e-9;

/** Text of a control value, ignoring anything that is not a string or a number. */
const asText = (value: unknown): string =>
  typeof value === 'string' || typeof value === 'number' ? String(value) : '';

/**
 * Every effect, by its alias. The form offers no list of effects: allowing items allows all of
 * them, since the engine refuses items without any effect.
 */
const ALL_ITEM_EFFECTS: string[] = CHALLENGE_ITEM_EFFECTS.map(effect => effect.alias);

/** Settings fields whose engine refusal is shown on the items switch. */
const ITEM_FIELDS: ReadonlySet<string> = new Set([
  'itemsAllowed',
  'allowedItemEffects',
  'maxItemsPerAttempt',
]);

/** Label of the option holding `value`, or an empty text when none does. */
const optionLabel = (list: GenericSelectOption[], value: string | null): string =>
  list.find(option => String(option.value) === String(value))?.label ?? '';

/**
 * Configurable behavior of a challenge version (G09-HU37), presentational only.
 * Cross-field combinations the engine rejects are normalized as they are edited.
 */
@Component({
  selector: 'app-challenge-settings-form',
  imports: [TPipe, GenericCard, GenericInput, GenericSelect, GenericCheckbox, FieldHelpComponent],
  templateUrl: './challenge-settings-form.component.html',
  styleUrl: './challenge-settings-form.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(click)': 'onlyBoxToggles($event)' },
})
export class ChallengeSettingsFormComponent {
  private readonly i18n = inject(I18nPort);

  readonly settings = model<ChallengeSettings>({ ...CHALLENGE_SETTINGS_DEFAULTS });
  readonly disabled = input(false);
  /** Values of the basic fields that some options below depend on. */
  readonly context = input<SettingsContext>(EMPTY_SETTINGS_CONTEXT);
  /**
   * Settings fields (camelCase, without the `settings.` prefix) the engine refused on the last
   * save, while they still hold the refused values. The parent owns when they stop applying.
   */
  readonly refusedFields = input<readonly string[]>([]);

  /** Retries 0 means one attempt: there is no wait, penalty or choice of attempt to configure. */
  readonly singleAttempt = computed(() => allowsSingleAttempt(this.context()));

  /**
   * Experience Backoffice gives for the chosen difficulty. The engine stores a multiplier of it,
   * so the form shows and takes points and converts them; without it the field stays blank.
   */
  readonly baseXp = computed(() => this.context().baseXp);
  /** Most points the engine accepts: the base experience times the highest multiplier. */
  readonly maxXpPoints = computed(() => {
    const base = this.baseXp();
    return base === null ? null : base * MAX_XP_MULTIPLIER;
  });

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

  /** Whether the time-limit expiration action is disabled (timeLimitMinutes has no value). */
  readonly isTimeLimitDisabled = computed(() => {
    if (this.disabled()) {
      return true;
    }
    const minutes = this.settings().timeLimitMinutes;
    return minutes === null || minutes === undefined || minutes <= 0;
  });

  readonly options = computed(() => {
    this.i18n.lang();
    const t = (key: string): string => this.i18n.t(key);
    return {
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

    const xpMultiplier = settings.xpMultiplier;
    if (
      xpMultiplier !== null &&
      (!Number.isFinite(xpMultiplier) ||
        xpMultiplier < 0 ||
        xpMultiplier > MAX_XP_MULTIPLIER ||
        exceedsXpDecimals(xpMultiplier))
    ) {
      const maxPoints = this.maxXpPoints();
      errors['xpMultiplier'] =
        maxPoints === null
          ? t('challengeSettings.validation.xpMultiplier', {
              maximum: MAX_XP_MULTIPLIER,
              decimals: XP_MULTIPLIER_DECIMALS,
            })
          : t('challengeSettings.validation.xpPoints', { maximum: maxPoints });
    }

    // The engine refuses items without any allowed effect.
    if (settings.itemsAllowed && settings.allowedItemEffects.length === 0) {
      errors['allowedItemEffects'] = t('challengeSettings.validation.effectsRequired');
    }

    return errors;
  });

  /** Why the items cannot be saved, shown on their switch: the form's check, then the engine's. */
  readonly itemsError = computed(() => {
    this.i18n.lang();
    const own = this.errors()['allowedItemEffects'];
    if (own) return own;
    return this.refusedFields().some(field => ITEM_FIELDS.has(field))
      ? this.i18n.t('challengeSettings.validation.effectsRefused')
      : '';
  });

  /** Whether any setting would be rejected on save. */
  readonly hasErrors = computed(() => Object.keys(this.errors()).length > 0);

  /**
   * The engine keeps the standard coin amount while this stays empty. Obligatoriness is not part
   * of the catalog any more (G09-HU39): Roadmap decides it per attempt, so the placeholder cannot
   * name an amount tied to the challenge.
   */
  readonly coinsPlaceholder = computed(() => {
    this.i18n.lang();
    return this.i18n.t('challengeSettings.placeholders.coinsStandard');
  });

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
    return {
      gradingMode: standard(optionLabel(options.gradingMode, defaults.gradingMode)),
      scoreRounding: standard(optionLabel(options.scoreRounding, defaults.scoreRounding)),
    };
  });

  errorFor(field: string): string {
    return this.errors()[field] ?? '';
  }

  numberValue(field: IntegerField): string {
    const value = this.settings()[field];
    return value === null ? '' : String(value);
  }

  /** Experience points the challenge gives: the base of the difficulty unless one was chosen. */
  xpPoints(): string {
    const base = this.baseXp();
    if (base === null) {
      return '';
    }
    return String(Math.round((this.settings().xpMultiplier ?? 1) * base));
  }

  setInteger(field: IntegerField, value: unknown): void {
    const text = asText(value).replace(/[^0-9]/g, '');
    const parsed = text === '' ? null : parseInt(text, 10);
    this.settings.update(current => {
      switch (field) {
        case 'timeLimitMinutes':
          return {
            ...current,
            timeLimitMinutes: parsed,
            onTimeLimit:
              parsed === null || parsed <= 0 ? null : (current.onTimeLimit ?? 'MARK_LATE'),
          };
        case 'coins':
          return { ...current, coins: parsed };
      }
    });
  }

  /**
   * Takes experience points and stores the multiplier the engine expects. Empty, or the base
   * itself, leaves the multiplier unset so the engine gives the base of the difficulty.
   */
  setXpPoints(value: unknown): void {
    const base = this.baseXp();
    if (base === null) {
      return;
    }
    const text = asText(value).replace(/[^0-9]/g, '');
    const points = text === '' ? base : parseInt(text, 10);
    const scale = 10 ** XP_MULTIPLIER_DECIMALS;
    const multiplier = points === base ? null : Math.round((points / base) * scale) / scale;
    this.settings.update(current => ({ ...current, xpMultiplier: multiplier }));
  }

  /**
   * Only the box toggles the items switch: a click on its text is cancelled, since the kit
   * checkbox wraps the text in its label. The keyboard still toggles it from the box.
   */
  onlyBoxToggles(event: MouseEvent): void {
    const target = event.target as Element | null;
    if (target?.closest('.settings-checkbox label') && !(target instanceof HTMLInputElement)) {
      event.preventDefault();
    }
  }

  setBoolean(field: BooleanField, value: boolean): void {
    this.settings.update(current => {
      switch (field) {
        case 'itemsAllowed':
          // The engine refuses items without effects: allowing them allows every effect.
          return value
            ? {
                ...current,
                itemsAllowed: value,
                allowedItemEffects: [...ALL_ITEM_EFFECTS],
              }
            : { ...current, itemsAllowed: value, allowedItemEffects: [], maxItemsPerAttempt: null };
      }
    });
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

  private toOptions(
    values: readonly string[],
    prefix: string,
    t: (key: string) => string,
  ): GenericSelectOption[] {
    return values.map(value => ({ value, label: t(`${prefix}.${value}`) }));
  }
}
