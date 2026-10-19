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
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import {
  ActivatedRoute,
  NavigationEnd,
  Router,
  RouterLink,
  RouterLinkActive,
  RouterOutlet,
} from '@angular/router';
import { Observable, forkJoin, of } from 'rxjs';
import { catchError, filter, map, startWith, switchMap } from 'rxjs/operators';

import { GenericBadge, GenericButton, GenericSpinner } from '@2026-p4-fe/ui';

import { AuthService } from '../../../../core/auth/auth.service';
import { HttpGenericService } from '../../../../core/http';
import { ToastService } from '../../../../core/services/toast.service';
import { TokenStoreService } from '../../../../core/services/token-store.service';
import { CountBubbleDirective } from '../../../../shared/ui/count-bubble/count-bubble.directive';
import { AdminUsersService } from '../../../admin/data-access/admin-users.service';
import type { CohortParticipantPageResponse } from '../../../courses/data-access/cohort-groups.models';
import { CoursesService } from '../../../courses/data-access/courses.service';
import { AppealsService } from '../../data-access/appeals.service';
import { ChatPeopleDirectory, courseAccent } from '../../data-access/chat-people-directory';
import type { DirectoryPerson } from '../../data-access/chat.models';
import { ChatService } from '../../data-access/chat.service';
import { CourseChannelPageComponent } from '../course-channel-page/course-channel-page.component';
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
  imports: [
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    GenericBadge,
    GenericButton,
    GenericSpinner,
    CountBubbleDirective,
    CourseChannelPageComponent,
  ],
  template: `
    <div class="desk">
      <aside class="rail" aria-label="Cursos y personas">
        <header class="rail__header">
          <h2 class="rail__title">Chat</h2>
        </header>

        @if (showAppeals()) {
          <a
            class="rail__appeals"
            [routerLink]="appealsLink()"
            routerLinkActive="rail__appeals--active"
          >
            <span>Bandeja de apelaciones</span>
            <generic-badge tone="danger" size="sm" appCountBubble>
              {{ pendingAppeals() }}
            </generic-badge>
          </a>
        }

        @if (loading()) {
          <generic-spinner label="Cargando personas" />
        } @else {
          <section class="rail__course">
            <h3 class="rail__course-name">Mis cursos</h3>
            @for (course of courses(); track course.id) {
              <generic-button
                [variant]="selectedCourse()?.id === course.id ? 'primary' : 'secondary'"
                size="sm"
                type="button"
                (click)="selectCourse(course)"
              >
                {{ course.name }}
              </generic-button>
            }
          </section>

          @if (selectedCourse(); as course) {
            <section class="rail__course">
              <h3 class="rail__course-name">
                <span class="rail__swatch" [style.background]="course.accent"></span>
                {{ course.name }}
              </h3>
              <generic-button variant="primary" size="sm" type="button" (click)="openRoom(course)">
                Sala grupal
              </generic-button>
              @for (person of teachersOf(course); track person.userId) {
                <generic-button
                  variant="secondary"
                  size="sm"
                  type="button"
                  (click)="openPerson(course, person)"
                >
                  {{ person.name }} · Docente
                </generic-button>
              }
              @for (person of studentsOf(course); track person.userId) {
                <generic-button
                  variant="secondary"
                  size="sm"
                  type="button"
                  (click)="openPerson(course, person)"
                >
                  {{ person.name }} · Alumno
                </generic-button>
              }
            </section>
          } @else if (courses().length === 0) {
            <p class="rail__empty">No tenés cursos activos para chatear.</p>
          } @else {
            <p class="rail__empty">Elegí un curso para ver con quién podés hablar.</p>
          }

          @if (isProfessor() || isAdmin()) {
            <section class="rail__course">
              <h3 class="rail__course-name">Administración</h3>
              @if (admins().length === 0) {
                <p class="rail__empty">No hay administradores para abrir un chat.</p>
              }
              @for (person of admins(); track person.userId) {
                <generic-button
                  variant="secondary"
                  size="sm"
                  type="button"
                  (click)="openAdmin(person)"
                >
                  {{ person.name }} · Admin
                </generic-button>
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
        @if (cohortParam(); as courseId) {
          <app-course-channel-page [courseId]="courseId" />
        } @else {
          <router-outlet />
        }
      </section>
    </div>
  `,
  styles: `
    :host {
      display: block;
      min-height: calc(100vh - 4.5rem);
      background: var(--bg-app, var(--tpi-bg));
      color: var(--text-primary, var(--tpi-text));
      font-family: var(--font-ui, var(--tpi-font-family, inherit));
    }

    .desk {
      display: grid;
      grid-template-columns: minmax(16rem, 20rem) minmax(0, 1fr);
      gap: 0.75rem;
      min-height: calc(100vh - 4.5rem);
      padding: 0.75rem;
    }

    .rail,
    .stage {
      min-width: 0;
      border: 1px solid var(--border-subtle, var(--tpi-border));
      border-radius: var(--tpi-radius-lg, 12px);
      background: var(--bg-surface, var(--tpi-surface));
      color: var(--text-primary, var(--tpi-text));
      box-shadow: 0 10px 28px rgb(0 0 0 / 12%);
    }

    .rail {
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
      max-height: calc(100vh - 6rem);
      overflow: auto;
      padding: 1rem;
    }

    .rail generic-button {
      display: block;
      width: 100%;
    }

    .stage {
      display: flex;
      flex-direction: column;
      overflow: auto;
    }

    .stage > :not(router-outlet) {
      display: flex;
      flex: 1 1 auto;
      flex-direction: column;
      min-height: 0;
    }

    .rail__title,
    .rail__course-name,
    .rail__empty {
      margin: 0;
    }

    .rail__title {
      color: var(--text-primary, var(--tpi-text));
      font-size: 1.4rem;
    }

    .rail__appeals {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.75rem;
      padding: 0.8rem 0.9rem;
      border: 1px solid color-mix(in srgb, var(--accent-primary, #be123c) 35%, transparent);
      border-radius: var(--tpi-radius-md, 6px);
      background: color-mix(
        in srgb,
        var(--accent-primary, #be123c) 14%,
        var(--bg-surface, transparent)
      );
      color: var(--text-primary, var(--tpi-text));
      text-decoration: none;
    }

    .rail__appeals--active {
      outline: 2px solid var(--accent-primary, var(--focus-glow));
    }

    .rail__course {
      display: grid;
      gap: 0.4rem;
    }

    .rail__course-name {
      display: flex;
      align-items: center;
      gap: 0.45rem;
      color: var(--text-primary, var(--tpi-text));
      font-size: 0.95rem;
    }

    .rail__swatch {
      width: 0.7rem;
      height: 0.7rem;
      border-radius: 999px;
      box-shadow: 0 0 10px currentColor;
    }

    .rail__empty {
      color: var(--text-muted, var(--tpi-text-secondary));
      font-size: 0.85rem;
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
  private readonly route = inject(ActivatedRoute);
  private readonly directory = inject(ChatPeopleDirectory);
  private readonly destroyRef = inject(DestroyRef);

  readonly path = toSignal(
    this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
      map(event => event.urlAfterRedirects),
      startWith(this.router.url),
    ),
    { initialValue: this.router.url },
  );
  readonly cohortParam = toSignal(this.route.paramMap.pipe(map(params => params.get('cohortId'))), {
    initialValue: this.route.snapshot.paramMap.get('cohortId'),
  });
  private readonly pickedCourseId = signal<string | null>(null);
  private readonly directId = computed(() => {
    const match = /\/chat\/direct\/([0-9a-f-]{36})/i.exec(this.path());
    return match?.[1];
  });
  private readonly directAccess = this.chat.access(() => this.directId());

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
  readonly urlCourseId = computed(() => {
    const match = /\/courses\/([0-9a-f-]{36})/i.exec(this.path());
    return match?.[1] ?? null;
  });
  readonly selectedCourse = computed(() => {
    const onlyCourse = this.courses().length === 1 ? this.courses()[0].id : null;
    const id =
      this.pickedCourseId() ??
      this.urlCourseId() ??
      this.directAccess.value()?.courseId ??
      onlyCourse;
    return this.courses().find(course => course.id === id) ?? null;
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
            return forkJoin(
              cohorts.map(cohort => this.loadCourse(actor, cohort.id, cohort.courseBaseName)),
            );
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
            .pipe(
              catchError(() => of([])),
              takeUntilDestroyed(this.destroyRef),
            )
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

  appealsLink(): string {
    const course = this.selectedCourse();
    return course ? `/chat/courses/${course.id}/appeals` : '/chat/appeals';
  }

  selectCourse(course: DeskCourse): void {
    this.pickedCourseId.set(course.id);
    const url = this.path();
    if (url.includes('/chat/courses/')) {
      void this.router.navigate(['/chat/courses', course.id]);
      return;
    }
    if (/\/courses\/[0-9a-f-]{36}\/chat/i.test(url)) {
      void this.router.navigate(['/courses', course.id, 'chat']);
    }
  }

  openRoom(course: DeskCourse): void {
    this.pickedCourseId.set(course.id);
    void this.router.navigate(['/chat/courses', course.id]);
  }

  openPerson(course: DeskCourse, person: CourseChatPerson): void {
    const actor = this.actor();
    if (!actor) return;
    const snapshot = courseSnapshot(course.id, 'ACTIVE', course.roster, actor);
    this.open(openPeopleRequest(actor, person, snapshot, null));
  }

  openAdmin(person: CourseChatPerson): void {
    const actor = this.actor();
    if (!actor) return;
    this.open(openPeopleRequest(actor, person, null, 'Consulta de la cursada'));
  }

  reload(): void {
    this.reloadNonce.update(value => value + 1);
  }

  private loadCourse(
    actor: DirectoryPerson,
    courseId: string,
    name: string,
  ): Observable<DeskCourse & { roster: RosterPerson[]; people: CourseChatPerson[] }> {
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

  private participants(
    courseId: string,
    role: 'STUDENT' | 'PROFESSOR',
  ): Observable<CohortParticipantPageResponse | { content: [] }> {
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
          void this.router.navigate(['/chat/direct', conversation.id]);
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
