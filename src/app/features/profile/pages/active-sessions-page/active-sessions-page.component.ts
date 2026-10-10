import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { Router } from '@angular/router';
import {
  GenericBadge,
  GenericBackLink,
  GenericButton,
  GenericCallout,
  GenericCard,
  GenericEmptyState,
  GenericModal,
  GenericSpinner,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { ToastService } from '../../../../core/services/toast.service';
import { ActiveSession } from '../../data-access/active-sessions.models';
import { ActiveSessionsService } from '../../data-access/active-sessions.service';

/** Displays and manages the signed-in user's active sessions. */
@Component({
  selector: 'app-active-sessions-page',
  standalone: true,
  imports: [
    OverlayFocusDirective,
    GenericBadge,
    GenericBackLink,
    GenericButton,
    GenericCallout,
    GenericCard,
    GenericEmptyState,
    GenericModal,
    GenericSpinner,
    GenericTitle,
    TPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './active-sessions-page.component.html',
  styleUrl: './active-sessions-page.component.css',
})
export class ActiveSessionsPageComponent {
  private readonly sessionsService = inject(ActiveSessionsService);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nPort);
  private readonly router = inject(Router);
  private readonly injector = inject(Injector);
  private readonly heading = viewChild<unknown, ElementRef<HTMLElement>>('heading', {
    read: ElementRef,
  });

  protected readonly sessionsResource = this.sessionsService.activeSessionsResource();
  protected readonly closeConfirmOpen = signal(false);
  protected readonly selectedSession = signal<ActiveSession | null>(null);
  protected readonly closeAllRequested = signal(false);
  protected readonly closing = signal(false);

  protected readonly sessions = computed(() =>
    this.sessionsResource.hasValue() ? (this.sessionsResource.value() ?? []) : [],
  );
  protected readonly otherSessions = computed(() =>
    this.sessions().filter(session => !session.current),
  );

  protected sessionLabel(session: ActiveSession): string {
    return `${session.device} · ${session.browser}`;
  }

  protected locationLabel(session: ActiveSession): string {
    return (
      [session.city, session.country].filter(Boolean).join(', ') ||
      this.i18n.t('profile.sessions.locationUnavailable')
    );
  }

  protected formatDateTime(value: string | null | undefined): string {
    if (!value) return this.i18n.t('profile.sessions.noData');
    const date = new Date(value);
    if (date.getTime() <= 0 || Number.isNaN(date.getTime())) {
      return this.i18n.t('profile.sessions.noData');
    }
    return date.toLocaleString(this.i18n.lang() === 'es' ? 'es-AR' : 'en-US', {
      dateStyle: 'medium',
      timeStyle: 'short',
    });
  }

  protected closeDialogTitle(): string {
    return this.i18n.t(
      this.closeAllRequested()
        ? 'profile.sessions.confirmAllTitle'
        : 'profile.sessions.confirmOneTitle',
    );
  }

  protected requestClose(session: ActiveSession): void {
    if (session.current || this.closing()) return;
    this.selectedSession.set(session);
    this.closeAllRequested.set(false);
    this.closeConfirmOpen.set(true);
  }

  protected requestCloseOthers(): void {
    if (!this.otherSessions().length || this.closing()) return;
    this.selectedSession.set(null);
    this.closeAllRequested.set(true);
    this.closeConfirmOpen.set(true);
  }

  protected cancelClose(): void {
    if (this.closing()) return;
    this.closeConfirmOpen.set(false);
    this.selectedSession.set(null);
    this.closeAllRequested.set(false);
  }

  /** Keeps ordinary clicks inside the SPA while preserving modified-link browser behaviour. */
  protected navigateBack(event: MouseEvent): void {
    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) {
      return;
    }
    event.preventDefault();
    void this.router.navigateByUrl('/profile');
  }

  protected confirmClose(): void {
    if (this.closing()) return;
    const selected = this.selectedSession();
    if (!selected && !this.closeAllRequested()) return;

    this.closing.set(true);
    const request = selected
      ? this.sessionsService.closeSession(selected.id)
      : this.sessionsService.closeOtherSessions();
    request.subscribe({
      next: () => {
        this.closeConfirmOpen.set(false);
        this.selectedSession.set(null);
        this.closeAllRequested.set(false);
        this.closing.set(false);
        this.sessionsResource.reload();
        afterNextRender(() => this.heading()?.nativeElement.focus(), { injector: this.injector });
        this.toast.success(
          this.i18n.t(
            selected ? 'profile.sessions.closedOneTitle' : 'profile.sessions.closedAllTitle',
          ),
          selected
            ? this.i18n.t('profile.sessions.closedOneDescription')
            : this.i18n.t('profile.sessions.closedAllDescription'),
        );
      },
      error: () => {
        this.closing.set(false);
        this.toast.error(
          this.i18n.t('profile.sessions.closeErrorTitle'),
          this.i18n.t('profile.sessions.closeErrorDescription'),
        );
      },
    });
  }
}
