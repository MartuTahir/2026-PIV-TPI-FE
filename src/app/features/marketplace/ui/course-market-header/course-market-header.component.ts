import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';

import { GenericItemIcon } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';

/** A section of the course market, under `/marketplace/course/:courseId`. */
export interface CourseMarketSection {
  readonly path: '' | 'auctions' | 'goals' | 'inventory' | 'orders';
  readonly label: string;
}

export const COURSE_MARKET_SECTIONS: readonly CourseMarketSection[] = [
  { path: '', label: 'Vitrina' },
  { path: 'auctions', label: 'Subastas' },
  { path: 'goals', label: 'Metas colaborativas' },
  { path: 'inventory', label: 'Mi inventario' },
  { path: 'orders', label: 'marketplace.purchases.title' },
];

const COIN_FORMAT = new Intl.NumberFormat('es-AR');

/**
 * Head of every page of the course market hub: the way back to the market, the
 * course name, what its coins are for, the wallet of the student in that course
 * and the navigation between the market sections. Every section page renders
 * it, so the course stays in sight.
 */
@Component({
  selector: 'app-course-market-header',
  standalone: true,
  imports: [RouterLink, RouterLinkActive, GenericItemIcon, TPipe],
  template: `
    <div class="head-block">
      <a class="back" routerLink="/marketplace">
        <svg class="icon" viewBox="0 0 24 24" aria-hidden="true">
          <path d="m12 19-7-7 7-7" />
          <path d="M19 12H5" />
        </svg>
        Mercado
      </a>

      <header class="page-head">
        <div class="head-text">
          <h1>{{ displayName() }}</h1>
          <p class="subtitle">Lo que compres acá se usa solo en este curso.</p>
        </div>
        @if (wallet(); as coins) {
          <div class="head-tools">
            <a class="wallet" routerLink="/accounting" title="Ver movimientos en el Banco">
              <generic-item-icon kind="coin" [size]="20" />
              <span>
                <b class="num">{{ coins.amount }}</b>
                {{ ' ' }}
                {{ coins.unit }}
              </span>
            </a>
          </div>
        }
      </header>
    </div>

    <nav class="tpi-tabs" aria-label="Secciones del mercado del curso">
      @for (section of visibleSections(); track section.path) {
        <a
          class="tpi-tab"
          [routerLink]="links()[section.path]"
          routerLinkActive
          [routerLinkActiveOptions]="{ exact: true }"
          ariaCurrentWhenActive="page"
        >
          @switch (section.path) {
            @case ('') {
              <svg class="icon" viewBox="0 0 24 24" aria-hidden="true">
                <rect width="7" height="7" x="3" y="3" rx="1" />
                <rect width="7" height="7" x="14" y="3" rx="1" />
                <rect width="7" height="7" x="14" y="14" rx="1" />
                <rect width="7" height="7" x="3" y="14" rx="1" />
              </svg>
            }
            @case ('auctions') {
              <svg class="icon" viewBox="0 0 24 24" aria-hidden="true">
                <circle cx="12" cy="12" r="10" />
                <path d="M12 6v6l4 2" />
              </svg>
            }
            @case ('goals') {
              <svg class="icon" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6" />
                <path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18" />
                <path d="M4 22h16" />
                <path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22" />
                <path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22" />
                <path d="M18 2H6v7a6 6 0 0 0 12 0V2Z" />
              </svg>
            }
            @case ('orders') {
              <svg class="icon" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M6 3h12v18l-3-2-3 2-3-2-3 2z" />
                <path d="M9 8h6M9 12h6" />
              </svg>
            }
            @case ('inventory') {
              <svg class="icon" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M4 10a4 4 0 0 1 4-4h8a4 4 0 0 1 4 4v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z" />
                <path d="M8 10h8" />
                <path d="M8 18h8" />
                <path d="M8 22v-6a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v6" />
                <path d="M9 6V4a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2" />
              </svg>
            }
          }
          {{ section.path === 'orders' ? (section.label | t) : section.label }}
          @if (section.path === 'inventory') {
            <svg class="icon" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M5 12h14" />
              <path d="m12 5 7 7-7 7" />
            </svg>
          }
        </a>
      }
    </nav>
  `,
  styles: `
    :host {
      display: grid;
      gap: 1.25rem;
    }

    .head-block {
      /* The mock keeps the back link 10px above the heading. */
      display: grid;
      gap: 0.625rem;
    }

    .icon {
      flex: none;
      width: 1rem;
      height: 1rem;
      fill: none;
      stroke: currentcolor;
      stroke-width: 2;
      stroke-linecap: round;
      stroke-linejoin: round;
    }

    .back {
      display: inline-flex;
      align-items: center;
      gap: 0.375rem;
      justify-self: start;
      font-size: var(--fs-ui);
      font-weight: 600;
      text-decoration: none;
      color: var(--text-muted);
    }

    .back:hover {
      color: var(--text-primary);
    }

    .page-head {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-end;
      justify-content: space-between;
      gap: 1rem;
    }

    .head-text {
      min-width: 0;
    }

    h1 {
      margin: 0;
      color: var(--text-primary);
      font-family: var(--font-retro);
      font-size: var(--fs-h1-px);
      line-height: 1.55;
      letter-spacing: 0.02em;
    }

    :host-context([data-appearance='sober']) h1 {
      font-size: var(--fs-h1);
      line-height: 1.15;
    }

    .subtitle {
      max-width: 64ch;
      margin: 0.375rem 0 0;
      color: var(--text-muted);
    }

    .head-tools {
      display: flex;
      align-items: center;
      gap: 0.625rem;
    }

    .wallet {
      display: inline-flex;
      align-items: center;
      gap: 0.5rem;
      padding: 0.375rem 0.75rem;
      border: 1px solid var(--border-subtle);
      border-radius: var(--radius-control, 6px);
      background: var(--bg-surface);
      color: var(--accent-gold);
      font-size: var(--fs-ui);
      font-weight: 700;
      text-decoration: none;
    }

    .wallet:hover {
      border-color: var(--border-highlight);
    }

    .wallet:focus-visible {
      outline: 2px solid var(--border-highlight);
      outline-offset: 2px;
    }

    .tpi-tabs {
      justify-content: center;
      margin-bottom: 0;
    }

    /* The kit styles the selected tab through aria-selected; a link marks the current page instead. */
    .tpi-tab[aria-current='page'] {
      color: var(--accent-primary);
      font-weight: 700;
      border-color: var(--accent-primary-fill);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CourseMarketHeaderComponent {
  readonly courseId = input.required<string>();

  /** Display name of the course; `null` while unknown (loading or failed). */
  readonly courseName = input<string | null>(null);

  /** Whether to offer "Mi inventario"; only students have an own inventory. */
  readonly showInventory = input(true);

  /** Coins of the student in this course; the wallet chip hides while it is unknown (`undefined`/`null`). */
  readonly balance = input<number | null | undefined>(undefined);

  readonly sections = COURSE_MARKET_SECTIONS;

  readonly visibleSections = computed(() =>
    this.sections.filter(
      section =>
        (section.path !== 'inventory' && section.path !== 'orders') || this.showInventory(),
    ),
  );

  readonly displayName = computed(() => {
    const name = this.courseName();
    return name !== null && name !== '' ? name : 'Curso';
  });

  protected readonly wallet = computed(() => {
    const coins = this.balance();
    return typeof coins === 'number'
      ? { amount: COIN_FORMAT.format(coins), unit: coins === 1 ? 'moneda' : 'monedas' }
      : null;
  });

  /** Link of every section, rebuilt only when the course changes. */
  readonly links = computed(() => {
    const base = ['/marketplace/course', this.courseId()];
    return Object.fromEntries(
      this.sections.map(section => [section.path, section.path ? [...base, section.path] : base]),
    ) as Record<CourseMarketSection['path'], string[]>;
  });
}
