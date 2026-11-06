import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';

import { GenericAvatar, GenericBadge, GenericIcon, GenericItemIcon } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { formatCoinAmount } from '../../data-access/coin-amount.format';
import { GoalMyContribution } from '../../data-access/course-goals-student.models';

const KEY = 'marketplace.goals.student.people';

/**
 * "Aportantes" of a goal, with only what a student may know: how many contributed and their own
 * contribution. A student has no endpoint for who else contributed or how much (D16), so there
 * are no other rows and no names.
 */
// TODO(backend): student contributors endpoint (display_name, amount, placed_at, is_me) if
// product lifts D16, then list the contributors here as the prototype does.
@Component({
  selector: 'app-goal-contributors',
  imports: [GenericAvatar, GenericBadge, GenericIcon, GenericItemIcon, TPipe],
  template: `
    <section class="contributors" aria-labelledby="goal-contributors-title">
      <h3 id="goal-contributors-title" class="eyebrow">
        {{ 'marketplace.goals.student.people.title' | t }}
      </h3>

      <div class="banner">
        <generic-icon name="users" [size]="20" aria-hidden="true" />
        <strong>{{ countText() }}</strong>
        <span class="detail">{{ mineText() }}</span>
      </div>

      @if (mineAmount(); as amount) {
        <ol class="list" [attr.aria-label]="'marketplace.goals.student.people.title' | t">
          <li class="row">
            <generic-avatar
              size="sm"
              ring="primary"
              [name]="'marketplace.goals.student.people.you' | t"
            />
            <span class="name">
              {{ 'marketplace.goals.student.people.you' | t }}
              <generic-badge size="sm" tone="primary">
                {{
                  (pending()
                    ? 'marketplace.goals.student.people.yourPending'
                    : 'marketplace.goals.student.people.yourContribution'
                  ) | t
                }}
              </generic-badge>
            </span>
            <span class="amount tpi-num">
              <generic-item-icon kind="coin" [size]="16" aria-hidden="true" />
              {{ amount }}
            </span>
          </li>
        </ol>
      }
    </section>
  `,
  styleUrl: './goal-contributors.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GoalContributorsComponent {
  private readonly i18n = inject(I18nPort);

  /** How many students have contributed. */
  readonly count = input.required<number>();
  /** The student's own contribution. */
  readonly mine = input.required<GoalMyContribution>();

  /** Coins in flight take the confirmed ones' place until Accounting confirms them. */
  protected readonly pending = computed(() => this.mine().pendingAmount > 0);

  /** The own amount, formatted; `''` when the student has not contributed. */
  protected readonly mineAmount = computed(() => {
    const mine = this.mine();
    const amount = mine.pendingAmount > 0 ? mine.pendingAmount : mine.confirmedAmount;
    return amount > 0 ? formatCoinAmount(this.i18n, amount) : '';
  });

  protected readonly countText = computed(() => {
    this.i18n.lang();
    const count = this.count();
    return this.i18n.t(
      `marketplace.goals.student.${count === 1 ? 'contributorsOne' : 'contributors'}`,
      {
        count,
      },
    );
  });

  protected readonly mineText = computed(() => {
    this.i18n.lang();
    const amount = this.mineAmount();
    if (!amount) return this.i18n.t(`${KEY}.noneYet`);
    return this.i18n.t(`${KEY}.${this.pending() ? 'bannerPending' : 'banner'}`, { amount });
  });
}
