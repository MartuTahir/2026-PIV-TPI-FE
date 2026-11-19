import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';

import { GenericButtonStyle } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import { ErrorStateComponent } from '../../../../core/ui/error-state/error-state.component';
import { CasinoErrorKind, casinoErrorKind } from '../../data-access/casino.service';

export type CasinoLoadErrorKind = CasinoErrorKind | 'unavailable';

/**
 * A casino screen that could not load: a denied course (403), a course with the game room turned
 * off (403 `casino-disabled-for-course`), a room that is gone (404), a course without a casino (the
 * 404 of the rooms list) or any other failure. Only the last two offer a retry; the way out is the
 * link the screen passes.
 */
@Component({
  selector: 'app-casino-load-error',
  imports: [ErrorStateComponent, GenericButtonStyle, RouterLink, TPipe],
  template: `
    <app-error-state
      [title]="'casino.error.' + kind() + 'Title' | t"
      [description]="'casino.error.' + kind() + 'Description' | t"
      [retryLabel]="retryable() ? ('casino.error.retry' | t) : null"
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
  /** The error of the failed resource; not needed when `as` says what happened. */
  readonly error = input<unknown>();
  /**
   * What to say instead of reading the error: the rooms list calls its 404 `unavailable` (the
   * course has no casino), because "room not found" only fits the detail of one room.
   */
  readonly as = input<CasinoLoadErrorKind>();
  readonly backLink = input<string>();
  /** Already translated. */
  readonly backLabel = input('');
  readonly retry = output<void>();

  protected readonly kind = computed(() => this.as() ?? casinoErrorKind(this.error()));
  /** A denied course, a disabled game room or a missing room stays that way; anything else may be retried. */
  protected readonly retryable = computed(
    () => this.kind() === 'generic' || this.kind() === 'unavailable',
  );
}
