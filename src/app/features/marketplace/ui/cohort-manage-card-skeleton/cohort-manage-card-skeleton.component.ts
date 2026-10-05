import { ChangeDetectionStrategy, Component } from '@angular/core';

/**
 * Loading placeholder with the same layout as `app-cohort-manage-card`, so the
 * cohort grid keeps its shape while the cohorts load. Purely decorative: the
 * busy state is announced by the grid that contains it.
 */
@Component({
  selector: 'app-cohort-manage-card-skeleton',
  standalone: true,
  template: `
    <div class="skeleton-card" aria-hidden="true">
      <div class="header">
        <span class="bone title"></span>
        <span class="bone badge"></span>
      </div>
      <span class="bone chip"></span>
      <span class="bone chip short"></span>
      <span class="bone bar"></span>
      <div class="footer">
        <span class="bone button"></span>
      </div>
    </div>
  `,
  styles: `
    :host {
      display: block;
      height: 100%;
    }

    .skeleton-card {
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
      height: 100%;
      min-height: 15rem;
      padding: 1.25rem;
      background: var(--bg-surface);
      border: 1px solid var(--border-subtle);
      border-radius: 12px;
    }

    .header,
    .footer {
      display: flex;
      justify-content: space-between;
      gap: 0.75rem;
    }

    .footer {
      justify-content: flex-end;
      margin-top: auto;
    }

    .bone {
      display: block;
      background: var(--bg-surface-alt);
      border-radius: 6px;
      animation: pulse 1.4s ease-in-out infinite;
    }

    .title {
      width: 55%;
      height: 1.1rem;
    }

    .badge {
      width: 4rem;
      height: 1.1rem;
    }

    .chip {
      height: 2.6rem;
    }

    .chip.short {
      width: 70%;
    }

    .bar {
      height: 0.5rem;
    }

    .button {
      width: 8.5rem;
      height: 2rem;
    }

    @keyframes pulse {
      50% {
        opacity: 0.45;
      }
    }

    @media (prefers-reduced-motion: reduce) {
      .bone {
        animation: none;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CohortManageCardSkeletonComponent {}
