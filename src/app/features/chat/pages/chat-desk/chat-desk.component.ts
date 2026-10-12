import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { forkJoin, of } from 'rxjs';
import { catchError, map, switchMap } from 'rxjs/operators';

import { GenericBadge, GenericButton, GenericSpinner } from '@2026-p4-fe/ui';

import { AuthService } from '../../../../core/auth/auth.service';
import { HttpGenericService } from '../../../../core/http';
import { ToastService } from '../../../../core/services/toast.service';
import { TokenStoreService } from '../../../../core/services/token-store.service';
import { AdminUsersService } from '../../../admin/data-access/admin-users.service';
import type { CohortParticipantPageResponse } from '../../../courses/data-access/cohort-groups.models';
import { CoursesService } from '../../../courses/data-access/courses.service';
import { AppealsService } from '../../data-access/appeals.service';
import {
  ChatPeopleDirectory,
  courseAccent,
} from '../../data-access/chat-people-directory';
import type { DirectoryPerson } from '../../data-access/chat.models';
import { ChatService } from '../../data-access/chat.service';
import type { CourseChatPerson, RosterPerson } from '../../data-access/course-people.logic';
import {
  chatRole,
  courseChatPeople,
  courseSnapshot,
  openPeopleRequest,
  rosterPerson,
} from '../../data-access/course-people.logic';

/** One course the signed-in person can open from the rail. */
interface DeskCourse {
  readonly id: string;
  readonly name: string;
  readonly accent: string;
  readonly roster: readonly RosterPerson[];
  readonly people: readonly CourseChatPerson[];
}

/**
 * Chat shell: people on the left, the open room on the right.
 * Professors also get the appeals inbox and the pending count.
 */
@Component({
  selector: 'app-chat-desk',
  standalone: true,
  imports: [RouterOutlet, RouterLink, RouterLinkActive, GenericBadge, GenericButton, GenericSpinner],
  template: `
    <div class="desk">
      <aside class="rail" aria-label="Personas y salas">
        <header class="rail__header">
          <p class="rail__kicker">Arcade</p>
          <h2 class="rail__title">Chat</h2>
        </header>

        @if (showAppeals()) {
          <a
            class="rail__appeals"
            routerLink="/chat/appeals"
            routerLinkActive="rail__appeals--active"
          >
            <span>Bandeja de apelaciones</span>
            <generic-badge tone="red" size="sm">{{ pendingAppeals() }}</generic-badge>
          </a>
        }

        @if (loading()) {
          <generic-spinner label="Cargando personas" />
        } @else {
          @for (course of courses(); track course.id) {
            <section class="rail__course">
              <h3 class="rail__course-name">
                <span class="rail__swatch" [style.background]="course.accent"></span>
                {{ course.name }}
              </h3>
              <button type="button" class="rail__person rail__person--room" (click)="openRoom(course)">
                Sala grupal
              </button>
              @if (!isProfessor()) {
                @for (person of teachersOf(course); track person.userId) {
                  <button type="button" class="rail__person" (click)="openPerson(course, person)">
                    <span class="rail__name">{{ person.name }}</span>
                    <span class="rail__role">Docente</span>
                  </button>
                }
              }
              @for (person of studentsOf(course); track person.userId) {
                <button type="button" class="rail__person" (click)="openPerson(course, person)">
                  <span class="rail__name">{{ person.name }}</span>
                  <span class="rail__role">Alumno</span>
                </button>
              }
            </section>
          }

          @if (teachers().length > 0 && isProfessor()) {
            <section class="rail__course">
              <h3 class="rail__course-name">Docentes</h3>
              @for (person of teachers(); track person.userId) {
                <button type="button" class="rail__person" (click)="openTeacher(person)">
                  <span class="rail__name">{{ person.name }}</span>
                  <span class="rail__role">Docente</span>
                </button>
              }
            </section>
          }

          @if (isProfessor() || isAdmin()) {
            <section class="rail__course">
              <h3 class="rail__course-name">Administración</h3>
              @if (admins().length === 0) {
                <p class="rail__empty">No hay administradores para abrir un chat.</p>
              }
              @for (person of admins(); track person.userId) {
                <button type="button" class="rail__person" (click)="openAdmin(person)">
                  <span class="rail__name">{{ person.name }}</span>
                  <span class="rail__role">Admin</span>
                </button>
              }
            </section>
          }
        }

        @if (loadError()) {
          <p class="rail__empty">{{ loadError() }}</p>
          <generic-button variant="ghost" size="sm" type="button" (click)="reload()">
            Reintentar
          </generic-button>
        }
      </aside>

      <section class="stage">
        <router-outlet />
      </section>
    </div>
  `,
  styles: `
    :host {
      display: block;
      min-height: calc(100vh - 4.5rem);
      background:
        radial-gradient(circle at 0 0, rgba(56, 189, 248, 0.18), transparent 26rem),
        radial-gradient(circle at 100% 100%, rgba(168, 85, 247, 0.16), transparent 24rem),
        #070b16;
    }

    .desk {
      display: grid;
      grid-template-columns: minmax(17rem, 22rem) minmax(0, 1fr);
      gap: 1rem;
      min-height: calc(100vh - 4.5rem);
      padding: 1rem;
    }

    .rail,
    .stage {
      min-width: 0;
      border-radius: 1.25rem;
      background: rgba(10, 16, 32, 0.92);
      box-shadow:
        0 18px 40px rgba(0, 0, 0, 0.35),
        inset 0 0 0 1px rgba(125, 211, 252, 0.28);
    }

    .rail {
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
      max-height: calc(100vh - 6.5rem);
      overflow: auto;
      padding: 1rem;
      color: #e2e8f0;
    }

    .stage {
      overflow: auto;
      color: #e2e8f0;
    }

    .rail__kicker {
      margin: 0;
      color: #7dd3fc;
      font-size: 0.75rem;
      letter-spacing: 0.16em;
      text-transform: uppercase;
    }

    .rail__title,
    .rail__course-name,
    .rail__empty {
      margin: 0;
    }

    .rail__title {
      font-size: 1.4rem;
    }

    .rail__appeals {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.75rem;
      padding: 0.8rem 0.9rem;
      border-radius: 0.9rem;
      background: #3f1218;
      box-shadow: 0 8px 20px rgba(190, 18, 60, 0.25);
      color: #fecdd3;
      text-decoration: none;
    }

    .rail__appeals--active {
      outline: 2px solid #fb7185;
    }

    .rail__course {
      display: grid;
      gap: 0.4rem;
    }

    .rail__course-name {
      display: flex;
      align-items: center;
      gap: 0.45rem;
      color: #f8fafc;
      font-size: 0.95rem;
    }

    .rail__swatch {
      width: 0.7rem;
      height: 0.7rem;
      border-radius: 999px;
      box-shadow: 0 0 10px currentColor;
    }

    .rail__person {
      display: flex;
      justify-content: space-between;
      gap: 0.5rem;
      width: 100%;
      padding: 0.65rem 0.75rem;
      border: 0;
      border-radius: 0.85rem;
      background: #111827;
      box-shadow: 0 8px 18px rgba(0, 0, 0, 0.25);
      color: inherit;
      text-align: left;
      cursor: pointer;
    }

    .rail__person--room {
      background: linear-gradient(180deg, #1e3a8a, #172554);
    }

    .rail__name {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .rail__role,
    .rail__empty {
      color: #94a3b8;
      font-size: 0.75rem;
    }

    @media (max-width: 60rem) {
      .desk {
        grid-template-columns: 1fr;
      }

      .rail {
        max-height: 22rem;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChatDeskComponent {
  private readonly coursesApi = inject(CoursesService);
  private readonly http = inject(HttpGenericService);
  private readonly users = inject(AdminUsersService);
  private readonly appeals = inject(AppealsService);
  private readonly chat = inject(ChatService);
  private readonly auth = inject(AuthService);
  private readonly tokenStore = inject(TokenStoreService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly directory = inject(ChatPeopleDirectory);
  private readonly destroyRef = inject(DestroyRef);

  readonly courses = signal<readonly DeskCourse[]>([]);
  readonly admins = signal<readonly CourseChatPerson[]>([]);
  readonly pendingAppeals = signal(0);
  readonly loading = signal(true);
  readonly loadError = signal<string | null>(null);
  private readonly reloadNonce = signal(0);

  readonly roles = computed(() => this.tokenStore.roles());
  readonly isProfessor = computed(() => this.roles().includes('PROFESSOR'));
  readonly isAdmin = computed(() => this.roles().includes('ADMIN'));
  readonly showAppeals = computed(() => this.isProfessor() || this.isAdmin());
  readonly teachers = computed(() => {
    const seen = new Set<string>();
    const people: CourseChatPerson[] = [];
    for (const course of this.courses()) {
      for (const person of course.people) {
        if (person.role !== 'PROFESSOR' || seen.has(person.userId)) continue;
        seen.add(person.userId);
        people.push(person);
      }
    }
    return people;
  });

  constructor() {
    effect(onCleanup => {
      this.reloadNonce();
      const actor = this.actor();
      if (!actor) {
        this.loading.set(false);
        return;
      }
      this.loading.set(true);
      this.loadError.set(null);
      const coursesSub = this.coursesApi
        .getMyCohorts('ACTIVE')
        .pipe(
          switchMap(cohorts => {
            this.loadAppeals(cohorts.map(cohort => cohort.id));
            if (cohorts.length === 0) return of([] as DeskCourse[]);
            return forkJoin(cohorts.map(cohort => this.loadCourse(actor, cohort.id, cohort.courseBaseName)));
          }),
          takeUntilDestroyed(this.destroyRef),
        )
        .subscribe({
          next: rows => {
            this.courses.set(rows);
            this.loading.set(false);
          },
          error: () => {
            this.loadError.set('No se pudieron leer los cursos del chat.');
            this.loading.set(false);
          },
        });
      const adminSub = this.showAppeals()
        ? this.users
            .listUsers()
            .pipe(catchError(() => of([])), takeUntilDestroyed(this.destroyRef))
            .subscribe(rows => {
              const admins = rows
                .filter(user => user.role === 'ADMIN' && user.id !== actor.id)
                .map(user => ({
                  userId: user.id,
                  name: `${user.firstNames} ${user.lastNames}`.trim() || 'Administración',
                  legajo: user.legajo ?? null,
                  role: 'ADMIN' as const,
                  kind: 'ADMIN_DIRECT' as const,
                  access: 'OPEN' as const,
                }));
              this.directory.remember(admins);
              this.admins.set(admins);
            })
        : null;
      onCleanup(() => {
        coursesSub.unsubscribe();
        adminSub?.unsubscribe();
      });
    });
  }

  studentsOf(course: DeskCourse): readonly CourseChatPerson[] {
    return course.people.filter(person => person.role === 'STUDENT');
  }

  teachersOf(course: DeskCourse): readonly CourseChatPerson[] {
    return course.people.filter(person => person.role === 'PROFESSOR');
  }

  openRoom(course: DeskCourse): void {
    void this.router.navigate(['/chat/courses', course.id]);
  }

  openPerson(course: DeskCourse, person: CourseChatPerson): void {
    const actor = this.actor();
    if (!actor) return;
    const snapshot = courseSnapshot(course.id, 'ACTIVE', course.roster, actor);
    this.open(openPeopleRequest(actor, person, snapshot, null));
  }

  openTeacher(person: CourseChatPerson): void {
    const course = this.courses().find(item => item.people.some(peer => peer.userId === person.userId));
    if (course) this.openPerson(course, person);
  }

  openAdmin(person: CourseChatPerson): void {
    const actor = this.actor();
    if (!actor) return;
    this.open(openPeopleRequest(actor, person, null, 'Consulta de la cursada'));
  }

  reload(): void {
    this.reloadNonce.update(value => value + 1);
  }

  private loadCourse(actor: DirectoryPerson, courseId: string, name: string) {
    return forkJoin({
      students: this.participants(courseId, 'STUDENT'),
      professors: this.participants(courseId, 'PROFESSOR'),
    }).pipe(
      map(({ students, professors }) => {
        const roster = [...(students.content ?? []), ...(professors.content ?? [])]
          .map(row => rosterPerson(row))
          .filter((row): row is RosterPerson => row !== null);
        this.directory.remember(roster);
        return {
          id: courseId,
          name: name || 'Curso',
          accent: courseAccent(courseId),
          roster,
          people: courseChatPeople(actor, roster, [], ''),
        };
      }),
      catchError(() =>
        of({
          id: courseId,
          name: name || 'Curso',
          accent: courseAccent(courseId),
          roster: [],
          people: [],
        }),
      ),
    );
  }

  private participants(courseId: string, role: 'STUDENT' | 'PROFESSOR') {
    return this.http
      .get<CohortParticipantPageResponse>(
        `/course/course-cohorts/${encodeURIComponent(courseId)}/participants?role=${role}&page=0&size=100`,
      )
      .pipe(catchError(() => of({ content: [] })));
  }

  private loadAppeals(courseIds: readonly string[]): void {
    if (!this.showAppeals() || courseIds.length === 0) {
      this.pendingAppeals.set(0);
      return;
    }
    forkJoin(courseIds.map(id => this.appeals.getAppeals(id).pipe(catchError(() => of([])))))
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(lists => {
        this.pendingAppeals.set(lists.reduce((total, list) => total + list.length, 0));
      });
  }

  private open(request: ReturnType<typeof openPeopleRequest>): void {
    this.chat
      .openConversation(request)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: conversation => {
          const kind = conversation.kind;
          const commands =
            kind === 'STUDENT_TEACHER' ? ['/chat/direct', conversation.id] : ['/chat', conversation.id];
          void this.router.navigate(commands);
        },
        error: (error: unknown) => {
          if (error instanceof HttpErrorResponse && error.status === 403) {
            this.toast.error('Esa conversación todavía no está habilitada.');
            return;
          }
          this.toast.error('No se pudo abrir la conversación.');
        },
      });
  }

  private actor(): DirectoryPerson | null {
    const id = this.auth.currentUser()?.id ?? this.tokenStore.userId();
    const role = this.tokenStore.roles()[0];
    if (!id || !role) return null;
    return { id, role: chatRole(role) };
  }
}
