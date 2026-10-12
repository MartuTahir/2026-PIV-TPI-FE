import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';

import { catchError, finalize, forkJoin, map, Observable, of } from 'rxjs';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericCard,
  GenericEmptyState,
  GenericIcon,
  GenericSpinner,
} from '@2026-p4-fe/ui';

import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import { CohortGroup, CohortParticipant } from '../../data-access/cohort-groups.models';
import {
  CohortGroupsService,
  PARTICIPANTS_PAGE_SIZE,
} from '../../data-access/cohort-groups.service';
import { CohortGroupCreateModalComponent } from '../../ui/cohort-group-create-modal/cohort-group-create-modal.component';
import {
  CohortGroupMembersManagerComponent,
  MoveParticipantsRequest,
} from '../../ui/cohort-group-members-manager/cohort-group-members-manager.component';

import { TPipe } from '../../../../core/i18n';
function groupErrorMessage(error: HttpErrorResponse, fallback: string): string {
  const body: unknown = error.error;
  if (typeof body === 'object' && body !== null && 'message' in body) {
    const message = body.message;
    if (typeof message === 'string' && message.trim()) return message;
  }
  if (error.status === 403) return 'No tenés permisos para administrar grupos en esta cohorte.';
  if (error.status === 404) return 'La cohorte, el grupo o el estudiante ya no está disponible.';
  if (error.status === 409) return 'Ya existe un grupo activo con ese nombre.';
  return fallback;
}

interface MembershipChangeResult {
  participant?: CohortParticipant;
  error?: HttpErrorResponse;
}

/** Container page for cohort groups and their student memberships. */
@Component({
  selector: 'app-cohort-groups-page',
  standalone: true,
  imports: [
    TPipe,
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericCard,
    GenericEmptyState,
    GenericIcon,
    GenericSpinner,
    CohortGroupCreateModalComponent,
    CohortGroupMembersManagerComponent,
  ],
  template: `
    <section class="groups-page">
      <header class="page-header">
        <div>
          <span class="eyebrow">{{ 'courses.groupsPage.organizacionDeLaCohorte' | t }}</span>
          <h1>{{ 'courses.groupsPage.grupos' | t }}</h1>
          <p>{{ 'courses.groupsPage.creaGruposYAdministraQue' | t }}</p>
        </div>
        @if (canWrite()) {
          <generic-button variant="primary" size="sm" (click)="openCreateModal()">
            {{ 'courses.groupsPage.crearGrupo' | t }}
          </generic-button>
        }
      </header>

      @if (successMessage()) {
        <generic-callout tone="green" [title]="'courses.groupsPage.cambiosGuardados' | t">
          <p>{{ successMessage() }}</p>
        </generic-callout>
      }
      @if (actionError()) {
        <generic-callout tone="red" [title]="'courses.groupsPage.noSePudoCompletarLa' | t">
          <p>{{ actionError() }}</p>
        </generic-callout>
      }

      @if (groupsResource.isLoading()) {
        <div class="loading-state">
          <generic-spinner [label]="'courses.groupsPage.cargandoGrupos' | t" />
        </div>
      } @else if (groupsResource.error()) {
        <generic-empty-state
          [title]="'courses.groupsPage.noSePudieronCargarLos' | t"
          [description]="'courses.groupsPage.verificaLaConexionConEl' | t"
        >
          <generic-icon icon name="user" [size]="28" />
          <generic-button action variant="ghost" size="sm" (click)="groupsResource.reload()">
            {{ 'courses.groupsPage.reintentar' | t }}
          </generic-button>
        </generic-empty-state>
      } @else if (groups().length === 0) {
        <generic-empty-state
          [title]="'courses.groupsPage.todaviaNoHayGrupos' | t"
          [description]="'courses.groupsPage.creaElPrimerGrupoPara' | t"
        >
          <span icon class="empty-group-icon" aria-hidden="true">
            <generic-icon name="user" [size]="26" label="" />
            <generic-icon name="user" [size]="20" label="" />
          </span>
          @if (canWrite()) {
            <generic-button action variant="primary" size="sm" (click)="openCreateModal()">
              {{ 'courses.groupsPage.crearPrimerGrupo' | t }}
            </generic-button>
          }
        </generic-empty-state>
      } @else {
        <section class="group-list" [attr.aria-label]="'courses.groupsPage.gruposDeLaCohorte' | t">
          @for (group of groups(); track group.id) {
            <generic-card [tone]="selectedGroupId() === group.id ? 'cyan' : 'default'" padding="sm">
              <div class="group-card-content">
                <span class="group-avatar" aria-hidden="true">
                  <generic-icon name="user" [size]="22" label="" />
                  <generic-icon name="user" [size]="16" label="" />
                </span>
                <div class="group-copy">
                  <h2>{{ group.name }}</h2>
                  <generic-badge tone="neutral" size="sm">
                    {{ 'courses.groupsPage.grupoActivo' | t }}
                  </generic-badge>
                </div>
                <generic-button
                  [variant]="selectedGroupId() === group.id ? 'primary' : 'ghost'"
                  size="sm"
                  (click)="selectGroup(group.id)"
                >
                  {{ selectedGroupId() === group.id ? 'Seleccionado' : 'Administrar' }}
                </generic-button>
              </div>
            </generic-card>
          }
        </section>

        @if (selectedGroup(); as group) {
          @if (studentsResource.isLoading()) {
            <div class="loading-state">
              <generic-spinner [label]="'courses.groupsPage.cargandoEstudiantes' | t" />
            </div>
          } @else if (studentsResource.error()) {
            <generic-empty-state
              [title]="'courses.groupsPage.noSePudieronCargarLos2' | t"
              [description]="
                'courses.groupsPage.reintentaParaContinuarAdministrandoIntegrantes' | t
              "
            >
              <generic-button action variant="ghost" size="sm" (click)="studentsResource.reload()">
                {{ 'courses.groupsPage.reintentar' | t }}
              </generic-button>
            </generic-empty-state>
          } @else {
            <app-cohort-group-members-manager
              [group]="group"
              [participants]="participants()"
              [search]="search()"
              [page]="page()"
              [pageSize]="pageSize"
              [totalPages]="totalPages()"
              [totalElements]="totalElements()"
              [canWrite]="canWrite()"
              [busy]="isMutatingMembership()"
              [availableGroups]="groups()"
              (searchChange)="setSearch($event)"
              (addParticipants)="addParticipants($event)"
              (removeParticipants)="removeParticipants($event)"
              (moveParticipants)="moveParticipants($event)"
              (pageChange)="goToPage($event)"
            />
          }
        }
      }
    </section>

    @if (isCreateModalOpen()) {
      <app-cohort-group-create-modal
        [submitting]="isCreatingGroup()"
        [requestError]="createError()"
        (created)="createGroup($event)"
        (cancelled)="closeCreateModal()"
      />
    }
  `,
  styles: `
    .groups-page {
      display: grid;
      gap: 1.5rem;
    }

    .page-header,
    .group-card-content {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 1rem;
    }

    .page-header {
      align-items: flex-start;
      padding-bottom: 1.25rem;
      border-bottom: 1px solid var(--tpi-border);
    }

    .page-header h1,
    .group-copy h2 {
      margin: 0;
      color: var(--tpi-text);
    }

    .page-header p {
      margin: 0.35rem 0 0;
      color: var(--tpi-text-secondary);
    }

    .eyebrow {
      color: var(--tpi-primary);
      font-size: 0.72rem;
      font-weight: 700;
      letter-spacing: 0.1em;
      text-transform: uppercase;
    }

    .group-list {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(18rem, 1fr));
      gap: 0.75rem;
    }

    .group-avatar,
    .empty-group-icon {
      display: inline-flex;
      align-items: flex-end;
      color: var(--tpi-primary);
    }

    .group-avatar generic-icon + generic-icon,
    .empty-group-icon generic-icon + generic-icon {
      margin-left: -0.3rem;
    }

    .group-copy {
      display: grid;
      justify-items: start;
      gap: 0.4rem;
      min-width: 0;
      margin-right: auto;
    }

    .group-copy h2 {
      overflow-wrap: anywhere;
      font-size: 1rem;
    }

    .loading-state {
      display: grid;
      place-items: center;
      min-height: 12rem;
    }

    @media (max-width: 40rem) {
      .page-header,
      .group-card-content {
        align-items: stretch;
        flex-direction: column;
      }

      .group-list {
        grid-template-columns: 1fr;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CohortGroupsPageComponent {
  private readonly service = inject(CohortGroupsService);
  private readonly facade = inject(CohortContextFacade);

  readonly cohortId = input<string>();
  readonly activeCohortId = computed(() => this.cohortId() ?? this.facade.cohort()?.id);
  readonly canWrite = this.facade.canWrite;
  readonly selectedGroupId = signal('');
  readonly pendingCreatedGroupId = signal('');
  readonly search = signal('');
  readonly page = signal(0);
  readonly pageSize = PARTICIPANTS_PAGE_SIZE;
  readonly participantOverrides = signal<ReadonlyMap<string, CohortParticipant>>(new Map());

  readonly groupsResource = this.service.listGroups(() => this.activeCohortId());
  readonly groups = computed(() => this.groupsResource.value() ?? []);
  readonly selectedGroup = computed<CohortGroup | undefined>(() =>
    this.groups().find(group => group.id === this.selectedGroupId()),
  );
  readonly studentsResource = this.service.listStudents(
    () => (this.selectedGroupId() ? this.activeCohortId() : undefined),
    () => this.page(),
    () => this.search(),
  );
  readonly participants = computed(() => {
    const overrides = this.participantOverrides();
    return (this.studentsResource.value()?.content ?? []).map(participant =>
      participant.id ? (overrides.get(participant.id) ?? participant) : participant,
    );
  });
  readonly totalPages = computed(() => this.studentsResource.value()?.totalPages ?? 0);
  readonly totalElements = computed(
    () =>
      this.studentsResource.value()?.totalElements ??
      this.studentsResource.value()?.total ??
      this.participants().length,
  );

  readonly isCreateModalOpen = signal(false);
  readonly isCreatingGroup = signal(false);
  readonly createError = signal('');
  readonly isMutatingMembership = signal(false);
  readonly actionError = signal('');
  readonly successMessage = signal('');

  constructor() {
    effect(() => {
      const groups = this.groups();
      const selectedId = this.selectedGroupId();
      const pendingId = this.pendingCreatedGroupId();
      if (pendingId && groups.some(group => group.id === pendingId)) {
        this.selectedGroupId.set(pendingId);
        this.pendingCreatedGroupId.set('');
      } else if (
        !pendingId &&
        groups.length > 0 &&
        !groups.some(group => group.id === selectedId)
      ) {
        this.selectedGroupId.set(groups[0].id);
      }
    });
  }

  selectGroup(groupId: string): void {
    this.selectedGroupId.set(groupId);
    this.search.set('');
    this.page.set(0);
    this.actionError.set('');
    this.successMessage.set('');
  }

  openCreateModal(): void {
    if (!this.canWrite()) return;
    this.createError.set('');
    this.isCreateModalOpen.set(true);
  }

  closeCreateModal(): void {
    if (!this.isCreatingGroup()) this.isCreateModalOpen.set(false);
  }

  createGroup(name: string): void {
    const cohortId = this.activeCohortId();
    if (!cohortId || this.isCreatingGroup()) return;

    this.isCreatingGroup.set(true);
    this.createError.set('');
    this.service
      .createGroup(cohortId, { name })
      .pipe(finalize(() => this.isCreatingGroup.set(false)))
      .subscribe({
        next: group => {
          this.isCreateModalOpen.set(false);
          this.selectedGroupId.set(group.id);
          this.pendingCreatedGroupId.set(group.id);
          this.successMessage.set(`El grupo “${group.name}” se creó correctamente.`);
          this.groupsResource.reload();
        },
        error: (error: HttpErrorResponse) =>
          this.createError.set(groupErrorMessage(error, 'No se pudo crear el grupo.')),
      });
  }

  setSearch(search: string): void {
    this.search.set(search);
    this.page.set(0);
  }

  /** Moves to a zero-based page, ignoring indexes outside the available pages. */
  goToPage(index: number): void {
    if (index >= 0 && index < this.totalPages()) this.page.set(index);
  }

  addParticipants(participantIds: readonly string[]): void {
    this.changeMemberships(participantIds, true);
  }

  removeParticipants(participantIds: readonly string[]): void {
    this.changeMemberships(participantIds, false);
  }

  moveParticipants(request: MoveParticipantsRequest): void {
    this.moveMemberships(request);
  }

  private moveMemberships(request: MoveParticipantsRequest): void {
    const cohortId = this.activeCohortId();
    const targetGroup = this.groups().find(group => group.id === request.cohortGroupId);
    if (
      !cohortId ||
      !targetGroup ||
      request.participantIds.length === 0 ||
      !this.canWrite() ||
      this.isMutatingMembership()
    ) {
      return;
    }

    this.isMutatingMembership.set(true);
    this.actionError.set('');
    this.successMessage.set('');
    const requests: Observable<MembershipChangeResult>[] = request.participantIds.map(
      participantId =>
        this.service.moveStudentToGroup(cohortId, participantId, targetGroup.id).pipe(
          map<CohortParticipant, MembershipChangeResult>(participant => ({ participant })),
          catchError((error: HttpErrorResponse) => of<MembershipChangeResult>({ error })),
        ),
    );

    forkJoin(requests)
      .pipe(finalize(() => this.isMutatingMembership.set(false)))
      .subscribe(results => {
        const updatedParticipants: CohortParticipant[] = [];
        const errors: HttpErrorResponse[] = [];
        results.forEach(result => {
          if (result.participant?.id) updatedParticipants.push(result.participant);
          if (result.error) errors.push(result.error);
        });
        if (updatedParticipants.length > 0) {
          this.participantOverrides.update(current => {
            const updated = new Map(current);
            updatedParticipants.forEach(participant => updated.set(participant.id!, participant));
            return updated;
          });
          const noun = updatedParticipants.length === 1 ? 'estudiante' : 'estudiantes';
          this.successMessage.set(
            'Se movieron ' +
              updatedParticipants.length +
              ' ' +
              noun +
              ' a ' +
              targetGroup.name +
              '.',
          );
        }
        if (errors.length > 0) {
          this.actionError.set(
            groupErrorMessage(errors[0], 'No se pudieron mover algunos estudiantes.'),
          );
        }
      });
  }

  private changeMemberships(participantIds: readonly string[], add: boolean): void {
    const cohortId = this.activeCohortId();
    const group = this.selectedGroup();
    if (
      !cohortId ||
      !group ||
      participantIds.length === 0 ||
      !this.canWrite() ||
      this.isMutatingMembership()
    ) {
      return;
    }

    this.isMutatingMembership.set(true);
    this.actionError.set('');
    this.successMessage.set('');
    const requests: Observable<MembershipChangeResult>[] = participantIds.map(participantId => {
      const request = add
        ? this.service.addStudentToGroup(cohortId, participantId, group.id)
        : this.service.removeStudentFromGroup(cohortId, participantId, group.id);
      return request.pipe(
        map<CohortParticipant, MembershipChangeResult>(participant => ({ participant })),
        catchError((error: HttpErrorResponse) => of<MembershipChangeResult>({ error })),
      );
    });

    forkJoin(requests)
      .pipe(finalize(() => this.isMutatingMembership.set(false)))
      .subscribe(results => {
        const updatedParticipants: CohortParticipant[] = [];
        const errors: HttpErrorResponse[] = [];
        results.forEach(result => {
          if (result.participant?.id) updatedParticipants.push(result.participant);
          if (result.error) errors.push(result.error);
        });
        if (updatedParticipants.length > 0) {
          this.participantOverrides.update(current => {
            const updated = new Map(current);
            updatedParticipants.forEach(participant => updated.set(participant.id!, participant));
            return updated;
          });
          const noun = updatedParticipants.length === 1 ? 'estudiante' : 'estudiantes';
          this.successMessage.set(
            'Se actualizaron ' +
              updatedParticipants.length +
              ' ' +
              noun +
              ' de ' +
              group.name +
              '.',
          );
        }
        if (errors.length > 0) {
          this.actionError.set(
            groupErrorMessage(errors[0], 'No se pudieron actualizar algunos estudiantes.'),
          );
        }
      });
  }
}
