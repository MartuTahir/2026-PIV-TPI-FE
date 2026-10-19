import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';

import {
  GenericAvatar,
  GenericButton,
  GenericButtonStyle,
  GenericPopover,
  GenericSpinner,
} from '@2026-p4-fe/ui';

import { TPipe } from '../../../core/i18n';
import { MiniProfile } from '../../../core/models/mini-profile.model';
import { ApiError } from '../../../core/models/problem-details.model';
import { MiniProfileService } from '../../../core/services/mini-profile.service';

/** Whether the account answered 404: it does not exist, is deactivated or is not active yet. */
function isNotFound(error: unknown): boolean {
  if (error instanceof ApiError) return error.problem.status === 404;
  return error instanceof HttpErrorResponse && error.status === 404;
}

/** What the open card shows. */
type CardState = 'idle' | 'loading' | 'ready' | 'missing' | 'error';

/**
 * Wraps the projected content (a name, an avatar) so that pressing it opens the profile card
 * of that account: banner, avatar, name, GitHub, bio and a link to the full profile.
 *
 * The card is read when it opens, never before. The projected content is the popover
 * trigger, so it must be visual only: no button or link inside it.
 */
@Component({
  selector: 'app-user-mini-profile',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    GenericAvatar,
    GenericButton,
    GenericButtonStyle,
    GenericPopover,
    GenericSpinner,
    RouterLink,
    TPipe,
  ],
  templateUrl: './user-mini-profile.component.html',
  styleUrl: './user-mini-profile.component.css',
})
export class UserMiniProfileComponent {
  private readonly miniProfiles = inject(MiniProfileService);
  private readonly destroyRef = inject(DestroyRef);
  private request: Subscription | null = null;

  /** Account whose card opens. */
  readonly userId = input.required<string>();
  /** Name the person is known by on this screen; it names the trigger and the card for assistive tech. */
  readonly name = input.required<string>();

  protected readonly state = signal<CardState>('idle');
  protected readonly profile = signal<MiniProfile | null>(null);
  protected readonly bannerFailed = signal(false);

  protected readonly fullName = computed(() => {
    const card = this.profile();
    const full = card ? `${card.firstNames} ${card.lastNames}`.trim() : '';
    return full || this.name();
  });

  constructor() {
    this.destroyRef.onDestroy(() => this.request?.unsubscribe());
  }

  /** Reads the card; a card already on screen stays while the cached copy is checked. */
  protected load(): void {
    this.request?.unsubscribe();
    if (this.state() !== 'ready') this.state.set('loading');

    this.request = this.miniProfiles.get(this.userId()).subscribe({
      next: card => {
        this.profile.set(card);
        this.bannerFailed.set(false);
        this.state.set('ready');
      },
      error: (error: unknown) => {
        this.state.set(isNotFound(error) ? 'missing' : 'error');
      },
    });
  }
}
