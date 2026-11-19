import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericConfirmModal,
  GenericSkeleton,
} from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import { TeacherRulesService } from '../../data-access/teacher-rules-api';
import { teacherRuleProblem, TeacherRuleProblem } from '../../data-access/teacher-rules.problem';
import { shortId, TeacherRule, TeacherRuleList } from '../../data-access/teacher-rules.models';

/**
 * "Reglas del docente" of a course: the rules the teacher approved for the evaluator (text,
 * criterion, state, origin and version), the way to take one out with a confirmation, and the
 * notice to calibrate again when a rule was approved and the calibration does not have it yet.
 */
@Component({
  selector: 'app-teacher-rules-panel',
  imports: [
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericConfirmModal,
    GenericSkeleton,
    TPipe,
  ],
  templateUrl: './teacher-rules-panel.component.html',
  styleUrl: './teacher-rules-panel.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TeacherRulesPanelComponent {
  private readonly service = inject(TeacherRulesService);

  readonly courseId = input.required<string>();
  /** Whether the person may take rules out; otherwise the list only informs. */
  readonly canWrite = input(false);
  /** Whether a rule was approved and the calibration in force does not have it yet. */
  readonly needsRecalibration = input(false);
  /** Changes when a rule was decided elsewhere on the page, to read the list again. */
  readonly refreshKey = input<unknown>(null);

  readonly loading = signal(true);
  readonly failure = signal<TeacherRuleProblem | null>(null);
  readonly list = signal<TeacherRuleList | null>(null);
  /** A rule asked to retire, waiting for the confirmation. */
  readonly retiring = signal<TeacherRule | null>(null);
  readonly busy = signal(false);
  readonly retireFailure = signal<TeacherRuleProblem | null>(null);
  /** Whether retiring a rule left the calibration out of date. */
  private readonly retiredRecalibrate = signal(false);
  readonly recalibrate = computed(() => this.needsRecalibration() || this.retiredRecalibrate());

  readonly rules = computed(() => this.list()?.items ?? []);
  readonly confirmOpen = computed(() => this.retiring() !== null);

  constructor() {
    effect(() => {
      this.refreshKey();
      this.load(this.courseId());
    });
  }

  retry(): void {
    this.load(this.courseId());
  }

  askRetire(rule: TeacherRule): void {
    this.retireFailure.set(null);
    this.retiring.set(rule);
  }

  cancelRetire(): void {
    if (!this.busy()) this.retiring.set(null);
  }

  confirmRetire(): void {
    const rule = this.retiring();
    if (!rule || this.busy()) return;
    this.busy.set(true);
    this.service.decide(this.courseId(), rule.id, { action: 'RETIRE' }).subscribe({
      next: answer => {
        this.busy.set(false);
        this.retiring.set(null);
        if (answer.recalibration_required) this.retiredRecalibrate.set(true);
        this.load(this.courseId());
      },
      error: (failure: unknown) => {
        this.busy.set(false);
        this.retiring.set(null);
        this.retireFailure.set(teacherRuleProblem(failure));
      },
    });
  }

  /** @param rule a rule @returns the first eight characters of the case it came from */
  origin(rule: TeacherRule): string {
    return shortId(rule.origin_attempt_id);
  }

  private load(courseId: string): void {
    this.loading.set(true);
    this.failure.set(null);
    this.service.list(courseId).subscribe({
      next: list => {
        this.list.set(list);
        this.loading.set(false);
      },
      error: (failure: unknown) => {
        this.failure.set(teacherRuleProblem(failure));
        this.loading.set(false);
      },
    });
  }
}
