import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericEmptyState,
  GenericInput,
  GenericSpinner,
} from '@2026-p4-fe/ui';

import { AuthService } from '../../../../core/auth/auth.service';
import { TokenStoreService } from '../../../../core/services/token-store.service';
import { ToastService } from '../../../../core/services/toast.service';
import { AdminUsersService } from '../../../admin/data-access/admin-users.service';
import type { AdminUser } from '../../../admin/data-access/admin-users.model';
import { CohortGroupsService } from '../../../courses/data-access/cohort-groups.service';
import { ChatService } from '../../data-access/chat.service';
import {
  conversationKindLabel,
  type ConversationOffer,
  type DirectoryPerson,
} from '../../data-access/chat.models';
import {
  chatPhase,
  chatRole,
  courseChatPeople,
  courseSnapshot,
  directoryRequest,
  openPeopleRequest,
  rosterPerson,
  visibleAdminPeople,
  type CourseChatPerson,
  type RosterPerson,
} from '../../data-access/course-people.logic';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * People of one course the signed-in person may open a direct chat with.
 * Students and professors see the course directory. An admin searches anyone by name or legajo.
 */
@Component({
  selector: 'app-course-people-page',
  standalone: true,
  imports: [
    RouterLink,
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericEmptyState,
    GenericInput,
    GenericSpinner,
  ],
  template: `
    <section class="people">
      <header class="people__header">
        <div>
          <h2 class="people__title">Chat del curso</h2>
          <p class="people__lead">
            @if (isAdmin()) {
              Podés hablar con cualquier persona. Filtrá por nombre o legajo.
            } @else {
              Podés hablar con los otros alumnos de este curso y con su profesor.
            }
          </p>
        </div>
        <generic-button variant="ghost" size="sm" type="button" routerLink="/courses">
          Volver a mis cursos
        </generic-button>
      </header>

      @if (!isUuid()) {
        <generic-callout tone="gold" title="La sesión no es un identificador de chat">
          <p>
            El micro de chat identifica a la persona con un UUID. El usuario con el que entraste no
            lo es, así que las salas van a responder 400.
          </p>
        </generic-callout>
      }

      <generic-input
        placeholder="Buscar por nombre o legajo"
        [value]="query()"
        (valueChange)="query.set($event)"
      />

      @if (isAdmin()) {
        <generic-input
          placeholder="Motivo del contacto"
          [value]="adminReason()"
          (valueChange)="adminReason.set($event)"
        />
      }

      @if (!isAdmin() && cohortId()) {
        <generic-button
          variant="secondary"
          size="sm"
          type="button"
          [routerLink]="['/chat/courses', cohortId()]"
        >
          Sala del grupo
        </generic-button>
      }

      @if (isLoading()) {
        <generic-spinner label="Cargando personas" />
      } @else if (loadError()) {
        <generic-callout tone="red" title="No se pudo armar el chat">
          <p>{{ loadError() }}</p>
          <generic-button variant="ghost" size="sm" type="button" (click)="reload()">
            Reintentar
          </generic-button>
        </generic-callout>
      } @else if (people().length === 0) {
        <generic-empty-state
          title="Nadie para conversar"
          description="Cuando haya compañeros, docentes o una búsqueda con resultado, van a aparecer acá."
        />
      } @else {
        <ul class="people__list">
          @for (person of people(); track person.userId) {
            <li class="people__item">
              <div>
                <strong>{{ person.name }}</strong>
                <p class="people__meta">
                  {{ conversationKindLabel(person.kind) }}
                  @if (person.legajo) {
                    · Legajo {{ person.legajo }}
                  }
                </p>
              </div>
              <generic-badge [tone]="person.access === 'OPEN' ? 'success' : 'gold'" size="sm">
                {{ person.access === 'OPEN' ? 'Puede escribir' : 'Solo lectura' }}
              </generic-badge>
              <generic-button
                variant="primary"
                size="sm"
                type="button"
                [disabled]="openingId() === person.userId"
                (click)="open(person)"
              >
                Abrir chat
              </generic-button>
            </li>
          }
        </ul>
      }
    </section>
  `,
  styles: `
    :host {
      display: block;
    }

    .people {
      display: grid;
      gap: 1rem;
      max-width: 40rem;
    }

    .people__header {
      display: flex;
      justify-content: space-between;
      gap: 1rem;
      align-items: flex-start;
    }

    .people__title,
    .people__lead,
    .people__meta {
      margin: 0;
    }

    .people__lead,
    .people__meta {
      color: var(--tpi-text-secondary, #4b5563);
    }

    .people__list {
      display: grid;
      gap: 0.75rem;
      margin: 0;
      padding: 0;
      list-style: none;
    }

    .people__item {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto auto;
      gap: 0.75rem;
      align-items: center;
      padding: 1rem;
      border: 1px solid var(--tpi-border, #e5e7eb);
      border-radius: var(--radius-control, 0.375rem);
      background: var(--tpi-surface, #fff);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CoursePeoplePageComponent {
  private readonly chat = inject(ChatService);
  private readonly groups = inject(CohortGroupsService);
  private readonly users = inject(AdminUsersService);
  private readonly auth = inject(AuthService);
  private readonly tokenStore = inject(TokenStoreService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  readonly cohortId = input<string | undefined>();
  readonly query = signal('');
  readonly adminReason = signal('');
  readonly openingId = signal<string | null>(null);
  private readonly adminLoad = signal(0);
  readonly adminUsers = signal<AdminUser[] | null>(null);
  readonly adminError = signal<string | null>(null);
  readonly offers = signal<ConversationOffer[]>([]);

  readonly isAdmin = computed(() => this.tokenStore.isAdmin());
  readonly actorId = computed(() => this.auth.currentUser()?.id ?? this.tokenStore.userId());
  readonly isUuid = computed(() => UUID.test(this.actorId() ?? ''));
  readonly conversationKindLabel = conversationKindLabel;

  private readonly studentPage = this.groups.listByRole(
    () => (this.isAdmin() ? undefined : this.cohortId()),
    () => 'STUDENT',
    () => '',
  );
  private readonly professorPage = this.groups.listByRole(
    () => (this.isAdmin() ? undefined : this.cohortId()),
    () => 'PROFESSOR',
    () => '',
  );
  private readonly teacherPage = this.groups.listByRole(
    () => (this.isAdmin() ? undefined : this.cohortId()),
    () => 'TEACHER',
    () => '',
  );

  readonly roster = computed<RosterPerson[]>(() => {
    const rows = [
      ...(this.studentPage.value()?.content ?? []),
      ...(this.professorPage.value()?.content ?? []),
      ...(this.teacherPage.value()?.content ?? []),
    ];
    const people = rows
      .map(row => rosterPerson(row))
      .filter((row): row is RosterPerson => row !== null);
    const seen = new Set<string>();
    return people.filter(person => {
      if (seen.has(person.userId)) return false;
      seen.add(person.userId);
      return true;
    });
  });

  readonly people = computed(() => {
    const selfId = this.actorId() ?? '';
    if (this.isAdmin()) {
      return visibleAdminPeople(this.adminUsers() ?? [], selfId, this.query());
    }
    const actor = this.actor();
    if (!actor) return [];
    return courseChatPeople(actor, this.roster(), this.offers(), this.query());
  });

  readonly isLoading = computed(() => {
    if (this.isAdmin()) return this.adminUsers() === null && this.adminError() === null;
    return (
      this.studentPage.isLoading() || this.professorPage.isLoading() || this.teacherPage.isLoading()
    );
  });

  readonly loadError = computed(() => {
    if (this.isAdmin()) return this.adminError();
    if (this.studentPage.error() && this.professorPage.error() && this.teacherPage.error()) {
      return 'No se pudo leer el padrón del curso.';
    }
    return null;
  });

  constructor() {
    effect(onCleanup => {
      if (!this.isAdmin()) return;
      this.adminLoad();
      const sub = this.users
        .listUsers()
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: rows => {
            this.adminUsers.set(rows);
            this.adminError.set(null);
          },
          error: () => this.adminError.set('No se pudo leer el directorio de personas.'),
        });
      onCleanup(() => sub.unsubscribe());
    });

    effect(onCleanup => {
      if (this.isAdmin()) return;
      const actor = this.actor();
      const courseId = this.cohortId();
      const roster = this.roster();
      if (
        !actor ||
        !courseId ||
        this.studentPage.isLoading() ||
        this.professorPage.isLoading() ||
        this.teacherPage.isLoading()
      ) {
        return;
      }
      const course = courseSnapshot(courseId, chatPhase(null), roster, actor);
      const sub = this.chat
        .directory(directoryRequest(actor, course, roster))
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: rows => {
            this.offers.set(rows);
          },
          error: () => undefined,
        });
      onCleanup(() => sub.unsubscribe());
    });
  }

  reload(): void {
    if (this.isAdmin()) {
      this.adminUsers.set(null);
      this.adminError.set(null);
      this.adminLoad.update(count => count + 1);
      return;
    }
    this.studentPage.reload();
    this.professorPage.reload();
    this.teacherPage.reload();
  }

  open(person: CourseChatPerson): void {
    const actor = this.actor();
    const courseId = this.cohortId();
    if (!actor) {
      this.toast.error('Tenés que iniciar sesión para abrir un chat.');
      return;
    }
    const course = courseId
      ? courseSnapshot(courseId, chatPhase(null), this.roster(), actor)
      : null;
    const request = openPeopleRequest(actor, person, course, this.adminReason());
    if (person.kind === 'ADMIN_DIRECT' && !request.reason) {
      this.toast.error('Escribí el motivo del contacto.');
      return;
    }
    this.openingId.set(person.userId);
    this.chat
      .openConversation(request)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: conversation => void this.router.navigate(['/chat/direct', conversation.id]),
        error: (error: unknown) => {
          this.openingId.set(null);
          this.toast.error(this.errorText(error));
        },
      });
  }

  private actor(): DirectoryPerson | null {
    const id = this.actorId();
    const role = this.tokenStore.roles()[0];
    if (!id || !role) return null;
    return { id, role: chatRole(role) };
  }

  private errorText(error: unknown): string {
    if (error instanceof HttpErrorResponse && error.status === 401) {
      return 'El micro no recibió la identidad de la sesión.';
    }
    if (error instanceof HttpErrorResponse && error.status === 403) {
      return 'El padrón de este curso todavía no está en el micro. El chat 1:1 responde 403 hasta que Kafka cargue esa membresía.';
    }
    return 'No se pudo abrir la conversación.';
  }
}
