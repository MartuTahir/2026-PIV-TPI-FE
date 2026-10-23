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
  GenericModal,
  GenericSkeleton,
} from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { HelpHintComponent } from '../../../../core/ui/help-hint/help-hint.component';
import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import { CohortGroup, CohortParticipant } from '../../data-access/cohort-groups.models';
import {
  CohortGroupsService,
  PARTICIPANTS_PAGE_SIZE,
} from '../../data-access/cohort-groups.service';
import {
  courseCodeMessage,
  errorStatus,
  userErrorMessage,
} from '../../data-access/http-error.utils';
import { CohortGroupCreateModalComponent } from '../../ui/cohort-group-create-modal/cohort-group-create-modal.component';
import { CohortGroupMembersManagerComponent } from '../../ui/cohort-group-members-manager/cohort-group-members-manager.component';
import { COURSES_HELP_TOPICS } from '../../help-topics';

/**
 * Message for a failed group request: the specific reason the backend reports with its `code`,
 * else a text per status, else the fallback. Never the backend text, which can carry ids.
 */
function groupErrorMessage(error: unknown, fallback: string, i18n: I18nPort): string {
  const specific = courseCodeMessage(error, i18n);
  if (specific) return specific;
  switch (errorStatus(error)) {
    case 403:
      return i18n.t('courses.groups.errors.forbidden');
    case 404:
      return i18n.t('courses.groups.errors.notFound');
    case 409:
      return i18n.t('courses.groups.errors.conflict');
    default:
      return userErrorMessage(error, i18n, i18n.t(fallback));
  }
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
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericCard,
    GenericEmptyState,
    GenericIcon,
    GenericModal,
    GenericSkeleton,
    OverlayFocusDirective,
    CohortGroupCreateModalComponent,
    CohortGroupMembersManagerComponent,
    HelpHintComponent,
    TPipe,
  ],
  template: `
    <section class="groups-page">
      <header class="page-header">
        <div>
          <span class="eyebrow">{{ 'courses.groups.eyebrow' | t }}</span>
          <div class="title-row">
            <h2 class="page-title">{{ 'courses.groups.title' | t }}</h2>
            <app-help-hint [topic]="help.groups" />
          </div>
          <p>{{ 'courses.groups.subtitle' | t }}</p>
        </div>
        @if (canWrite()) {
          <generic-button variant="primary" size="sm" (click)="openCreateModal()">
            {{ 'courses.groups.create' | t }}
          </generic-button>
        }
      </header>

      @if (successMessage()) {
        <generic-callout tone="green" [title]="'courses.general.savedTitle' | t">
          <p>{{ successMessage() }}</p>
        </generic-callout>
      }
      @if (actionError()) {
        <generic-callout tone="danger" [title]="'courses.general.actionErrorTitle' | t">
          <p>{{ actionError() }}</p>
        </generic-callout>
      }

      <p class="tpi-sr-only" role="status">
        {{ groupsResource.isLoading() ? ('courses.groups.loading' | t) : '' }}
      </p>
      @if (groupsResource.isLoading()) {
        <div class="loading-skeleton">
          <generic-skeleton variant="title" aria-hidden="true" />
          <generic-skeleton variant="text" [lines]="6" aria-hidden="true" />
        </div>
      } @else if (groupsResource.error()) {
        <generic-empty-state
          role="status"
          [title]="'courses.groups.loadErrorTitle' | t"
          [description]="'courses.groups.loadErrorBody' | t"
        >
          <generic-icon icon name="user" [size]="28" />
          <generic-button action variant="ghost" size="sm" (click)="groupsResource.reload()">
            {{ 'common.actions.retry' | t }}
          </generic-button>
        </generic-empty-state>
      } @else if (groups().length === 0) {
        <generic-empty-state
          [title]="'courses.groups.emptyTitle' | t"
          [description]="'courses.groups.emptyBody' | t"
        >
          <span icon class="empty-group-icon" aria-hidden="true">
            <generic-icon name="user" [size]="26" label="" />
            <generic-icon name="user" [size]="20" label="" />
          </span>
          @if (canWrite()) {
            <generic-button action variant="primary" size="sm" (click)="openCreateModal()">
              {{ 'courses.groups.createFirst' | t }}
            </generic-button>
          }
        </generic-empty-state>
      } @else {
        <section class="group-list" [attr.aria-label]="'courses.groups.listAria' | t">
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
                    {{ 'courses.groups.active' | t }}
                  </generic-badge>
                </div>
                <div class="group-actions">
                  @if (canWrite()) {
                    <generic-button variant="quiet" size="sm" (click)="openEditModal(group)">
                      <svg
                        xmlns="http://www.w3.org/2000/svg"
                        viewBox="0 0 24 24"
                        width="15"
                        height="15"
                        fill="none"
                        stroke="currentColor"
                        stroke-width="2"
                        stroke-linecap="round"
                        stroke-linejoin="round"
                        aria-hidden="true"
                      >
                        <path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />
                        <path d="m15 5 4 4" />
                      </svg>
                      {{ 'courses.groups.edit' | t }}
                    </generic-button>
                    <generic-button
                      variant="quiet"
                      size="sm"
                      destructive
                      (click)="openDeleteModal(group)"
                    >
                      <svg
                        xmlns="http://www.w3.org/2000/svg"
                        viewBox="0 0 24 24"
                        width="15"
                        height="15"
                        fill="none"
                        stroke="currentColor"
                        stroke-width="2"
                        stroke-linecap="round"
                        stroke-linejoin="round"
                        aria-hidden="true"
                      >
                        <path d="M3 6h18" />
                        <path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" />
                        <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" />
                        <line x1="10" x2="10" y1="11" y2="17" />
                        <line x1="14" x2="14" y1="11" y2="17" />
                      </svg>
                      {{ 'courses.groups.delete' | t }}
                    </generic-button>
                  }
                  @if (groups().length === 1) {
                    <generic-badge tone="cyan" appearance="outline" size="sm">
                      {{ 'courses.groups.singleGroupBadge' | t }}
                    </generic-badge>
                  } @else if (selectedGroupId() === group.id) {
                    <generic-badge tone="primary" size="sm">
                      {{ 'courses.groups.selected' | t }}
                    </generic-badge>
                  } @else {
                    <generic-button variant="ghost" size="sm" (click)="selectGroup(group.id)">
                      {{ 'courses.groups.manage' | t }}
                    </generic-button>
                  }
                </div>
              </div>
            </generic-card>
          }
        </section>

        @if (selectedGroup(); as group) {
          <p class="tpi-sr-only" role="status">
            {{ studentsResource.isLoading() ? ('courses.groups.loadingStudents' | t) : '' }}
          </p>
          @if (studentsResource.isLoading()) {
            <div class="loading-skeleton">
              <generic-skeleton variant="text" [lines]="4" aria-hidden="true" />
            </div>
          } @else if (studentsResource.error()) {
            <generic-empty-state
              role="status"
              [title]="'courses.groups.studentsErrorTitle' | t"
              [description]="'courses.groups.studentsErrorBody' | t"
            >
              <generic-button action variant="ghost" size="sm" (click)="studentsResource.reload()">
                {{ 'common.actions.retry' | t }}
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

    @if (editingGroup(); as groupToEdit) {
      <app-cohort-group-create-modal
        [group]="groupToEdit"
        [submitting]="isEditingGroup()"
        [requestError]="editError()"
        (saved)="updateGroup($event)"
        (cancelled)="closeEditModal()"
      />
    }

    @if (deletingGroup(); as groupToDelete) {
      <generic-modal
        [open]="true"
        [title]="'courses.groups.deleteConfirmTitle' | t"
        size="sm"
        [dismissable]="!isDeletingGroup()"
        (closed)="closeDeleteModal()"
      >
        <p class="delete-confirm-text">
          {{ 'courses.groups.deleteConfirmBody' | t: { name: groupToDelete.name } }}
        </p>

        @if (deleteError()) {
          <generic-callout tone="danger" [title]="'courses.general.actionErrorTitle' | t">
            <p>{{ deleteError() }}</p>
          </generic-callout>
        }

        <div footer class="modal-actions">
          <generic-button
            type="button"
            variant="ghost"
            size="sm"
            [disabled]="isDeletingGroup()"
            (click)="closeDeleteModal()"
          >
            {{ 'courses.common.cancel' | t }}
          </generic-button>
          <generic-button
            type="button"
            variant="danger"
            size="sm"
            [disabled]="isDeletingGroup()"
            (click)="confirmDeleteGroup()"
          >
            {{ 'courses.groups.deleteConfirmAction' | t }}
          </generic-button>
        </div>
      </generic-modal>
    }
  `,
  styles: `
    .groups-page {
      display: grid;
      gap: var(--page-gap);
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

    .title-row {
      display: flex;
      flex-shrink: 0;
      align-items: center;
      gap: var(--space-1);
      min-width: 0;
    }

    .page-header h2,
    .page-title {
      margin: 0;
      font-size: var(--fs-h2);
      font-weight: 700;
      color: var(--tpi-text);
      letter-spacing: -0.01em;
    }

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

    .loading-skeleton {
      display: grid;
      gap: 0.75rem;
      padding: 1rem 0;
    }

    .group-actions {
      display: flex;
      align-items: center;
      gap: 0.5rem;
    }

    .modal-actions {
      display: flex;
      justify-content: flex-end;
      gap: 0.75rem;
      width: 100%;
    }

    .delete-confirm-text {
      margin: 0 0 1rem;
      color: var(--tpi-text);
      font-size: 0.95rem;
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
  private readonly i18n = inject(I18nPort);

  readonly cohortId = input<string>();
  readonly activeCohortId = computed(() => this.cohortId() ?? this.facade.cohort()?.id);
  readonly canWrite = this.facade.canWrite;

  /** Help of the groups, beside the page title. */
  protected readonly help = COURSES_HELP_TOPICS;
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
  readonly editingGroup = signal<CohortGroup | null>(null);
  readonly isEditingGroup = signal(false);
  readonly editError = signal('');
  readonly deletingGroup = signal<CohortGroup | null>(null);
  readonly isDeletingGroup = signal(false);
  readonly deleteError = signal('');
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
          this.successMessage.set(this.i18n.t('courses.groups.created', { name: group.name }));
          this.groupsResource.reload();
        },
        error: (error: HttpErrorResponse) =>
          this.createError.set(groupErrorMessage(error, 'courses.groups.createError', this.i18n)),
      });
  }

  openEditModal(group: CohortGroup): void {
    if (!this.canWrite()) return;
    this.editError.set('');
    this.editingGroup.set(group);
  }

  closeEditModal(): void {
    if (!this.isEditingGroup()) this.editingGroup.set(null);
  }

  updateGroup(name: string): void {
    const cohortId = this.activeCohortId();
    const group = this.editingGroup();
    if (!cohortId || !group || this.isEditingGroup()) return;

    this.isEditingGroup.set(true);
    this.editError.set('');
    this.service
      .updateGroup(cohortId, group.id, { name })
      .pipe(finalize(() => this.isEditingGroup.set(false)))
      .subscribe({
        next: updated => {
          this.editingGroup.set(null);
          this.successMessage.set(this.i18n.t('courses.groups.edited', { name: updated.name }));
          this.groupsResource.reload();
          this.studentsResource.reload();
        },
        error: (error: HttpErrorResponse) =>
          this.editError.set(groupErrorMessage(error, 'courses.groups.editError', this.i18n)),
      });
  }

  openDeleteModal(group: CohortGroup): void {
    if (!this.canWrite()) return;
    this.deleteError.set('');
    this.deletingGroup.set(group);
  }

  closeDeleteModal(): void {
    if (!this.isDeletingGroup()) this.deletingGroup.set(null);
  }

  confirmDeleteGroup(): void {
    const cohortId = this.activeCohortId();
    const group = this.deletingGroup();
    if (!cohortId || !group || this.isDeletingGroup()) return;

    this.isDeletingGroup.set(true);
    this.deleteError.set('');
    this.service
      .deleteGroup(cohortId, group.id)
      .pipe(finalize(() => this.isDeletingGroup.set(false)))
      .subscribe({
        next: () => {
          const wasSelected = this.selectedGroupId() === group.id;
          this.deletingGroup.set(null);
          this.successMessage.set(this.i18n.t('courses.groups.deleted'));
          if (wasSelected) {
            const nextGroup = this.groups().find(g => g.id !== group.id);
            this.selectedGroupId.set(nextGroup?.id ?? '');
          }
          this.groupsResource.reload();
          this.studentsResource.reload();
        },
        error: (error: unknown) =>
          this.deleteError.set(
            // The only conflict of a delete is a group still used by an access restriction.
            errorStatus(error) === 409
              ? this.i18n.t('courses.groups.errors.usedByRestriction')
              : groupErrorMessage(error, 'courses.groups.deleteError', this.i18n),
          ),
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
          this.successMessage.set(
            this.i18n.t('courses.groups.updated', {
              count: updatedParticipants.length,
              noun: this.studentNoun(updatedParticipants.length),
              group: group.name,
            }),
          );
        }
        if (errors.length > 0) {
          this.actionError.set(
            groupErrorMessage(errors[0], 'courses.groups.updateError', this.i18n),
          );
        }
      });
  }

  private studentNoun(count: number): string {
    return this.i18n.t(count === 1 ? 'courses.groups.student' : 'courses.groups.students');
  }
}
