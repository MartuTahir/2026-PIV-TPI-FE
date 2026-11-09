import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { GenericBadge, GenericIcon, type GenericIconName } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import { deadlineState } from '../../data-access/deadline';
import type { PrivacyRequestStatus } from '../../data-access/privacy.models';

const ICONS: Record<string, GenericIconName> = {
  ok: 'check',
  warning: 'clock',
  overdue: 'alert',
  closed: 'check',
};
const TONES = { ok: 'success', warning: 'gold', overdue: 'danger', closed: 'neutral' } as const;

/**
 * Deadline of a request as a badge. The state is never only a color: it always carries an icon and
 * a text ("3 days left", "Overdue by 2 days"), so it reads without perceiving color.
 */
@Component({
  selector: 'app-deadline-semaphore',
  standalone: true,
  imports: [GenericBadge, GenericIcon, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <generic-badge [tone]="tone()">
      <generic-icon [name]="icon()" [size]="14" />
      {{ labelKey() | t: { days: absDays() } }}
    </generic-badge>
  `,
})
export class DeadlineSemaphoreComponent {
  readonly status = input.required<PrivacyRequestStatus>();
  readonly dueAt = input<string | undefined>();
  readonly warningAt = input<string | undefined>();
  readonly overdue = input<boolean | undefined>();

  protected readonly state = computed(() =>
    deadlineState({
      status: this.status(),
      dueAt: this.dueAt(),
      warningAt: this.warningAt(),
      overdue: this.overdue(),
    }),
  );
  protected readonly tone = computed(() => TONES[this.state().level]);
  protected readonly icon = computed(() => ICONS[this.state().level]);
  protected readonly absDays = computed(() => Math.abs(this.state().daysLeft ?? 0));
  protected readonly labelKey = computed(() => {
    const { level, daysLeft } = this.state();
    if (level === 'closed') return 'privacy.deadline.closed';
    if (daysLeft === null) return `privacy.deadline.${level}NoDate`;
    return daysLeft !== null && Math.abs(daysLeft) === 1
      ? `privacy.deadline.${level}One`
      : `privacy.deadline.${level}`;
  });
}
