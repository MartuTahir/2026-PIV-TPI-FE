import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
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
  GenericSwitch,
} from '@2026-p4-fe/ui';

import { I18nParams, I18nPort, TPipe } from '../../../../core/i18n';
import { CourseAiPermission } from '../../utils/course-ai-permission';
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
} from '../../types/challenge-settings';

type ChallengeType = 'PRACTICAL' | 'THEORETICAL';
type IntegerField = 'timeLimitMinutes' | 'coins';

/** Most experience points the engine accepts (`SettingsValidation.MAX_XP`). */
const MAX_XP_POINTS = 100_000;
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
  ],
  templateUrl: './challenge-rules-card.component.html',
  styleUrl: './challenge-rules-card.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChallengeRulesCardComponent {
  private readonly i18n = inject(I18nPort);

  readonly settings = model<ChallengeSettings>({ ...CHALLENGE_SETTINGS_DEFAULTS });
  readonly approvalThreshold = model('60');
  /** `retries` is stored by the page as a string; the stepper displays attempts. */
  readonly retries = model('0');
  readonly context = input<SettingsContext>(EMPTY_SETTINGS_CONTEXT);
  readonly type = input<ChallengeType>('PRACTICAL');
  readonly disabled = input(false);
  readonly validationErrors = input<Record<string, string>>({});
  readonly aiPermission = input<CourseAiPermission>('none');
  readonly aiLocked = input(false);
  readonly evaluatorAvailable = input(false);
  readonly evaluatorReason = input('');
  readonly aiEvaluator = model(false);
  readonly aiRetry = output<void>();

  constructor() {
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
  readonly xpMaximum = computed(() => {
    return this.context().baseXp === null ? undefined : MAX_XP_POINTS;
  });
  readonly attempts = computed(() => {
    const retries = Number(this.retries());
    return Number.isFinite(retries) ? Math.max(1, retries + 1) : 1;
  });
  readonly timeLimit = computed(() => this.settings().timeLimitMinutes);
  readonly gradingHint = computed(() => {
    this.i18n.lang();
    return this.i18n.t(`challengeCreate.rules.gradingHelp.${this.settings().gradingMode}`);
  });
  readonly roundingHint = computed(() => {
    this.i18n.lang();
    return this.i18n.t(`challengeCreate.rules.roundingHelp.${this.settings().scoreRounding}`);
  });
  readonly xpHint = computed(() => {
    this.i18n.lang();
    const baseXp = this.context().baseXp;
    if (baseXp === null) return '';
    const standard = this.xpPoints() === String(baseXp);
    return this.i18n.t(
      standard ? 'challengeCreate.rules.xpStandardHint' : 'challengeCreate.rules.xpChangedHint',
      { baseXp },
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
  readonly xpPoints = computed(() => {
    const baseXp = this.context().baseXp;
    return baseXp === null ? '' : String(this.settings().xp ?? baseXp);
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

    // The engine stores flat experience points (`settings.xp`), not a multiplier of the base.
    const xp = settings.xp;
    if (xp !== null && (!Number.isInteger(xp) || xp < 0 || xp > MAX_XP_POINTS)) {
      errors['xpMultiplier'] = t('challengeSettings.validation.xpPoints', {
        maximum: MAX_XP_POINTS,
      });
    }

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

  updateXp(value: string): void {
    const baseXp = this.context().baseXp;
    if (baseXp === null) return;
    const points = value.trim() === '' ? baseXp : Number(value);
    if (!Number.isFinite(points)) return;
    // Empty, or the base itself, leaves the points unset so the engine gives the difficulty base.
    this.updateSettings({ xp: points === baseXp ? null : points });
  }

  updateAttempts(value: number | null): void {
    if (value !== null) this.retries.set(String(Math.max(0, Math.trunc(value) - 1)));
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
