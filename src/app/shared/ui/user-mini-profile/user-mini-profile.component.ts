import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  booleanAttribute,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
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

/** Pause before a hovered name opens its card, so sweeping the pointer across a table opens nothing. */
const HOVER_OPEN_DELAY_MS = 200;
/** Grace period to cross from the name to the card without it closing. */
const HOVER_CLOSE_DELAY_MS = 150;

/** How often the other person's local time is refreshed while the card is open. */
const CLOCK_INTERVAL_MS = 60_000;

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
  private readonly router = inject(Router);
  private hoverTimer: ReturnType<typeof setTimeout> | null = null;
  private request: Subscription | null = null;

  /** Account whose card opens. */
  readonly userId = input.required<string>();
  /** Name the person is known by on this screen; it names the trigger and the card for assistive tech. */
  readonly name = input.required<string>();
  /**
   * Opens the card when the pointer rests on the name and closes it when the pointer leaves, and
   * makes a click on the name go to the full profile (what "Ver perfil" does). Without a pointer
   * that hovers (touch) the name keeps opening the card on press, so the card stays reachable.
   */
  readonly openOnHover = input(false, { transform: booleanAttribute });
  /** Public reference of the account, used to go to its profile before the card has loaded. */
  readonly publicRef = input<string | null>(null);

  /** Whether the popover is open; the clock only runs while it is. */
  protected readonly open = signal(false);
  private readonly clock = signal(Date.now());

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

  /** The person's current time; it follows the clock below while the card stays open. */
  protected readonly localTime = computed(() =>
    localTimeIn(this.profile()?.timeZone, this.i18n.locale(), this.clock()),
  );

  protected readonly workplace = computed(() => {
    const text = this.profile()?.workplace?.trim();
    return text === undefined || text === '' ? null : text;
  });

  /**
   * The saved addresses that are real http(s) links, each with its network. The service lets a
   * profile address repeat as the website, so the same address can arrive twice: it is drawn once.
   */
  protected readonly socialLinks = computed(() =>
    (this.profile()?.socialLinks ?? [])
      .map(describeSocialLink)
      .filter((link): link is SocialLinkView => link !== null)
      .filter((link, index, all) => all.findIndex(other => other.href === link.href) === index),
  );

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.request?.unsubscribe();
      this.clearHoverTimer();
    });

    // Ticks only while the card is open and stops when it closes or the component is destroyed.
    effect(onCleanup => {
      if (!this.open()) return;
      this.clock.set(Date.now());
      const timer = setInterval(() => this.clock.set(Date.now()), CLOCK_INTERVAL_MS);
      onCleanup(() => clearInterval(timer));
    });

    // A recycled row can point this component at another person: drop the previous card so it
    // never shows under the new name, and read the new one if the card is already open.
    effect(() => {
      this.userId();
      untracked(() => {
        this.request?.unsubscribe();
        this.profile.set(null);
        this.bannerFailed.set(false);
        this.state.set('idle');
        if (this.open()) this.load();
      });
    });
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

  /** The pointer rests on the name: opens the card after a short pause. */
  protected onTriggerEnter(): void {
    if (!this.hoverEnabled()) return;
    this.scheduleHover(true, HOVER_OPEN_DELAY_MS);
  }

  /** The pointer left the name or the card: closes it unless it comes back right away. */
  protected onHoverLeave(): void {
    if (!this.hoverEnabled()) return;
    this.scheduleHover(false, HOVER_CLOSE_DELAY_MS);
  }

  /** The pointer is on the card: keeps it open. */
  protected onCardEnter(): void {
    if (this.hoverEnabled()) this.clearHoverTimer();
  }

  /**
   * A click on the name goes to the profile instead of toggling the card. It stops here so the
   * popover trigger around it never sees it; the keyboard still toggles the card from the trigger.
   */
  protected onTriggerClick(event: Event): void {
    if (!this.hoverEnabled()) return;
    event.stopPropagation();
    this.clearHoverTimer();
    this.open.set(false);
    void this.router.navigate([
      '/profile/public',
      this.profile()?.publicRef ?? this.publicRef() ?? this.userId(),
    ]);
  }

  private hoverEnabled(): boolean {
    return this.openOnHover() && globalThis.matchMedia?.('(hover: hover)').matches !== false;
  }

  private scheduleHover(open: boolean, delay: number): void {
    this.clearHoverTimer();
    this.hoverTimer = setTimeout(() => {
      this.hoverTimer = null;
      this.open.set(open);
    }, delay);
  }

  private clearHoverTimer(): void {
    if (this.hoverTimer !== null) clearTimeout(this.hoverTimer);
    this.hoverTimer = null;
  }
}
