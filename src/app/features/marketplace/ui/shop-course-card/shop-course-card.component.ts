import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { GenericButtonStyle, GenericIcon, GenericItemIcon } from '@2026-p4-fe/ui';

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
  imports: [RouterLink, GenericButtonStyle, GenericIcon, GenericItemIcon, TPipe],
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
            <generic-icon class="vit-stock-icon" name="bag" [size]="16" />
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
        <!-- A native link styled by the kit: one tab stop for the card's only way in. -->
        <a
          genericButton
          size="sm"
          [variant]="hasOffers() ? 'secondary' : 'ghost'"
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
          <!-- ui-kit#103: no arrow-right icon -->
          <svg class="vit-icon" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M5 12h14" />
            <path d="m12 5 7 7-7 7" />
          </svg>
        </a>
      </div>
    </article>
  `,
  styleUrl: './shop-course-card.component.css',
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
