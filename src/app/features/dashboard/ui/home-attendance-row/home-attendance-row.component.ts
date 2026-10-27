import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  output,
} from '@angular/core';
import { RouterLink } from '@angular/router';

import {
  GenericBadge,
  GenericButton,
  GenericListItem,
  GenericProgress,
  GenericSkeleton,
} from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import { AttendanceService } from '../../../courses/data-access/attendance/attendance.service';

/** One cohort's attendance summary, using the same reads as the course attendance screens. */
@Component({
  selector: 'app-home-attendance-row',
  standalone: true,
  imports: [
    RouterLink,
    GenericBadge,
    GenericButton,
    GenericListItem,
    GenericProgress,
    GenericSkeleton,
    TPipe,
  ],
  template: `
    <generic-list-item
      [title]="name()"
      [meta]="
        isStudent() ? ('homeSummary.attendance.mine' | t) : ('homeSummary.attendance.alerts' | t)
      "
      [link]="route()"
    >
      <span trailing class="reading">
        @if (current().isLoading()) {
          <generic-skeleton variant="text" [lines]="1" />
        } @else if (current().error()) {
          <span class="muted">{{ 'homeSummary.loadError' | t }}</span>
          <generic-button variant="ghost" size="sm" (click)="current().reload()">
            {{ 'homeSummary.retry' | t }}
          </generic-button>
        } @else if (!current().value()) {
          <span class="muted">{{ 'homeSummary.unavailable' | t }}</span>
        } @else if (isStudent()) {
          @if (mine.value()?.attendancePercent; as percent) {
            <generic-progress
              size="sm"
              [label]="'homeSummary.attendance.mine' | t"
              [value]="percent"
              [max]="100"
              [showPercent]="true"
              [tone]="mine.value()?.flagged ? 'gold' : 'primary'"
            />
          } @else if (mine.value()?.attendancePercent === 0) {
            <generic-badge tone="danger" size="sm">0 %</generic-badge>
          } @else {
            <span class="muted">{{ 'homeSummary.attendance.noClasses' | t }}</span>
          }
          @if (mine.value()?.flagged) {
            <generic-badge tone="gold" size="sm">
              {{ 'homeSummary.attendance.alert' | t }}
            </generic-badge>
          }
        } @else {
          <a class="reading-link" [routerLink]="route()">
            <generic-badge [tone]="flaggedCount() > 0 ? 'gold' : 'success'" size="sm">
              {{ flaggedCount() }}
            </generic-badge>
          </a>
        }
      </span>
    </generic-list-item>
  `,
  styleUrl: './home-attendance-row.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HomeAttendanceRowComponent {
  private readonly attendance = inject(AttendanceService);
  readonly cohortId = input.required<string>();
  readonly name = input.required<string>();
  readonly isStudent = input.required<boolean>();
  readonly flaggedChange = output<{ cohortId: string; count: number }>();

  // Quiet: each row shows its own "could not load" with a retry.
  protected readonly mine = this.attendance.myHistory(
    () => (this.isStudent() ? this.cohortId() : undefined),
    { quiet: true },
  );
  protected readonly all = this.attendance.history(
    () => (this.isStudent() ? undefined : this.cohortId()),
    { quiet: true },
  );
  protected readonly current = computed(() => (this.isStudent() ? this.mine : this.all));
  protected readonly flaggedCount = computed(() => this.all.value()?.summary.flaggedCount ?? 0);
  protected readonly route = computed(() => [
    '/courses',
    this.cohortId(),
    ...(this.isStudent() ? ['my-attendance'] : ['attendance', 'history']),
  ]);

  constructor() {
    effect(() => {
      const id = this.cohortId();
      if (!this.isStudent() && this.all.hasValue()) {
        this.flaggedChange.emit({ cohortId: id, count: this.flaggedCount() });
      }
    });
  }
}
