import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { finalize } from 'rxjs';

import {
  GenericButton,
  GenericEmptyState,
  GenericModal,
  GenericSpinner,
  ToastService,
} from '@2026-p4-fe/ui';

import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import {
  CohortParticipant,
  CohortParticipantRole,
} from '../../data-access/cohort-participant.models';
import { CohortParticipantsService } from '../../data-access/cohort-participants.service';
import { CohortParticipantsTableComponent } from '../../ui/cohort-participants-table/cohort-participants-table.component';

/**
 * Smart container page for cohort participants management.
 * Coordinates reactive data queries, live search, role filtering, pagination,
 * and role/group edit modal workflows.
 */
@Component({
  selector: 'app-cohort-participants-page',
  standalone: true,
  imports: [
    GenericButton,
    GenericEmptyState,
    GenericModal,
    GenericSpinner,
    CohortParticipantsTableComponent,
  ],
  templateUrl: './cohort-participants-page.component.html',
  styleUrl: './cohort-participants-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CohortParticipantsPageComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly contextFacade = inject(CohortContextFacade);
  private readonly participantsService = inject(CohortParticipantsService);
  private readonly toast = inject(ToastService);

  /** Route parameter input if bound by the router. */
  readonly cohortId = input<string>();

  /** Effective cohort ID resolved from input, facade or route param hierarchy. */
  readonly effectiveCohortId = computed<string>(() => {
    const fromInput = this.cohortId();
    if (fromInput) {
      return fromInput;
    }
    const fromFacade = this.contextFacade.cohort()?.id;
    if (fromFacade) {
      return fromFacade;
    }
    return (
      this.route.snapshot.paramMap.get('cohortId') ??
      this.route.parent?.snapshot.paramMap.get('cohortId') ??
      ''
    );
  });

  /** Live search query term (matches name or email). */
  readonly searchTerm = signal<string>('');

  /** Participant role filter ('', 'STUDENT', 'PROFESSOR', etc.). */
  readonly roleFilter = signal<string>('');

  /** Active zero-based page index. */
  readonly page = signal<number>(0);

  /** Items per page. */
  readonly pageSize = signal<number>(10);

  /** Active participant being edited for role change. */
  readonly editingRoleParticipant = signal<CohortParticipant | null>(null);

  /** Target role selected in role change modal. */
  readonly selectedNewRole = signal<CohortParticipantRole>('STUDENT');

  /** Active participant being edited for group assignment. */
  readonly editingGroupParticipant = signal<CohortParticipant | null>(null);

  /** Target group identifier in group modal. */
  readonly newGroupId = signal<string>('');

  /** Submission in-flight indicator for modals. */
  readonly isSubmitting = signal<boolean>(false);

  /** Action error banner text. */
  readonly actionError = signal<string>('');

  /**
   * Declarative query resource using Angular 22 httpResource.
   * Auto-refetches whenever effectiveCohortId, searchTerm, roleFilter, page or pageSize update.
   */
  readonly participantsResource = this.participantsService.getCohortParticipantsResource(
    () => this.effectiveCohortId(),
    () => this.searchTerm(),
    () => this.roleFilter(),
    () => this.page(),
    () => this.pageSize(),
  );

  /** Extracted list of participant items. */
  readonly participants = computed<CohortParticipant[]>(
    () => this.participantsResource.value()?.content ?? [],
  );

  /** Total matching items across all pages. */
  readonly totalElements = computed<number>(
    () => this.participantsResource.value()?.totalElements ?? 0,
  );

  /** Total page count. */
  readonly totalPages = computed<number>(() => this.participantsResource.value()?.totalPages ?? 1);

  /** Loading state flag. */
  readonly isLoading = computed<boolean>(() => this.participantsResource.isLoading());

  /** Error state flag. */
  readonly hasError = computed<boolean>(() => !!this.participantsResource.error());

  onSearchInput(event: Event): void {
    const target = event.target as HTMLInputElement;
    this.searchTerm.set(target.value);
    this.page.set(0);
  }

  onRoleFilterChange(event: Event): void {
    const target = event.target as HTMLSelectElement;
    this.roleFilter.set(target.value);
    this.page.set(0);
  }

  onPageChange(newPage: number): void {
    this.page.set(newPage);
  }

  refresh(): void {
    this.participantsResource.reload();
  }

  openRoleModal(participant: CohortParticipant): void {
    this.editingRoleParticipant.set(participant);
    this.selectedNewRole.set(participant.role);
    this.actionError.set('');
  }

  closeRoleModal(): void {
    this.editingRoleParticipant.set(null);
  }

  onNewRoleChange(event: Event): void {
    const target = event.target as HTMLSelectElement;
    this.selectedNewRole.set(target.value as CohortParticipantRole);
  }

  saveRoleChange(): void {
    const participant = this.editingRoleParticipant();
    const cohortId = this.effectiveCohortId();
    if (!participant || !cohortId) {
      return;
    }

    this.isSubmitting.set(true);
    this.actionError.set('');

    this.participantsService
      .changeParticipantRole(cohortId, participant.id, {
        newRole: this.selectedNewRole(),
      })
      .pipe(finalize(() => this.isSubmitting.set(false)))
      .subscribe({
        next: () => {
          this.closeRoleModal();
          this.participantsResource.reload();
          this.toast.show('Rol actualizado correctamente', { tone: 'green' });
        },
        error: (err: unknown) => {
          const message = err instanceof Error ? err.message : 'No se pudo actualizar el rol.';
          this.actionError.set(message);
        },
      });
  }

  openGroupModal(participant: CohortParticipant): void {
    this.editingGroupParticipant.set(participant);
    this.newGroupId.set(participant.groupId ?? '');
    this.actionError.set('');
  }

  closeGroupModal(): void {
    this.editingGroupParticipant.set(null);
  }

  onGroupIdInput(event: Event): void {
    const target = event.target as HTMLInputElement;
    this.newGroupId.set(target.value.trim());
  }

  saveGroupAssignment(): void {
    const participant = this.editingGroupParticipant();
    const cohortId = this.effectiveCohortId();
    if (!participant || !cohortId) {
      return;
    }

    this.isSubmitting.set(true);
    this.actionError.set('');

    const targetGroup = this.newGroupId().trim() || null;

    this.participantsService
      .assignParticipantGroup(cohortId, participant.id, {
        cohortGroupId: targetGroup,
      })
      .pipe(finalize(() => this.isSubmitting.set(false)))
      .subscribe({
        next: () => {
          this.closeGroupModal();
          this.participantsResource.reload();
          this.toast.show('Grupo actualizado correctamente', { tone: 'green' });
        },
        error: (err: unknown) => {
          const message = err instanceof Error ? err.message : 'No se pudo actualizar el grupo.';
          this.actionError.set(message);
        },
      });
  }

  dismissActionError(): void {
    this.actionError.set('');
  }

  getParticipantSubtitle(participant: CohortParticipant): string {
    return participant.email;
  }
}
