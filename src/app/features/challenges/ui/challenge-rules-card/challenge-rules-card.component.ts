import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
  input,
  model,
  output,
  untracked,
} from '@angular/core';

import {
  GenericButtonStyle,
  GenericFilterChipOption,
  GenericFilterChips,
  GenericInput,
  GenericSelect,
  type GenericSelectOption,
  GenericSwitch,
} from '@2026-p4-fe/ui';

import { I18nParams, I18nPort, TPipe } from '../../../../core/i18n';
import { CourseAiPermission } from '../../utils/course-ai-permission';
import { xpRangeOrProductDefault } from '../../utils/challenge-authoring.util';
import { FieldHelpComponent } from '../field-help/field-help.component';
import { NumberStepperComponent } from '../number-stepper/number-stepper.component';
import {
  CHALLENGE_ITEM_EFFECTS,
  CHALLENGE_SETTINGS_DEFAULTS,
  ChallengeGradingMode,
  ChallengeScoreRounding,
  ChallengeSettings,
  ChallengeTimeLimitAction,
  EMPTY_SETTINGS_CONTEXT,
  SettingsContext,
  XpRange,
  parseXpInput,
  trackLoadedXpRange,
  xpValidationBounds,
  withXp,
} from '../../types/challenge-settings';

type ChallengeType = 'PRACTICAL' | 'THEORETICAL';
type IntegerField = 'timeLimitMinutes' | 'coins';

const INTEGER_RANGES: Record<IntegerField, { min: number; max: number }> = {
  timeLimitMinutes: { min: 1, max: 10080 },
  coins: { min: 0, max: 100000 },
};
const isOneOf = <Value extends string>(value: string, options: readonly Value[]): value is Value =>
  options.some(option => option === value);
const GRADING_MODES: readonly ChallengeGradingMode[] = ['AUTOMATIC', 'MIXED', 'MANUAL'];
const SCORE_ROUNDING_MODES: readonly ChallengeScoreRounding[] = ['HALF_UP', 'DOWN', 'NONE'];
const TIME_LIMIT_ACTIONS: readonly ChallengeTimeLimitAction[] = ['SUBMIT', 'CLOSE', 'MARK_LATE'];

/** Presentational controls for scoring, attempts and rewards. */
@Component({
  selector: 'app-challenge-rules-card',
  standalone: true,
  imports: [
    GenericButtonStyle,
    GenericFilterChips,
    GenericInput,
    GenericSelect,
    GenericSwitch,
    NumberStepperComponent,
    TPipe,
    FieldHelpComponent,
  ],
  templateUrl: './challenge-rules-card.component.html',
  styleUrl: './challenge-rules-card.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChallengeRulesCardComponent {
  private readonly i18n = inject(I18nPort);

  private readonly xpEdited = signal(false);
  private readonly loadedXpRange = signal<XpRange | null>(null);
  private readonly xpDraft = signal<string | null>(null);

  readonly settings = model<ChallengeSettings>({ ...CHALLENGE_SETTINGS_DEFAULTS });
  readonly approvalThreshold = model('60');
  /** `retries` is stored by the page as a string; the stepper displays attempts. */
  readonly retries = model('0');
  readonly context = input<SettingsContext>(EMPTY_SETTINGS_CONTEXT);
  readonly type = input<ChallengeType>('PRACTICAL');
  readonly disabled = input(false);
  readonly validationErrors = input<Record<string, string>>({});
  readonly aiPermission = input<CourseAiPermission>('none');
  /** The challenge cannot use AI at all (its node or its course says no): the field is not offered. */
  readonly aiHidden = input(false);
  readonly aiLocked = input(false);
  readonly evaluatorAvailable = input(false);
  readonly evaluatorReason = input('');
  readonly aiEvaluator = model(false);
  readonly aiRetry = output<void>();
  /**
   * Retries to choose from («Reintentos») instead of typing the attempts. A page that fixes the
   * choices passes them; without them the attempts stepper stays.
   */
  readonly retryChoices = input<readonly number[] | null>(null);
  /**
   * Most minutes per attempt. A page that sets it shows the time as a switch (off: no limit) and,
   * on, hours and minutes to combine up to this; without it the minutes stepper stays.
   */
  readonly timeLimitMax = input<number | null>(null);
  /** Minutes the switch gives back when it is turned on again. */
  private lastTimeLimit = 30;
  readonly timeHours = computed(() => Math.floor((this.timeLimit() ?? 0) / 60));
  readonly timeMinutes = computed(() => (this.timeLimit() ?? 0) % 60);
  readonly timeHourOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    const hours = Math.floor((this.timeLimitMax() ?? 0) / 60);
    return Array.from({ length: hours + 1 }, (_, count) => ({
      value: String(count),
      label: this.i18n.t('challengeCreate.rules.timeHoursOption', { count }),
    }));
  });
  readonly timeMinuteOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return Array.from({ length: 60 }, (_, count) => ({
      value: String(count),
      label: this.i18n.t('challengeCreate.rules.timeMinutesOption', { count }),
    }));
  });
  /** The cap in hours and minutes, for the note under the time. */
  readonly timeMaxParams = computed(() => {
    const max = this.timeLimitMax() ?? 0;
    return { hours: Math.floor(max / 60), minutes: max % 60 };
  });
  /** Shows the two AI uses as switches, each one on or off, instead of chips in a box. */
  readonly aiSwitches = input(false);
  /** Shows the store-items switch; a page that puts it on top of its item list hides it here. */
  readonly itemsField = input(true);

  /** The base XP could not be loaded: the field stays blocked, so the card says so. */
  readonly xpUnavailable = input(false);
  /** Asks the page to read the XP values again. */
  readonly xpRetry = output<void>();

  constructor() {
    trackLoadedXpRange(this.settings, this.context, this.xpEdited, this.loadedXpRange);
    let wasSingle: boolean | null = null;
    effect(() => {
      const single = Number(this.retries()) <= 0;
      const becameSingle = wasSingle === false && single;
      wasSingle = single;
      if (becameSingle && !this.disabled()) {
        untracked(() =>
          this.settings.update(current => ({
            ...current,
            cooldownMinutes: 0,
            retryPenaltyPercent: 0,
            countedAttempt: 'BEST',
          })),
        );
      }
    });
  }

  readonly gradingLocked = computed(() => this.type() === 'THEORETICAL');
  readonly approvalMax = computed(() => this.settings().maxScore);
  /** Experience the chosen difficulty allows, or the whole engine range while it is not known. */
  readonly xpRange = computed<XpRange>(() => xpRangeOrProductDefault(this.context().xpRange));
  readonly xpLabel = computed(() => {
    this.i18n.lang();
    return this.i18n.t(
      this.settings().xpSemantics === 'MAX_PROPORTIONAL'
        ? 'challengeCreate.rules.xpLabel'
        : 'challengeCreate.rules.xpFlatLabel',
    );
  });
  readonly attempts = computed(() => {
    const retries = Number(this.retries());
    return Number.isFinite(retries) ? Math.max(1, retries + 1) : 1;
  });
  readonly timeLimit = computed(() => this.settings().timeLimitMinutes);
  readonly xpHint = computed(() => {
    this.i18n.lang();
    const baseXp = this.context().baseXp;
    if (baseXp === null) return '';
    const settings = this.settings();
    const xp = settings.xp;
    const { min, max } = this.xpRange();
    if (xp !== null && settings.xpSemantics !== 'MAX_PROPORTIONAL')
      return this.i18n.t('challengeCreate.rules.xpFlatHint', { value: xp, min, max });
    return this.i18n.t(
      xp === null ? 'challengeCreate.rules.xpStandardHint' : 'challengeCreate.rules.xpChangedHint',
      { baseXp, min, max },
    );
  });
  readonly options = computed(() => {
    this.i18n.lang();
    return {
      gradingMode: this.optionsFor(
        ['AUTOMATIC', 'MIXED', 'MANUAL'],
        'challengeCreate.rules.grading',
      ),
      scoreRounding: this.optionsFor(
        ['HALF_UP', 'DOWN', 'NONE'],
        'challengeCreate.rules.roundingOption',
      ),
      onTimeLimit: this.optionsFor(
        ['SUBMIT', 'CLOSE', 'MARK_LATE'],
        'challengeCreate.rules.timeLimitAction',
      ),
    };
  });
  /** Experience typed; empty while the challenge keeps the base of its difficulty. */
  readonly xpPoints = computed(() => {
    const draft = this.xpDraft();
    if (draft !== null) return draft;
    const xp = this.settings().xp;
    return xp === null ? '' : String(xp);
  });
  /** The base of the difficulty, shown while the field is empty because that is what it gives. */
  readonly xpPlaceholder = computed(() => {
    const baseXp = this.context().baseXp;
    return baseXp === null ? '' : String(baseXp);
  });
  readonly coinsValue = computed(() => {
    const coins = this.settings().coins;
    return coins === null ? '' : String(coins);
  });
  /** Mirrors the engine settings validation formerly owned by ChallengeSettingsFormComponent. */
  readonly errors = computed<Record<string, string>>(() => {
    this.i18n.lang();
    const settings = this.settings();
    const t = (key: string, params?: I18nParams): string => this.i18n.t(key, params);
    const errors: Record<string, string> = {};

    for (const field of Object.keys(INTEGER_RANGES) as IntegerField[]) {
      const value = settings[field];
      if (value === null) continue;
      const { min, max } = INTEGER_RANGES[field];
      if (!Number.isInteger(value) || value < min || value > max) {
        errors[field] = t('challengeSettings.validation.range', { min, max });
      }
    }

    const draft = this.xpDraft();
    const invalidDraft = draft !== null && parseXpInput(draft) === undefined;
    const xpBounds = invalidDraft
      ? this.xpRange()
      : xpValidationBounds(
          settings.xp,
          this.context().xpRange,
          this.loadedXpRange(),
          this.xpEdited(),
          xpRangeOrProductDefault(null),
        );
    if (invalidDraft || xpBounds !== null)
      errors['xp'] = t('challengeSettings.validation.xpPoints', {
        min: xpBounds?.min ?? this.xpRange().min,
        maximum: xpBounds?.max ?? this.xpRange().max,
      });

    // The engine refuses items without any allowed effect.
    if (settings.itemsAllowed && settings.allowedItemEffects.length === 0) {
      errors['allowedItemEffects'] = t('challengeSettings.validation.effectsRequired');
    }

    return errors;
  });
  /** Whether any setting would be rejected on save. */
  readonly hasErrors = computed(() => Object.keys(this.errors()).length > 0);

  updateGradingMode(value: string): void {
    if (this.gradingLocked() || !isOneOf(value, GRADING_MODES)) return;
    this.updateSettings({ gradingMode: value });
  }

  updateRounding(value: string): void {
    if (!isOneOf(value, SCORE_ROUNDING_MODES)) return;
    this.updateSettings({ scoreRounding: value });
  }

  updateThreshold(value: string): void {
    this.approvalThreshold.set(value);
  }

  updateCoins(value: string): void {
    const parsed = value.trim() === '' ? null : Number(value);
    if (parsed === null || Number.isFinite(parsed)) this.updateSettings({ coins: parsed });
  }

  /** Stores the typed experience as is; empty goes back to the base of the difficulty. */
  updateXp(value: unknown): void {
    const text =
      value === null
        ? ''
        : typeof value === 'string' || typeof value === 'number'
          ? String(value)
          : null;
    if (text === null) return;
    this.xpDraft.set(text);
    const xp = parseXpInput(value);
    this.xpEdited.set(true);
    if (xp === undefined) return;
    this.settings.update(current => withXp(current, xp));
  }

  updateAttempts(value: number | null): void {
    if (value !== null) this.retries.set(String(Math.max(0, Math.trunc(value) - 1)));
  }

  /** The retry choices, plus the value already held when it is not one of them (an edit). */
  readonly retryOptions = computed<GenericSelectOption[]>(() => {
    const current = Number(this.retries());
    const held = Number.isInteger(current) && current >= 0 ? [current] : [];
    return [...new Set([...(this.retryChoices() ?? []), ...held])]
      .sort((a, b) => a - b)
      .map(value => ({ value: String(value), label: String(value) }));
  });

  setRetries(value: string): void {
    if (/^\d+$/.test(value)) this.retries.set(value);
  }

  /** The time switch: off is no limit; on gives back the time last set, or half an hour. */
  setTimeLimitOn(on: boolean): void {
    if (!on) {
      // A zero is not worth giving back: the switch then returns to the time before it.
      const current = this.timeLimit();
      if (current) this.lastTimeLimit = current;
      this.updateTimeLimit(null);
      return;
    }
    this.updateTimeLimit(Math.min(this.lastTimeLimit, this.timeLimitMax() ?? Infinity));
  }

  setTimeHours(value: string): void {
    this.setTimeParts(Number(value), this.timeMinutes());
  }

  setTimeMinutes(value: string): void {
    this.setTimeParts(this.timeHours(), Number(value));
  }

  /** Hours and minutes back into minutes, within the maximum. Zero stays, flagged as an error. */
  private setTimeParts(hours: number, minutes: number): void {
    if (!Number.isInteger(hours) || !Number.isInteger(minutes)) return;
    this.updateTimeLimit(Math.min(hours * 60 + minutes, this.timeLimitMax() ?? Infinity));
  }

  /** One AI use switched on or off; the other keeps its state. */
  setAiUse(use: 'tutor' | 'evaluator', on: boolean): void {
    const uses = new Set(this.aiUses());
    if (on) uses.add(use);
    else uses.delete(use);
    this.setAiUses([...uses]);
  }

  updateTimeLimit(value: number | null): void {
    this.settings.update(current => ({
      ...current,
      timeLimitMinutes: value,
      onTimeLimit: value === null ? null : (current.onTimeLimit ?? this.defaultTimeLimitAction()),
    }));
  }

  updateTimeLimitAction(value: string): void {
    if (this.timeLimit() === null || !isOneOf(value, TIME_LIMIT_ACTIONS)) return;
    this.updateSettings({ onTimeLimit: value });
  }

  defaultAction(): ChallengeTimeLimitAction {
    return this.defaultTimeLimitAction();
  }

  updateItemsAllowed(allowed: boolean): void {
    this.settings.update(current =>
      allowed
        ? {
            ...current,
            itemsAllowed: true,
            // The engine refuses items without an allowed effect: switching them on allows all.
            allowedItemEffects: current.allowedItemEffects.length
              ? current.allowedItemEffects
              : CHALLENGE_ITEM_EFFECTS.map(effect => effect.alias),
          }
        : { ...current, itemsAllowed: false, allowedItemEffects: [], maxItemsPerAttempt: null },
    );
  }

  readonly aiDisabled = computed(
    () => this.disabled() || this.aiLocked() || this.aiPermission() !== 'allowed',
  );
  readonly evaluatorDisabled = computed(() => this.aiDisabled() || !this.evaluatorAvailable());

  /** Visible reason the Evaluator chip is unavailable; the locked/denied notice already explains the rest. */
  readonly evaluatorReasonText = computed(() => {
    this.i18n.lang();
    const reason = this.evaluatorReason();
    if (!reason || this.aiLocked() || this.aiPermission() !== 'allowed') return undefined;
    const key = reason.includes('.') ? reason : `challengeCreate.rules.aiEvaluatorReason.${reason}`;
    return this.i18n.t(key);
  });

  readonly aiHintKey = computed(() => {
    if (this.aiLocked()) {
      return 'challengeCreate.rules.aiEditLocked';
    }
    switch (this.aiPermission()) {
      case 'checking':
        return 'challengeCreate.rules.aiChecking';
      case 'allowed':
        return 'challengeCreate.rules.aiHelp';
      case 'denied':
        return 'challengeCreate.rules.aiDenied';
      case 'unknown':
        return 'challengeCreate.rules.aiUnknown';
      case 'none':
      default:
        return 'challengeCreate.rules.aiNoCourse';
    }
  });

  /** The AI block shows its reason on screen instead of in the field help while it cannot be used. */
  readonly aiNotice = computed(() => this.aiLocked() || this.aiPermission() !== 'allowed');
  readonly aiHintText = computed(() => {
    this.i18n.lang();
    return this.i18n.t(this.aiHintKey());
  });

  /** Where the AI is used: the Tutor follows `llm_allowed`, the Evaluator travels on its own. */
  readonly aiUses = computed(() => [
    ...(this.settings().llmAllowed ? ['tutor'] : []),
    ...(this.aiEvaluator() ? ['evaluator'] : []),
  ]);
  readonly aiUseOptions = computed<GenericFilterChipOption[]>(() => {
    this.i18n.lang();
    return [
      {
        value: 'tutor',
        label: this.i18n.t('challengeCreate.rules.aiTutor'),
        disabled: this.aiDisabled(),
      },
      {
        value: 'evaluator',
        label: this.i18n.t('challengeCreate.rules.aiEvaluator'),
        disabled: this.evaluatorDisabled(),
      },
    ];
  });

  setAiUses(uses: string[]): void {
    const tutor = uses.includes('tutor');
    const evaluator = uses.includes('evaluator');
    if (!this.aiDisabled() && tutor !== this.settings().llmAllowed) {
      this.settings.update(current => ({ ...current, llmAllowed: tutor }));
    }
    if (!this.evaluatorDisabled() && evaluator !== this.aiEvaluator()) {
      this.aiEvaluator.set(evaluator);
    }
  }

  readonly canRetryAi = computed(() => this.aiPermission() === 'unknown' && !this.aiLocked());

  retryAiPermission(): void {
    if (this.canRetryAi()) {
      this.aiRetry.emit();
    }
  }

  private updateSettings(patch: Partial<ChallengeSettings>): void {
    this.settings.update(current => ({ ...current, ...patch }));
  }

  private defaultTimeLimitAction(): ChallengeTimeLimitAction {
    return this.type() === 'THEORETICAL' ? 'SUBMIT' : 'MARK_LATE';
  }

  private optionsFor(
    values: readonly string[],
    prefix: string,
  ): { value: string; label: string }[] {
    return values.map(value => ({ value, label: this.i18n.t(`${prefix}.${value}`) }));
  }
}
