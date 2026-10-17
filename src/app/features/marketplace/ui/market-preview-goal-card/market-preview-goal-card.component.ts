import {
  ChangeDetectionStrategy,
  Component,
  computed,
  linkedSignal,
  inject,
  input,
  output,
} from '@angular/core';
import {
  GenericButton,
  GenericIcon,
  GenericInput,
  GenericItemIcon,
  GenericProgress,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';

import { PreviewGoal } from '../../data-access/market-preview.models';
import { TYPE_TONES } from '../catalog-offer/catalog-offer-view';

/**
 * Time left before a goal closes, always with days and two-digit hours ('0 d 05 h',
 * '9 d 14 h') so every deadline chip reads and measures the same.
 * @param i18n translation port, read in the active language
 * @param hours hours until the goal closes
 * @returns the remaining time as text
 */
export function goalTimeLeft(i18n: I18nPort, hours: number): string {
  return i18n.t('marketplace.preview.goals.daysHours', {
    d: Math.floor(hours / 24),
    h: String(hours % 24).padStart(2, '0'),
  });
}

/**
 * One open community goal: what it gives, how far the course got, who chipped in, the rules
 * to contribute, when it closes and what is lost if it is not reached. Presentational: the page
 * validates nothing twice, it only applies the contribution this card emits.
 */
@Component({
  selector: 'app-market-preview-goal-card',
  imports: [GenericButton, GenericIcon, GenericInput, GenericItemIcon, GenericProgress, TPipe],
  template: `
    <article
      [class]="'tpi-card tpi-studs goal tone-' + tone()"
      [attr.aria-labelledby]="'goal-' + goal().id"
    >
      <div class="art">
        <generic-item-icon [kind]="goal().kind" [size]="64" />
      </div>

      <div class="main">
        <div class="top">
          <div class="what">
            <h3 [id]="'goal-' + goal().id">{{ goal().name }}</h3>
            <p class="effect">{{ goal().effect }}</p>
          </div>
          <p
            class="closes tpi-num"
            [class.urgent]="goal().closesInHours <= 24"
            [title]="closesAt()"
          >
            <generic-icon name="clock" [size]="16" />
            {{ 'marketplace.preview.goals.closesIn' | t: { time: remaining() } }}
          </p>
        </div>

        <!-- The progress leads: right under the name, with the percentage in large type. -->
        <div class="progress">
          <generic-progress
            [value]="goal().collected"
            [max]="goal().target"
            [tone]="reached() ? 'success' : 'gold'"
            [label]="progressText()"
            [valueText]="progressText()"
          />
          <span class="percent tpi-num" [class.done]="reached()">{{ percent() }}%</span>
        </div>

        <div class="row">
          <div class="left">
            <dl class="facts">
              <div>
                <dt>{{ 'marketplace.preview.goals.contributors' | t }}</dt>
                <dd>
                  <generic-icon name="users" [size]="16" />
                  <b class="tpi-num">{{ goal().contributors }}</b>
                  <span class="muted">
                    {{
                      'marketplace.preview.goals.minContributors' | t: { n: goal().minContributors }
                    }}
                  </span>
                </dd>
              </div>
              <div>
                <dt>{{ 'marketplace.preview.goals.minContribution' | t }}</dt>
                <dd>
                  <generic-item-icon kind="coin" [size]="16" />
                  <b class="tpi-num">{{ goal().minContribution }}</b>
                </dd>
              </div>
              <div>
                <dt>{{ 'marketplace.preview.goals.maxPerStudent' | t }}</dt>
                <dd>
                  <generic-item-icon kind="coin" [size]="16" />
                  <b class="tpi-num">{{ goal().maxPerStudent }}</b>
                </dd>
              </div>
              <div class="mine">
                <dt>{{ 'marketplace.preview.goals.mine' | t }}</dt>
                <dd>
                  <generic-item-icon kind="coin" [size]="16" />
                  <b class="tpi-num">{{ goal().myContribution }}</b>
                  <span class="muted">
                    {{ 'marketplace.preview.goals.ofMax' | t: { n: goal().maxPerStudent } }}
                  </span>
                </dd>
              </div>
            </dl>
            <!-- Money is at stake: an alert strip, with the share that is lost in bold. -->
            <p class="risk" role="note">
              <generic-icon name="alert" [size]="16" />
              <span>
                {{ 'marketplace.preview.goals.riskLead' | t }}
                <b>{{ riskShare() }}</b>
              </span>
            </p>
          </div>

          <!-- What the student gave is the last fact, right beside this field. -->
          <div class="contribute">
            <!-- novalidate: the card shows its own rule messages instead of the browser bubble.
               Enter is handled here: the kit button does not take the implicit submit.
               Once the student gave their maximum, the form stays in sight but locked. -->
            <form
              class="give"
              novalidate
              (submit)="$event.preventDefault(); give()"
              (keydown.enter)="$event.preventDefault(); give()"
            >
              <generic-input
                type="number"
                inputmode="numeric"
                [label]="'marketplace.preview.goals.amountLabel' | t"
                [min]="minAmount()"
                [max]="maxAmount()"
                [value]="amount()"
                [disabled]="locked()"
                [class.is-locked]="locked()"
                [hint]="hint()"
                [error]="error()"
                (valueChange)="amount.set($event)"
              />
              <generic-button type="submit" variant="primary" [disabled]="!canGive()">
                {{ 'marketplace.preview.goals.give' | t }}
              </generic-button>
            </form>
          </div>
        </div>
      </div>
    </article>
  `,
  styleUrl: './market-preview-goal-card.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MarketPreviewGoalCardComponent {
  private readonly i18n = inject(I18nPort);

  readonly goal = input.required<PreviewGoal>();
  /** Coins the student has in the course; a contribution cannot go over them. */
  readonly balance = input.required<number>();
  readonly contribute = output<number>();

  /** Starts at the minimum allowed, so the action is ready; empty when nothing can be sent. */
  protected readonly amount = linkedSignal(() =>
    this.locked() || this.maxAmount() < this.minAmount() ? '' : String(this.minAmount()),
  );

  protected readonly tone = computed(() => TYPE_TONES[this.goal().type]);
  protected readonly percent = computed(() =>
    Math.min(100, Math.round((this.goal().collected / this.goal().target) * 100)),
  );
  protected readonly reached = computed(() => this.goal().collected >= this.goal().target);
  /** What the student may still give: their own cap and what is left to the target. */
  protected readonly room = computed(() =>
    Math.max(
      0,
      Math.min(
        this.goal().maxPerStudent - this.goal().myContribution,
        this.goal().target - this.goal().collected,
      ),
    ),
  );
  /** The minimum applies to the first contribution; later ones top it up freely. */
  protected readonly minAmount = computed(() =>
    this.goal().myContribution > 0 ? 1 : this.goal().minContribution,
  );

  /** Most the student can give now: room in the goal and their own coins. */
  protected readonly maxAmount = computed(() => Math.min(this.room(), this.balance()));
  /** Gave the maximum (or the goal is full): the form stays visible but locked. */
  protected readonly locked = computed(() => this.room() === 0);

  protected readonly hint = computed(() => {
    this.i18n.lang();
    if (this.locked()) {
      return this.i18n.t('marketplace.preview.goals.maxed', { n: this.goal().maxPerStudent });
    }
    return this.maxAmount() < this.minAmount()
      ? this.i18n.t('marketplace.preview.goals.errorBalance', { n: this.balance() })
      : this.i18n.t('marketplace.preview.goals.range', {
          min: this.minAmount(),
          max: this.maxAmount(),
        });
  });

  /** Checked while typing: empty is not an error yet, it just keeps the button off. */
  protected readonly error = computed(() => {
    this.i18n.lang();
    const raw = this.amount().trim();
    if (raw === '' || this.locked()) return '';
    const value = Number(raw);
    if (!Number.isInteger(value) || value < this.minAmount()) {
      return this.i18n.t('marketplace.preview.goals.errorMin', { n: this.minAmount() });
    }
    if (value > this.maxAmount()) {
      return this.i18n.t('marketplace.preview.goals.errorMax', { n: this.maxAmount() });
    }
    return '';
  });

  protected readonly canGive = computed(
    () => !this.locked() && this.amount().trim() !== '' && this.error() === '',
  );

  protected readonly progressText = computed(() => {
    this.i18n.lang();
    return this.i18n.t('marketplace.preview.goals.progressText', {
      collected: this.goal().collected,
      target: this.goal().target,
      percent: this.percent(),
    });
  });

  protected readonly remaining = computed(() => {
    this.i18n.lang();
    return goalTimeLeft(this.i18n, this.goal().closesInHours);
  });

  protected readonly closesAt = computed(() =>
    new Intl.DateTimeFormat(this.i18n.locale(), { dateStyle: 'full', timeStyle: 'short' }).format(
      Date.now() + this.goal().closesInHours * 3_600_000,
    ),
  );

  /** The part of the contribution that is lost: it differs per goal, so it is spelled out. */
  protected readonly riskShare = computed(() => {
    this.i18n.lang();
    const percent = this.goal().forfeitPercent;
    return percent >= 100
      ? this.i18n.t('marketplace.preview.goals.riskShareAll')
      : this.i18n.t('marketplace.preview.goals.riskSharePart', { percent });
  });

  protected give(): void {
    if (!this.canGive()) return;
    this.contribute.emit(Number(this.amount()));
  }
}
