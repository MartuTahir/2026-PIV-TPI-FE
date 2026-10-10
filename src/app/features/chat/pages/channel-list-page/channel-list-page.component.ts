import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';

import {
  GenericButton,
  GenericCallout,
  GenericEmptyState,
  GenericInput,
  GenericModal,
  GenericSpinner,
} from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';
import { AuthService } from '../../../../core/auth/auth.service';
import { TokenStoreService } from '../../../../core/services/token-store.service';

import {
  openedChannelId,
  sharedActiveCourseId,
  toChatRoom,
  type ChatRoom,
  type EligibilityResponse,
} from '../../data-access/chat.models';
import { ChatService, isNotEligibleError } from '../../data-access/chat.service';

/** Lists `GET /api/notifications/chat/channels` and opens a direct chat after eligibility. */
@Component({
  selector: 'app-channel-list-page',
  standalone: true,
  imports: [
    OverlayFocusDirective,
    GenericEmptyState,
    GenericCallout,
    GenericButton,
    GenericSpinner,
    GenericInput,
    GenericModal,
  ],
  template: `
    <section class="rooms">
      <header class="rooms__header">
        <div class="rooms__header-main">
          <div>
            <h2 class="rooms__title">Chat</h2>
            <p class="rooms__lead">Salas del curso y chats directos con compañeros.</p>
          </div>
          @if (isProfessorOrAdmin()) {
            <generic-button variant="secondary" size="sm" type="button" (click)="goToAppeals()">
              Bandeja de Apelaciones
            </generic-button>
          }
        </div>
        <generic-button type="button" variant="cyan" size="sm" (click)="directOpen.set(true)">
          Chat directo
        </generic-button>
      </header>

      @if (directOpen()) {
        <generic-modal
          [open]="true"
          title="Chat directo"
          subtitle="Solo si comparten una cohorte activa"
          tone="cyan"
          size="md"
          [dismissable]="!checking() && !opening()"
          (closed)="closeDirect()"
        >
          <form class="rooms__direct" (submit)="$event.preventDefault(); checkEligibility()">
            <generic-input
              label="Id del compañero"
              placeholder="UUID de la otra persona"
              [value]="recipientId()"
              (valueChange)="recipientId.set($event)"
            />
            <generic-button type="submit" variant="cyan" size="sm" [disabled]="!canCheck()">
              Comprobar
            </generic-button>
          </form>

          @if (eligibilityError(); as message) {
            <p class="rooms__alert" role="alert">{{ message }}</p>
          }

          @if (eligibility(); as result) {
            @if (result.eligible) {
              <p class="rooms__status" role="status">Comparten una cohorte activa.</p>
              @if (courseIdOf(result); as courseId) {
                <generic-button
                  type="button"
                  variant="green"
                  size="sm"
                  [disabled]="opening()"
                  (click)="openDirect(courseId)"
                >
                  Abrir chat
                </generic-button>
              }
            } @else {
              <p class="rooms__alert" role="alert">No comparten una cohorte activa.</p>
            }
          }
        </generic-modal>
      }

      @if (channelsResource.isLoading()) {
        <generic-spinner label="Cargando salas" />
      } @else if (channelsResource.error()) {
        <generic-callout tone="red" title="Error">
          <p>No se pudieron cargar las salas.</p>
          <generic-button
            variant="ghost"
            size="sm"
            type="button"
            (click)="channelsResource.reload()"
          >
            Reintentar
          </generic-button>
        </generic-callout>
      } @else if (rooms().length === 0) {
        <generic-empty-state
          title="Sin salas"
          description="Cuando el servicio de chat publique salas, van a aparecer acá."
        />
      } @else {
        <ul class="rooms__list">
          @for (room of rooms(); track room.id) {
            <li>
              <button type="button" class="rooms__item" (click)="open(room)">
                <strong>{{ room.name }}</strong>
                @if (room.status === 'READ_ONLY') {
                  <span class="rooms__closed">Cerrada</span>
                }
              </button>
            </li>
          }
        </ul>
      }
    </section>
  `,
  styles: `
    :host {
      display: block;
      padding: 1.5rem;
    }

    .rooms {
      display: grid;
      gap: 1rem;
      max-width: 40rem;
    }

    .rooms__header {
      display: grid;
      gap: 0.5rem;
      justify-items: start;
    }

    .rooms__header-main {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 1rem;
      width: 100%;
    }

    .rooms__title,
    .rooms__lead,
    .rooms__alert,
    .rooms__status {
      margin: 0;
    }

    .rooms__lead,
    .rooms__status {
      color: var(--tpi-text-secondary, #4b5563);
    }

    .rooms__direct {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto;
      gap: 0.75rem;
      align-items: end;
      margin-bottom: 0.75rem;
    }

    .rooms__alert {
      color: var(--tpi-danger, #b42318);
    }

    .rooms__list {
      display: grid;
      gap: 0.75rem;
      margin: 0;
      padding: 0;
      list-style: none;
    }

    .rooms__item {
      display: grid;
      gap: 0.25rem;
      width: 100%;
      padding: 1rem;
      border: 1px solid var(--tpi-border, #e5e7eb);
      border-radius: var(--radius-control, 0.375rem);
      background: var(--tpi-surface, #fff);
      color: var(--tpi-text, #1a1a2e);
      text-align: left;
      cursor: pointer;
    }

    .rooms__closed {
      color: var(--tpi-text-secondary, #4b5563);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChannelListPageComponent {
  private readonly chat = inject(ChatService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly tokenStore = inject(TokenStoreService);

  readonly channelsResource = this.chat.channels;
  readonly rooms = computed(() => (this.channelsResource.value() ?? []).map(toChatRoom));
  readonly recipientId = signal('');
  readonly checking = signal(false);
  readonly opening = signal(false);
  readonly directOpen = signal(false);
  readonly eligibility = signal<EligibilityResponse | null>(null);
  readonly eligibilityError = signal<string | null>(null);

  readonly canCheck = computed(() => Boolean(this.recipientId().trim()) && !this.checking());

  readonly isProfessorOrAdmin = computed(() => {
    const roles = this.tokenStore.roles();
    return roles.includes('PROFESSOR') || roles.includes('ADMIN');
  });

  open(room: ChatRoom): void {
    void this.router.navigate(['/chat', room.id]);
  }

  closeDirect(): void {
    this.directOpen.set(false);
    this.eligibility.set(null);
    this.eligibilityError.set(null);
  }

  checkEligibility(): void {
    const recipientId = this.recipientId().trim();
    if (!recipientId || this.checking()) {
      return;
    }
    this.checking.set(true);
    this.eligibility.set(null);
    this.eligibilityError.set(null);
    this.chat.checkEligibility(recipientId).subscribe({
      next: result => {
        this.checking.set(false);
        this.eligibility.set(result);
      },
      error: () => {
        this.checking.set(false);
        this.eligibilityError.set('No se pudo comprobar si pueden hablar.');
      },
    });
  }

  openDirect(courseId: string): void {
    const recipientId = this.recipientId().trim();
    const actorId = this.auth.currentUser()?.id;
    if (!this.eligibility()?.eligible || !recipientId || !courseId || !actorId || this.opening()) {
      return;
    }
    this.opening.set(true);
    this.eligibilityError.set(null);
    this.chat.openConversation(actorId, recipientId, courseId).subscribe({
      next: response => {
        this.opening.set(false);
        const channelId = openedChannelId(response);
        if (!channelId) {
          this.eligibilityError.set('No se pudo abrir el chat.');
          return;
        }
        void this.router.navigate(['/chat', channelId]);
      },
      error: (error: unknown) => {
        this.opening.set(false);
        this.eligibilityError.set(
          isNotEligibleError(error)
            ? 'No pueden chatear: no comparten un curso activo.'
            : 'No se pudo abrir el chat.',
        );
      },
    });
  }

  courseIdOf(result: EligibilityResponse): string | null {
    return sharedActiveCourseId(result);
  }

  goToAppeals(): void {
    void this.router.navigate(['/chat', 'appeals']);
  }
}
