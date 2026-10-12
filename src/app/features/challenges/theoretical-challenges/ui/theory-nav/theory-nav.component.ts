import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';

import { TPipe } from '../../../../../core/i18n';

/**
 * The professor's entry points of the theoretical slice, shown on top of
 * each so any one leads to the others.
 */
@Component({
  selector: 'app-theory-nav',
  imports: [RouterLink, RouterLinkActive, TPipe],
  template: `
    <nav class="theory-nav" [attr.aria-label]="'theoryNav.aria' | t">
      <a routerLink="/challenges/theoretical/quizzes" routerLinkActive="active">
        {{ 'theoryNav.quizzes' | t }}
      </a>
      <a routerLink="/challenges/theoretical/bank" routerLinkActive="active">
        {{ 'theoryNav.bank' | t }}
      </a>
      <a routerLink="/challenges/theoretical/generator" routerLinkActive="active">
        {{ 'theoryNav.generate' | t }}
      </a>
      <a routerLink="/challenges/theoretical/corrections" routerLinkActive="active">
        {{ 'theoryNav.corrections' | t }}
      </a>
    </nav>
  `,
  styles: [
    `
      .theory-nav {
        display: flex;
        gap: 1.25rem;
        border-bottom: 1px solid var(--tpi-border, #374151);
        margin-bottom: 1rem;
      }

      a {
        padding: 0.5rem 0;
        color: var(--tpi-text-secondary, #9ca3af);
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
export class TheoryNavComponent {}
