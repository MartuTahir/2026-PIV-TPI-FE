import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericCard,
  GenericEmptyState,
  GenericModal,
  GenericSpinner,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { ToastService } from '../../../../core/services/toast.service';
import { ActiveSession } from '../../data-access/active-sessions.models';
import { ActiveSessionsService } from '../../data-access/active-sessions.service';

/** Formats an API timestamp using the platform's Argentine locale. */
function formatDateTime(value: string | null | undefined): string {
  if (!value) return 'Sin datos';
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? 'Sin datos'
    : date.toLocaleString('es-AR', { dateStyle: 'medium', timeStyle: 'short' });
}

/** Displays and manages the signed-in user's active sessions. */
@Component({
  selector: 'app-active-sessions-page',
  standalone: true,
  imports: [
    RouterLink,
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericCard,
    GenericEmptyState,
    GenericModal,
    GenericSpinner,
    GenericTitle,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './active-sessions-page.component.html',
  styleUrl: './active-sessions-page.component.css',
})
export class ActiveSessionsPageComponent {
  private readonly sessionsService = inject(ActiveSessionsService);
  private readonly toast = inject(ToastService);

  protected readonly sessionsResource = this.sessionsService.activeSessionsResource();
  protected readonly closeConfirmOpen = signal(false);
  protected readonly selectedSession = signal<ActiveSession | null>(null);
  protected readonly closeAllRequested = signal(false);
  protected readonly closing = signal(false);

  protected readonly sessions = computed(() => this.sessionsResource.value() ?? []);
  protected readonly otherSessions = computed(() =>
    this.sessions().filter(session => !session.current),
  );

  protected readonly formatDateTime = formatDateTime;

  protected sessionLabel(session: ActiveSession): string {
    return `${session.device} · ${session.browser}`;
  }

  protected locationLabel(session: ActiveSession): string {
    return [session.city, session.country].filter(Boolean).join(', ') || 'Ubicación no disponible';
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
        this.toast.success(
          selected ? 'Sesión cerrada' : 'Sesiones cerradas',
          selected
            ? 'El dispositivo seleccionado ya no tiene acceso.'
            : 'Se cerraron todas las sesiones excepto la actual.',
        );
      },
      error: () => {
        this.closing.set(false);
        this.toast.error('No pudimos cerrar la sesión', 'Probá de nuevo en unos segundos.');
      },
    });
  }
}
