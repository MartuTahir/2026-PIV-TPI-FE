import { ChangeDetectionStrategy, Component, effect, inject, input, signal } from '@angular/core';

import { GenericBadge, GenericButton, GenericCallout, GenericSkeleton } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import { RegionalFormatService } from '../../../../core/format';
import { TeacherRulesService } from '../../data-access/teacher-rules-api';
import { teacherRuleProblem, TeacherRuleProblem } from '../../data-access/teacher-rules.problem';
import {
  shortId,
  VerificationCandidate,
  VerificationCandidateList,
} from '../../data-access/teacher-rules.models';

/**
 * The cases the teacher already resolved that can check a calibration, each one valid or invalid
 * (the transcript of its source is missing), with a warning when some cannot be used or there are
 * more than the twelve that fit.
 */
@Component({
  selector: 'app-verification-candidates-panel',
  imports: [GenericBadge, GenericButton, GenericCallout, GenericSkeleton, TPipe],
  templateUrl: './verification-candidates-panel.component.html',
  styleUrl: './verification-candidates-panel.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class VerificationCandidatesPanelComponent {
  private readonly service = inject(TeacherRulesService);
  private readonly regional = inject(RegionalFormatService);

  readonly courseId = input.required<string>();

  readonly loading = signal(true);
  readonly failure = signal<TeacherRuleProblem | null>(null);
  readonly list = signal<VerificationCandidateList | null>(null);

  constructor() {
    effect(() => {
      this.load(this.courseId());
    });
  }

  retry(): void {
    this.load(this.courseId());
  }

  /** @param candidate a case @returns the first eight characters of its attempt */
  label(candidate: VerificationCandidate): string {
    return shortId(candidate.attempt_id);
  }

  /** @param candidate a case @returns the day it was resolved, as the person reads dates */
  resolvedOn(candidate: VerificationCandidate): string {
    const date = new Date(candidate.resolved_at);
    return Number.isNaN(date.getTime()) ? '' : this.regional.dateTime(date);
  }

  private load(courseId: string): void {
    this.loading.set(true);
    this.failure.set(null);
    this.service.candidates(courseId).subscribe({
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
