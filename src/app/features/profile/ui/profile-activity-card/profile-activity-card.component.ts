import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';

import { GenericButton, GenericCard } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { HTML_LANG } from '../../../../core/i18n/i18n.models';
import { ProfileDetails } from '../../data-access/profile-details.models';
import { formatRelativeTime } from '../../../../core/format/relative-time';

/** How often the relative dates are recomputed; they never need finer. */
const CLOCK_INTERVAL_MS = 60_000;

/** One access timestamp: how long ago, plus the exact local date. */
interface AccessMoment {
  relative: string;
  exact: string;
}

/** Last and first access of the account, with a link to the full access history. */
@Component({
  selector: 'app-profile-activity-card',
  imports: [GenericButton, GenericCard, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './profile-activity-card.component.html',
  styleUrl: './profile-activity-card.component.css',
})
export class ProfileActivityCardComponent {
  private readonly i18n = inject(I18nPort);

  readonly details = input.required<ProfileDetails>();
  /** Shows the "view access history" button. The page turns it off while the history is hidden. */
  readonly historyEnabled = input(true);

  readonly historyRequested = output<void>();

  private readonly locale = computed(() => HTML_LANG[this.i18n.lang()]);

  /** Ticks every minute so "2 minutes ago" stays right while the card sits open. */
  private readonly clock = signal(Date.now());

  /** Last and first access; `null` when the user has never signed in. */
  protected readonly activity = computed(() => {
    const { lastAccessAt, firstAccessAt } = this.details();
    const last = this.accessMoment(lastAccessAt);
    const first = this.accessMoment(firstAccessAt);
    return last || first ? { last, first } : null;
  });

  constructor() {
    const clockId = setInterval(() => this.clock.set(Date.now()), CLOCK_INTERVAL_MS);
    inject(DestroyRef).onDestroy(() => clearInterval(clockId));
  }

  private accessMoment(value: string | null): AccessMoment | null {
    if (!value) return null;
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return null;
    const locale = this.locale();
    return {
      relative: formatRelativeTime(date, { locale, now: this.clock() }),
      exact: date.toLocaleDateString(locale, { dateStyle: 'medium' }),
    };
  }
}
