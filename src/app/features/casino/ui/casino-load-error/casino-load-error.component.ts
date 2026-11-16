import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';

import { GenericButtonStyle } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import { ErrorStateComponent } from '../../../../core/ui/error-state/error-state.component';
import { casinoErrorKind } from '../../data-access/casino.service';

/**
 * A casino screen that could not load: a denied course (403), a room that is gone (404) or any
 * other failure. Only the last one offers a retry; the way out is the link the screen passes.
 */
@Component({
  selector: 'app-casino-load-error',
  imports: [ErrorStateComponent, GenericButtonStyle, RouterLink, TPipe],
  template: `
    <app-error-state
      [title]="'casino.error.' + kind() + 'Title' | t"
      [description]="'casino.error.' + kind() + 'Description' | t"
      [retryLabel]="kind() === 'generic' ? ('casino.error.retry' | t) : null"
      (retry)="retry.emit()"
    >
      @if (backLink(); as link) {
        <a stateAction genericButton variant="secondary" size="sm" [routerLink]="link">
          {{ backLabel() }}
        </a>
      }
    </app-error-state>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CasinoLoadErrorComponent {
  /** The error of the failed resource. */
  readonly error = input.required<unknown>();
  readonly backLink = input<string>();
  /** Already translated. */
  readonly backLabel = input('');
  readonly retry = output<void>();

  protected readonly kind = computed(() => casinoErrorKind(this.error()));
}
