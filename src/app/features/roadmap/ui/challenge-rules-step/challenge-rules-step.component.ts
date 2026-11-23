import {
  ChangeDetectionStrategy,
  Component,
  booleanAttribute,
  computed,
  effect,
  inject,
  input,
  model,
  output,
  signal,
  untracked,
} from '@angular/core';

import {
  GenericButton,
  GenericDisclosure,
  GenericInput,
  GenericSectionCard,
  GenericCarousel,
  type GenericCarouselOption,
  GenericSelect,
  type GenericSelectOption,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import type { ChallengeDifficulty } from '../../../challenges/types/challenge-response';
import {
  CHALLENGE_CORRECTION_RELEASE_OPTIONS,
  CHALLENGE_ITEM_EFFECTS,
  type ChallengeSettings,
  type ChallengeTimeLimitAction,
} from '../../../challenges/types/challenge-settings';

type RulesChallengeType = 'PRACTICAL' | 'THEORETICAL';

const DIFFICULTIES: readonly ChallengeDifficulty[] = ['BASIC', 'MEDIUM', 'ADVANCED'];
const GRADING_MODES = ['AUTOMATIC', 'MIXED', 'MANUAL'] as const;
const ROUNDING_MODES = ['HALF_UP', 'DOWN', 'NONE'] as const;
const TIME_LIMIT_ACTIONS = ['SUBMIT', 'CLOSE', 'MARK_LATE'] as const;
/** Minutes per attempt offered in the time select; the course maximum trims the list. */
const TIME_CHOICES: readonly number[] = [15, 30, 45, 60, 90, 120, 180];
/** Value of the time select that means no limit. */
const NO_TIME = 'none';

const isOneOf = <Value extends string>(value: string, options: readonly Value[]): value is Value =>
  options.some(option => option === value);

/**
 * Step 2 («Reglas») of the new challenge wizard, laid out as the Figma screens 2.4a–2.4c: the
 * difficulty, pass mark, rounding, grading (practical only) and store items in one row, then the
 * allowed items, the attempts and time, and the AI, each in its own disclosure.
 *
 * Presentational: the page owns the form. The item picker, the lives select and the AI field come
 * from the page through the `rulesItems`, `rulesLives` and `rulesAi` slots, so their logic stays
 * where it lives today.
 */
@Component({
  selector: 'app-challenge-rules-step',
  imports: [
    GenericButton,
    GenericDisclosure,
    GenericInput,
    GenericSectionCard,
    GenericCarousel,
    GenericSelect,
    TPipe,
  ],
  templateUrl: './challenge-rules-step.component.html',
  styleUrl: './challenge-rules-step.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChallengeRulesStepComponent {
  private readonly i18n = inject(I18nPort);

  readonly type = input<RulesChallengeType>('THEORETICAL');
  readonly headingLevel = input<2 | 3 | 4 | 5 | 6>(3);
  readonly difficulty = model<ChallengeDifficulty>('MEDIUM');
  /** XP each difficulty gives in this course; null hides the number for that difficulty. */
  readonly xpByDifficulty = input<Readonly<Record<ChallengeDifficulty, number | null>>>({
    BASIC: null,
    MEDIUM: null,
    ADVANCED: null,
  });
  readonly approvalThreshold = model('60');
  readonly approvalThresholdError = input('');
  readonly settings = model.required<ChallengeSettings>();
  /** Attempts that do not take a life, kept as a string like the rest of the form. */
  readonly retries = model('0');
  readonly retryChoices = input<readonly number[]>([]);
  readonly retriesError = input('');
  /** Most minutes per attempt; null leaves every time choice. */
  readonly timeLimitMax = input<number | null>(null);
  /** An exam requires a time per attempt: marks the select required and opens its disclosure when unset. */
  readonly timeLimitRequired = input(false);
  /** Validation error shown on the time limit select (marks aria-invalid and opens the disclosure). */
  readonly timeLimitError = input('');
  /** Open state of the «Intentos y tiempo» disclosure; unfolds when exam time is needed or invalid. */
  readonly attemptsOpen = signal(false);
  /** The lives option the page shows, for the attempts summary. */
  readonly livesLabel = input('');
  readonly showLives = input(true);
  /** False with «no consume vida»: there is no attempt to take without losing a life. */
  readonly retriesShown = input(true);
  /** An exam allows no items: the select stays on «No permitir». */
  readonly itemsLocked = input(false);
  /** Whether the course has AI; without it the «Inteligencia artificial» section is not shown. */
  readonly aiShown = input(true);
  readonly disabled = input(false);
  readonly readOnly = input(false, { transform: booleanAttribute });
  /** Node-only scope when editing: disables challenge-owned fields while keeping node overrides editable. */
  readonly nodeScope = input(false, { transform: booleanAttribute });
  /** Overrides `settings().itemsAllowed` when the node scope controls its own item toggle. */
  readonly itemsAllowed = input<boolean | null>(null);
  /** Overrides the allowed-items disclosure summary (e.g. node override count and inheritance). */
  readonly itemsSummaryText = input('');
  /** Overrides the headerEnd reset action i18n key (e.g. inherit all node rules). */
  readonly resetLabel = input('');
  /** Disables the headerEnd reset action independently of the step's controls. */
  readonly resetDisabled = input(false);
  readonly controlsDisabled = computed(() => this.disabled() || this.readOnly());
  readonly challengeControlsDisabled = computed(() => this.controlsDisabled() || this.nodeScope());
  readonly effectiveItemsAllowed = computed(
    () => this.itemsAllowed() ?? this.settings().itemsAllowed,
  );

  /** «Permitir» or «No permitir» store items: the page keeps the effects chosen before. */
  readonly itemsAllowedChange = output<boolean>();
  /** «Volver a los valores por defecto». */
  readonly resetDefaults = output<void>();

  constructor() {
    effect(() => {
      if (this.timeLimitError() || (this.timeLimitRequired() && this.timeLimit() === null)) {
        untracked(() => this.attemptsOpen.set(true));
      }
    });
  }

  /** Unfolds «Intentos y tiempo», e.g. when re-submitting an invalid step after collapsing it. */
  openAttempts(): void {
    this.attemptsOpen.set(true);
  }

  readonly difficultyOptions = computed<GenericCarouselOption[]>(() => {
    this.i18n.lang();
    const xp = this.xpByDifficulty();
    return DIFFICULTIES.map(value => ({
      value,
      label:
        xp[value] === null
          ? this.i18n.t(`challengeNodeCreate.rulesStep.difficulty.${value}`)
          : this.i18n.t('challengeNodeCreate.rulesStep.difficultyXp', {
              name: this.i18n.t(`challengeNodeCreate.rulesStep.difficulty.${value}`),
              xp: xp[value],
            }),
    }));
  });

  /** «Aprueba con más de 60 sobre 100.», only while the typed mark is a valid one. */
  readonly thresholdHint = computed(() => {
    this.i18n.lang();
    const raw = this.approvalThreshold().trim();
    const value = Number(raw);
    const max = this.settings().maxScore;
    if (raw === '' || !Number.isInteger(value) || value < 0 || value > max) return '';
    return this.i18n.t(
      this.settings().thresholdInclusive
        ? 'challengeNodeCreate.rulesStep.thresholdAtLeast'
        : 'challengeNodeCreate.rulesStep.thresholdOver',
      { value, max },
    );
  });

  readonly roundingOptions = computed(() =>
    this.optionsFor(ROUNDING_MODES, 'challengeCreate.rules.roundingOption'),
  );
  readonly correctionReleaseOptions = computed(() =>
    this.optionsFor(
      CHALLENGE_CORRECTION_RELEASE_OPTIONS,
      'challengeCreate.rules.correctionRelease',
    ),
  );
  readonly gradingOptions = computed(() =>
    this.optionsFor(GRADING_MODES, 'challengeCreate.rules.grading'),
  );
  readonly timeActionOptions = computed(() =>
    this.optionsFor(TIME_LIMIT_ACTIONS, 'challengeCreate.rules.timeLimitAction'),
  );
  readonly itemsOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return [
      { value: 'on', label: this.i18n.t('challengeNodeCreate.rulesStep.itemsAllow') },
      { value: 'off', label: this.i18n.t('challengeNodeCreate.rulesStep.itemsDeny') },
    ];
  });

  /** The retry choices, plus the value already held when it is not one of them. */
  readonly retryOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    const current = Number(this.retries());
    const held = Number.isInteger(current) && current >= 0 ? [current] : [];
    return [...new Set([...this.retryChoices(), ...held])]
      .sort((a, b) => a - b)
      .map(value => ({ value: String(value), label: this.retriesLabel(value) }));
  });

  readonly timeLimit = computed(() => this.settings().timeLimitMinutes);
  readonly timeValue = computed(() => {
    const minutes = this.timeLimit();
    return minutes === null ? NO_TIME : String(minutes);
  });
  /** No limit and the fixed choices up to the maximum, plus a time the challenge already had. */
  readonly timeOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    const max = this.timeLimitMax() ?? Infinity;
    const current = this.timeLimit();
    const minutes = TIME_CHOICES.filter(choice => choice <= max);
    if (current !== null && current > 0 && !minutes.includes(current)) minutes.push(current);
    return [
      { value: NO_TIME, label: this.i18n.t('challengeNodeCreate.rulesStep.time.none') },
      ...minutes
        .sort((a, b) => a - b)
        .map(value => ({ value: String(value), label: this.timeLabel(value) })),
    ];
  });

  readonly itemsSummary = computed(() => {
    this.i18n.lang();
    return this.i18n.t('entityEditor.itemList.allowedCount', {
      count: CHALLENGE_ITEM_EFFECTS.filter(effect =>
        this.settings().allowedItemEffects.some(
          allowed => allowed === effect.alias || allowed === effect.wireCode,
        ),
      ).length,
      total: CHALLENGE_ITEM_EFFECTS.length,
    });
  });

  /** «Consume una vida si desaprueba · ningún intento sin perder vida · sin límite de tiempo». */
  readonly attemptsSummary = computed(() => {
    this.i18n.lang();
    const retries = Number(this.retries());
    const minutes = this.timeLimit();
    return [
      this.livesLabel(),
      !this.retriesShown()
        ? ''
        : retries > 0
          ? this.i18n.t('challengeNodeCreate.rulesStep.summary.retries', { count: retries })
          : this.i18n.t('challengeNodeCreate.rulesStep.summary.noRetries'),
      minutes === null
        ? this.i18n.t('challengeNodeCreate.rulesStep.summary.noTime')
        : this.i18n.t('challengeNodeCreate.rulesStep.summary.time', {
            time: this.timeLabel(minutes),
          }),
    ]
      .filter(Boolean)
      .join(' · ');
  });

  setDifficulty(value: string): void {
    if (isOneOf(value, DIFFICULTIES)) this.difficulty.set(value);
  }

  setRounding(value: string): void {
    if (isOneOf(value, ROUNDING_MODES)) this.patch({ scoreRounding: value });
  }

  setCorrectionRelease(value: string): void {
    if (this.type() === 'THEORETICAL' && isOneOf(value, CHALLENGE_CORRECTION_RELEASE_OPTIONS)) {
      this.patch({ correctionRelease: value });
    }
  }

  setGrading(value: string): void {
    if (this.type() === 'PRACTICAL' && isOneOf(value, GRADING_MODES)) {
      this.patch({ gradingMode: value });
    }
  }

  setItemsAllowed(value: string): void {
    this.itemsAllowedChange.emit(value === 'on');
  }

  setRetries(value: string): void {
    if (!/^\d+$/.test(value)) return;
    this.retries.set(value);
    if (this.nodeScope()) return;
    // With no free attempt left, the retry penalties lose their meaning, as on the rules card.
    if (Number(value) === 0) {
      this.patch({ cooldownMinutes: 0, retryPenaltyPercent: 0, countedAttempt: 'BEST' });
    }
  }

  setTime(value: string): void {
    if (value === NO_TIME) {
      this.patch(
        this.nodeScope()
          ? { timeLimitMinutes: null }
          : { timeLimitMinutes: null, onTimeLimit: null },
      );
      return;
    }
    const minutes = Number(value);
    if (!Number.isInteger(minutes) || minutes <= 0) return;
    this.settings.update(current =>
      this.nodeScope()
        ? { ...current, timeLimitMinutes: minutes }
        : {
            ...current,
            timeLimitMinutes: minutes,
            onTimeLimit: current.onTimeLimit ?? this.defaultTimeAction(),
          },
    );
  }

  setTimeAction(value: string): void {
    if (this.timeLimit() !== null && isOneOf(value, TIME_LIMIT_ACTIONS)) {
      this.patch({ onTimeLimit: value });
    }
  }

  /** The action shown while there is no time: the one a time would start with. */
  defaultTimeAction(): ChallengeTimeLimitAction {
    return this.type() === 'THEORETICAL' ? 'SUBMIT' : 'MARK_LATE';
  }

  private retriesLabel(value: number): string {
    return value === 0 ? this.i18n.t('challengeNodeCreate.rulesStep.retriesNone') : String(value);
  }

  private timeLabel(minutes: number): string {
    const hours = Math.floor(minutes / 60);
    const rest = minutes % 60;
    if (hours === 0) return this.i18n.t('challengeNodeCreate.rulesStep.time.minutes', { minutes });
    if (rest === 0) {
      return this.i18n.t(
        hours === 1
          ? 'challengeNodeCreate.rulesStep.time.hour'
          : 'challengeNodeCreate.rulesStep.time.hours',
        { hours },
      );
    }
    return this.i18n.t('challengeNodeCreate.rulesStep.time.hoursMinutes', {
      hours,
      minutes: rest,
    });
  }

  private patch(change: Partial<ChallengeSettings>): void {
    this.settings.update(current => ({ ...current, ...change }));
  }

  private optionsFor(values: readonly string[], prefix: string): GenericSelectOption[] {
    this.i18n.lang();
    return values.map(value => ({ value, label: this.i18n.t(`${prefix}.${value}`) }));
  }
}
