import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { GenericItemIcon } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { cohortDisplayName } from '../../../courses/data-access/cohort-settings.models';
import { CourseCohortItem } from '../../../courses/data-access/course-cohort.models';
import { ShopReach } from '../../data-access/shop-reach';

/**
 * Presentational card of the student's market course picker: one active
 * course with what the student's coins reach there, the balance of that
 * course and the call to action that enters its market. The `list` view lays
 * the same content out as a compact row. Framed with the kit's
 * `tpi-card tpi-studs` classes.
 */
@Component({
  selector: 'app-shop-course-card',
  standalone: true,
  imports: [RouterLink, GenericItemIcon, TPipe],
  template: `
    <article
      class="vit-card tpi-card tpi-studs"
      [class.is-list]="view() === 'list'"
      [attr.aria-labelledby]="titleId()"
    >
      <div class="vit-head">
        <!-- Plain text: the call to action is the card's only way in, one tab stop per course. -->
        <h2 class="vit-name" [id]="titleId()">{{ displayName() }}</h2>
      </div>

      @if (reach(); as r) {
        @if (r.kind !== 'pending') {
          <div class="vit-stock">
            <svg class="vit-icon" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z" />
              <path d="M3 6h18" />
              <path d="M16 10a4 4 0 0 1-8 0" />
            </svg>
            @if (r.kind === 'affordable') {
              <span>
                {{ 'marketplace.misc.vitrina.shop.affordable' | t }}
                <b>{{ r.affordable }}</b>
                {{ 'marketplace.misc.vitrina.shop.affordableOf' | t: { total: r.total } }}
              </span>
            } @else if (r.kind === 'cheapest') {
              <span>
                {{ 'marketplace.misc.vitrina.shop.cheapest' | t }}
                <b>{{ r.price }}</b>
              </span>
            } @else if (r.kind === 'offers') {
              <span>
                <b>{{ r.total }}</b>
                {{
                  (r.total === 1
                    ? 'marketplace.misc.vitrina.shop.publishedOne'
                    : 'marketplace.misc.vitrina.shop.publishedMany'
                  ) | t
                }}
              </span>
            } @else if (r.kind === 'empty') {
              <span class="muted">{{ 'marketplace.misc.vitrina.shop.empty' | t }}</span>
            } @else {
              <span aria-hidden="true">—</span>
              <span class="visually-hidden">
                {{ 'marketplace.misc.vitrina.shop.unavailable' | t }}
              </span>
            }
          </div>
        }
      }

      @if (balance() !== undefined) {
        <p class="wallet-line">
          <generic-item-icon kind="coin" [size]="22" />
          @if (balanceLabel(); as label) {
            <span>
              <span class="num">{{ label.amount }}</span>
              {{ ' ' }}
              <span class="coin-unit">{{ label.unit }}</span>
            </span>
          } @else {
            <span aria-hidden="true">—</span>
            <span class="visually-hidden">
              {{ 'marketplace.misc.vitrina.shop.balanceUnavailable' | t }}
            </span>
          }
        </p>
      }

      <div class="vit-cta">
        <!--
          A native link with the kit's button classes: routerLink on generic-button adds a
          tabindex to its host on top of its inner <button>, two tab stops for one action.
        -->
        <a
          class="tpi-btn tpi-btn-sm"
          [class.tpi-btn-secondary]="hasOffers()"
          [class.tpi-btn-ghost]="!hasOffers()"
          [routerLink]="['/marketplace/course', cohort().id]"
        >
          {{
            (hasOffers()
              ? 'marketplace.misc.vitrina.shop.enter'
              : 'marketplace.misc.vitrina.shop.see'
            ) | t
          }}
          <span class="visually-hidden">
            {{ 'marketplace.misc.vitrina.shop.ofCourse' | t: { name: displayName() } }}
          </span>
          <svg class="vit-icon" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M5 12h14" />
            <path d="m12 5 7 7-7 7" />
          </svg>
        </a>
      </div>
    </article>
  `,
  styles: `
    :host {
      display: block;
      /* The card fills its grid cell, so every card of a row shares the tallest height. */
      height: 100%;
    }

    .vit-card {
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
      height: 100%;
    }

    .vit-icon {
      flex: none;
      width: 1rem;
      height: 1rem;
      fill: none;
      stroke: currentcolor;
      stroke-width: 2;
      stroke-linecap: round;
      stroke-linejoin: round;
    }

    .vit-head {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 0.75rem;
    }

    .vit-name {
      margin: 0;
      font-size: var(--fs-h3);
      font-weight: 700;
      line-height: 1.3;
      text-wrap: balance;
    }

    .vit-stock {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.25rem 0.5rem;
      padding: 0.75rem 0;
      border-block: 1px solid var(--border-subtle);
      font-size: var(--fs-ui);
    }

    .vit-stock .vit-icon {
      color: var(--accent-gold);
    }

    .vit-stock b {
      color: var(--text-primary);
    }

    .muted {
      font-size: var(--fs-small);
      color: var(--text-muted);
    }

    .wallet-line {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      margin: 0;
      font-size: var(--fs-h3);
      font-weight: 700;
      color: var(--accent-gold);
    }

    /* Sober keeps the UI font; the arcade look uses the pixel display font, as the mock does. */
    :host-context(:root:not([data-appearance='sober'])) .wallet-line {
      font-family: var(--font-retro);
      font-weight: 400;
      font-size: var(--fs-h3-px);
    }

    .vit-cta {
      display: flex;
      justify-content: flex-end;
      margin-top: auto;
    }

    .visually-hidden {
      position: absolute;
      width: 1px;
      height: 1px;
      padding: 0;
      margin: -1px;
      overflow: hidden;
      clip-path: inset(50%);
      white-space: nowrap;
      border: 0;
    }

    @media (min-width: 821px) {
      .vit-card.is-list {
        display: grid;
        /* Fixed tracks: content-sized ones would misalign the columns from row to row. */
        grid-template-columns: minmax(0, 1fr) 17rem 11rem 11.5rem;
        align-items: center;
        column-gap: 1.75rem;
        padding: 0.875rem 1.25rem;
      }

      .is-list .vit-stock {
        padding: 0;
        border: 0;
        flex-wrap: nowrap;
      }

      .is-list .wallet-line,
      :host-context(:root:not([data-appearance='sober'])) .is-list .wallet-line {
        font-size: var(--fs-ui);
      }

      .is-list .vit-cta {
        justify-self: end;
        margin: 0;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ShopCourseCardComponent {
  private readonly i18n = inject(I18nPort);

  readonly cohort = input.required<CourseCohortItem>();

  /** What the balance reaches in this course's market; the line is hidden while pending. */
  readonly reach = input.required<ShopReach>();

  /** Coins of the student in this course: hidden while `undefined`, a dash when `null`. */
  readonly balance = input<number | null | undefined>(undefined);

  readonly view = input<'cards' | 'list'>('cards');

  readonly titleId = computed(() => `shop-course-title-${this.cohort().id}`);
  readonly displayName = computed(() => cohortDisplayName(this.cohort()));

  /** Unknown reach keeps the way in: only a market known to be empty is "view only". */
  readonly hasOffers = computed(() => this.reach().kind !== 'empty');

  readonly balanceLabel = computed(() => {
    this.i18n.lang();
    const coins = this.balance();
    return typeof coins === 'number'
      ? {
          amount: coins.toLocaleString(this.i18n.locale()),
          unit: this.i18n.t(
            `marketplace.misc.vitrina.shop.${coins === 1 ? 'coinOne' : 'coinMany'}`,
          ),
        }
      : null;
  });
}
