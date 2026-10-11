import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';

import { GenericItemIcon } from '@2026-p4-fe/ui';

import { EconomyBreadcrumbComponent } from '../../../../core/layout/economy-breadcrumb/economy-breadcrumb.component';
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
 * Head of every page of the course market hub: the breadcrumb
 * (which carries the course name), what its coins are for, the wallet of the student in that course
 * and the navigation between the market sections. Every section page renders
 * it, so the course stays in sight.
 */
@Component({
  selector: 'app-course-market-header',
  standalone: true,
  imports: [RouterLink, RouterLinkActive, EconomyBreadcrumbComponent, GenericItemIcon, TPipe],
  template: `
    <div class="head-block">
      <app-economy-breadcrumb
        [section]="{ label: 'Mercado', href: '/marketplace' }"
        [course]="displayName()"
      />

      <header class="page-head">
        <div class="head-text">
          <h1 class="sr-only">{{ displayName() }}</h1>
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
          {{ section.path === 'orders' ? (section.label | t) : section.label }}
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
      /* Breadcrumb above the subtitle. */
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

    /* The course name lives in the breadcrumb; the heading stays for assistive tech. */
    .sr-only {
      position: absolute;
      width: 1px;
      height: 1px;
      margin: -1px;
      overflow: hidden;
      clip-path: inset(50%);
      white-space: nowrap;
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
