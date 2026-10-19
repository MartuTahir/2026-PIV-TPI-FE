import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Router, RouterLink, RouterLinkActive } from '@angular/router';
import { GenericButton } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../../core/i18n';
import { GENERATOR_ENABLED } from '../../generator-flag';

/**
 * The professor's entry points of the theoretical slice, shown on top of
 * each so any one leads to the others.
 */
@Component({
  selector: 'app-theory-nav',
  imports: [GenericButton, RouterLink, RouterLinkActive, TPipe],
  template: `
    <generic-button class="back" variant="link" size="sm" (click)="backToCatalog()">
      <span aria-hidden="true">&larr;</span>
      {{ 'theoryNav.back' | t }}
    </generic-button>
    <nav class="theory-nav" [attr.aria-label]="'theoryNav.aria' | t">
      <!-- HU85: el generador no funciona todavia; queda oculto. -->
      @if (generatorEnabled) {
        <a routerLink="/challenges/theoretical/generator" routerLinkActive="active">
          {{ 'theoryNav.generate' | t }}
        </a>
      }
      <a routerLink="/challenges/theoretical/corrections" routerLinkActive="active">
        {{ 'theoryNav.corrections' | t }}
      </a>
    </nav>
  `,
  styles: [
    `
      :host {
        display: block;
        min-width: 0;
      }

      .back {
        display: inline-block;
        margin-bottom: var(--space-2);
      }

      .theory-nav {
        display: flex;
        flex-wrap: wrap;
        gap: var(--space-1) var(--space-4);
        border-bottom: 1px solid var(--tpi-border);
        margin-bottom: var(--space-4);
        min-width: 0;
      }

      a {
        padding: var(--space-2) 0;
        color: var(--tpi-text-secondary);
        text-decoration: none;
        border-bottom: 2px solid transparent;
      }

      a.active {
        color: var(--tpi-primary);
        border-bottom-color: currentcolor;
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TheoryNavComponent {
  private readonly router = inject(Router);

  /** Whether the AI generator tab shows, like its route. */
  readonly generatorEnabled = GENERATOR_ENABLED;

  /** Returns to the challenge catalog without reloading the page. */
  backToCatalog(): void {
    void this.router.navigate(['/challenges']);
  }
}
