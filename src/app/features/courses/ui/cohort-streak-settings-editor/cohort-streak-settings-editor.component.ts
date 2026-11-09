import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  output,
  signal,
} from '@angular/core';

import {
  GenericButton,
  GenericCallout,
<<<<<<< HEAD
=======
  GenericCombobox,
>>>>>>> origin/develop
  GenericConfirmModal,
  GenericInput,
  GenericSelect,
  GenericSelectOption,
  GenericSwitch,
} from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
<<<<<<< HEAD
=======
import { HelpHintComponent } from '../../../../core/ui/help-hint/help-hint.component';
import type { HelpTopic } from '../../../../core/ui/help-hint/help-hint.models';
import { COURSES_HELP_TOPICS } from '../../help-topics';
>>>>>>> origin/develop
import { CohortStreakSettings } from '../../data-access/course-streaks.models';
import {
  STREAK_FIELDS,
  STREAK_GROUPS,
  StreakNumericField,
  StreakSettingsGroup,
  streakFieldMinimum,
  streakSettingsDraft,
  streakSettingsErrors,
  streakSettingsPayload,
} from '../../data-access/course-streaks.view';
<<<<<<< HEAD
=======
import { timezoneOptions } from '../../data-access/timezone-options';
>>>>>>> origin/develop

/** Presentational editor; emits the complete validated settings without performing HTTP calls. */
@Component({
  selector: 'app-cohort-streak-settings-editor',
  imports: [
    GenericButton,
    GenericCallout,
<<<<<<< HEAD
=======
    GenericCombobox,
>>>>>>> origin/develop
    GenericConfirmModal,
    GenericInput,
    GenericSelect,
    GenericSwitch,
<<<<<<< HEAD
=======
    HelpHintComponent,
>>>>>>> origin/develop
    TPipe,
  ],
  templateUrl: './cohort-streak-settings-editor.component.html',
  styleUrl: './cohort-streak-settings-editor.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CohortStreakSettingsEditorComponent {
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  readonly settings = input.required<CohortStreakSettings>();
  readonly readOnly = input(false);
  readonly saving = input(false);
  readonly mutationError = input('');
  readonly serverFields = input<ReadonlySet<string>>(new Set());
  readonly save = output<CohortStreakSettings>();
  readonly changed = output<void>();
  readonly invalidSubmitted = output<void>();
  readonly draft = linkedSignal(() => streakSettingsDraft(this.settings()));
  readonly dirty = computed(
    () => JSON.stringify(this.draft()) !== JSON.stringify(streakSettingsDraft(this.settings())),
  );
  readonly errors = computed(() => streakSettingsErrors(this.draft()));
  readonly touched = linkedSignal(() => {
    this.settings();
    return new Set<string>();
  });
  readonly submitted = linkedSignal(() => {
    this.settings();
    return false;
  });
  readonly groups = STREAK_GROUPS;
<<<<<<< HEAD
  readonly fields = STREAK_FIELDS;
=======
  protected readonly help = COURSES_HELP_TOPICS;
  /** Help beside each streak, explaining its harder fields. */
  protected readonly groupHelp: Readonly<Record<StreakSettingsGroup, HelpTopic>> = {
    dailyGoal: COURSES_HELP_TOPICS.streakDailyGoal,
    dailyStreak: COURSES_HELP_TOPICS.streakDailyStreak,
    challengeStreak: COURSES_HELP_TOPICS.streakChallengeStreak,
  };
  readonly fields = STREAK_FIELDS;
  /** The zones to pick from, always including the one the draft holds. */
  readonly timezoneOptions = computed(() => timezoneOptions(this.draft().timezone));
>>>>>>> origin/develop
  readonly leaveOpen = signal(false);
  private pendingLeave: Promise<boolean> | null = null;
  private resolveLeave: ((allow: boolean) => void) | null = null;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.finishLeave(false));
    effect(() => {
      const fields = this.serverFields();
      if (fields.size) this.focusInvalidField();
    });
  }

  readonly minimum = streakFieldMinimum;

  updateTimezone(value: string): void {
    if (this.locked()) return;
    this.draft.update(draft => ({ ...draft, timezone: value }));
    this.touch('timezone');
  }

  updateRule(value: string): void {
    if (this.locked()) return;
    this.draft.update(draft => ({ ...draft, dayRule: value }));
    this.touch('dailyStreak.dayRule');
  }

  updateEnabled(group: StreakSettingsGroup, enabled: boolean): void {
    if (this.locked()) return;
    this.draft.update(draft => ({
      ...draft,
      groups: { ...draft.groups, [group]: { ...draft.groups[group], enabled } },
    }));
    this.changed.emit();
  }

  updateNumber(group: StreakSettingsGroup, field: StreakNumericField, value: string): void {
    if (this.locked()) return;
    this.draft.update(draft => ({
      ...draft,
      groups: {
        ...draft.groups,
        [group]: {
          ...draft.groups[group],
          values: { ...draft.groups[group].values, [field]: value },
        },
      },
    }));
    this.touch(`${group}.${field}`);
  }

  fieldError(path: string): string {
    if (this.serverFields().has(path)) return 'courses.streaks.validation.server';
    return this.submitted() || this.touched().has(path) ? (this.errors()[path] ?? '') : '';
  }

  submit(): void {
    if (this.locked() || !this.dirty()) return;
    this.submitted.set(true);
    const payload = streakSettingsPayload(this.draft());
    if (!payload) {
      this.invalidSubmitted.emit();
      // Disclosures render on the next change detection; focus then follows the visible error.
      this.focusInvalidField();
      return;
    }
    this.save.emit(payload);
  }

  discard(): void {
    if (this.locked()) return;
    this.draft.set(streakSettingsDraft(this.settings()));
    this.touched.set(new Set());
    this.submitted.set(false);
    this.changed.emit();
  }

  locked(): boolean {
    return this.readOnly() || this.saving();
  }

  canLeave(): boolean | Promise<boolean> {
    if (this.saving()) return false;
    if (!this.dirty() || this.readOnly()) return true;
    if (this.pendingLeave) return this.pendingLeave;
    this.leaveOpen.set(true);
    this.pendingLeave = new Promise(resolve => {
      this.resolveLeave = resolve;
    });
    return this.pendingLeave;
  }

  finishLeave(allow: boolean): void {
    const resolve = this.resolveLeave;
    this.resolveLeave = null;
    this.pendingLeave = null;
    this.leaveOpen.set(false);
    resolve?.(allow);
  }

  private focusInvalidField(): void {
    afterNextRender(
      () => this.element.nativeElement.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(),
      { injector: this.injector },
    );
  }

  private touch(path: string): void {
    this.touched.update(current => new Set([...current, path]));
    this.changed.emit();
  }

  /** Options are supplied translated by the template, keeping this component free of services. */
  ruleOptions(anyPassed: string, dailyGoal: string): GenericSelectOption[] {
    return [
      { value: 'ANY_PASSED', label: anyPassed },
      { value: 'DAILY_GOAL', label: dailyGoal },
    ];
  }
}
