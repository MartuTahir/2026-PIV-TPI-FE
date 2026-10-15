import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { GenericButton, GenericSpinner, GenericText, GenericTitle } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';

/**
 * Harbor 3D World shell component.
 * Mounts the fullscreen route /harbor/:cohortId and provides course context.
 */
@Component({
  selector: 'app-harbor-page',
  standalone: true,
  imports: [RouterLink, TPipe, GenericButton, GenericSpinner, GenericText, GenericTitle],
  template: `
    <section class="harbor" [attr.aria-label]="'courses.harbor.title' | t">
      <header class="harbor-head">
        <div class="harbor-title-group">
          <generic-title [level]="1">{{ 'courses.harbor.title' | t }}</generic-title>
          <generic-text [muted]="true">
            {{ 'courses.harbor.subtitle' | t }}
            @if (cohortId()) {
              <span class="opacity-75">({{ cohortId() }})</span>
            }
          </generic-text>
        </div>
        <generic-button
          variant="ghost"
          size="sm"
          [routerLink]="['/courses', cohortId()]"
          class="harbor-back-btn text-xs"
        >
          ← {{ 'courses.harbor.backToCourse' | t }}
        </generic-button>
      </header>

      <div class="harbor-stage">
        <div class="harbor-placeholder" aria-live="polite">
          <generic-spinner size="lg" />
          <p class="text-sm font-medium text-[var(--tpi-text-secondary)]">
            {{ 'courses.harbor.loading' | t }}
          </p>
        </div>
      </div>
    </section>
  `,
  styles: `
    .harbor {
      display: flex;
      flex-direction: column;
      min-height: 100dvh;
      background: var(--tpi-bg);
      color: var(--tpi-text);
    }
    .harbor-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--tpi-space-4, 1rem);
      padding: var(--tpi-space-4, 1rem) var(--tpi-space-5, 1.25rem);
      border-bottom: var(--border-width, 1px) solid var(--tpi-border);
    }
    .harbor-title-group {
      min-width: 0;
      flex: 1;
    }
    .harbor-back-btn {
      flex-shrink: 0;
      white-space: nowrap;
    }
    .harbor-stage {
      position: relative;
      flex: 1;
      min-height: 60dvh;
      display: flex;
      align-items: center;
      justify-content: center;
      background: var(--tpi-secondary);
    }
    .harbor-placeholder {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: var(--tpi-space-3, 0.75rem);
      color: var(--tpi-text-secondary);
    }
    @media (max-width: 639px) {
      .harbor-head {
        padding: var(--tpi-space-2, 0.5rem) var(--tpi-space-3, 0.75rem);
        gap: var(--tpi-space-2, 0.5rem);
      }
      .harbor-title-group generic-text {
        display: -webkit-box;
        -webkit-line-clamp: 1;
        -webkit-box-orient: vertical;
        overflow: hidden;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HarborPageComponent {
  /** Cohort id bound from route param `:cohortId`. */
  readonly cohortId = input<string>();
}
