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
  GenericIcon,
  GenericPopover,
  GenericSpinner,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../core/i18n';
import { MiniProfile } from '../../../core/models/mini-profile.model';
import { ApiError } from '../../../core/models/problem-details.model';
import { MiniProfileService } from '../../../core/services/mini-profile.service';
import { countryName, localTimeIn } from '../../../core/utils/profile-place.util';
import { SocialLinkView, describeSocialLink } from '../../../core/utils/social-link.util';
import { SocialNetworkIconComponent } from '../social-network-icon/social-network-icon.component';

/** Whether the account answered 404: it does not exist, is deactivated or is not active yet. */
function isNotFound(error: unknown): boolean {
  if (error instanceof ApiError) return error.problem.status === 404;
  return error instanceof HttpErrorResponse && error.status === 404;
}

/** What the open card shows. */
type CardState = 'idle' | 'loading' | 'ready' | 'missing' | 'error';

/**
 * Wraps the projected content (a name, an avatar) so that pressing it opens the profile card
 * of that account: banner, avatar, name, GitHub, bio, the details the person filled in
 * (location, local time, workplace, social links) and a link to the full profile.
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
    GenericIcon,
    GenericPopover,
    GenericSpinner,
    RouterLink,
    SocialNetworkIconComponent,
    TPipe,
  ],
  templateUrl: './user-mini-profile.component.html',
  styleUrl: './user-mini-profile.component.css',
})
export class UserMiniProfileComponent {
  private readonly miniProfiles = inject(MiniProfileService);
  private readonly i18n = inject(I18nPort);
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

  /** City and country on one line, or `null` when the person set neither. */
  protected readonly place = computed(() => {
    const card = this.profile();
    if (!card) return null;
    const country = card.country ? countryName(card.country, this.i18n.locale()) : null;
    return [card.city?.trim(), country].filter(Boolean).join(', ') || null;
  });

  /** The person's current time, read when the card loads (the card is short-lived). */
  protected readonly localTime = computed(() =>
    localTimeIn(this.profile()?.timeZone, this.i18n.locale(), Date.now()),
  );

  protected readonly workplace = computed(() => {
    const text = this.profile()?.workplace?.trim();
    return text === undefined || text === '' ? null : text;
  });

  /** The saved addresses that are real http(s) links, each with its network. */
  protected readonly socialLinks = computed(() =>
    (this.profile()?.socialLinks ?? [])
      .map(describeSocialLink)
      .filter((link): link is SocialLinkView => link !== null),
  );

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
