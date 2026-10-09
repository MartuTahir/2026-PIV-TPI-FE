import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  input,
  output,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';

import {
  GenericBadge,
  GenericButton,
  GenericCheckbox,
  GenericEmptyState,
  GenericInput,
  GenericSelect,
  GenericSelectOption,
} from '@2026-p4-fe/ui';

import {
  CohortGroup,
  CohortParticipant,
  cohortParticipantEmail,
  cohortParticipantName,
  participantBelongsToGroup,
} from '../../data-access/cohort-groups.models';

interface ParticipantOption {
  value: string;
  label: string;
  description: string;
  disabled?: boolean;
}

export interface MoveParticipantsRequest {
  participantIds: readonly string[];
  cohortGroupId: string;
}

/** Transfer-style editor for the students of one cohort group. */
@Component({
  selector: 'app-cohort-group-members-manager',
  standalone: true,
  imports: [
    GenericBadge,
    GenericButton,
    GenericCheckbox,
    GenericEmptyState,
    GenericInput,
    GenericSelect,
    FormsModule,
  ],
  template: `
    <section class="manager" [attr.aria-labelledby]="'group-title-' + group().id">
      <header class="manager-header">
        <div>
          <span class="eyebrow">Administrar integrantes</span>
          <h2 [id]="'group-title-' + group().id">{{ group().name }}</h2>
        </div>
        <generic-badge tone="cyan" appearance="outline" size="sm">
          {{ memberOptions().length }} integrantes en esta página
        </generic-badge>
      </header>

      <div class="search-row">
        <generic-input
          label="Buscar estudiantes"
          placeholder="Nombre, apellido o email"
          [value]="searchDraft()"
          (valueChange)="searchDraft.set($event)"
        />
        <div class="search-actions">
          <generic-button variant="primary" size="sm" [disabled]="busy()" (click)="applySearch()">
            Buscar
          </generic-button>
          <generic-button variant="ghost" size="sm" [disabled]="busy()" (click)="clearSearch()">
            Limpiar
          </generic-button>
        </div>
      </div>

      <div class="transfer-grid">
        <section class="participant-panel" aria-labelledby="current-members-title">
          <div class="panel-heading">
            <h3 id="current-members-title">Miembros del grupo</h3>
            <span>{{ memberOptions().length }}</span>
          </div>
          @if (memberOptions().length > 0) {
            <div class="participant-options">
              @for (option of memberOptions(); track option.value) {
                <generic-checkbox
                  [label]="option.label"
                  [description]="option.description"
                  [checked]="selectedMemberIds().has(option.value)"
                  [disabled]="busy()"
                  (checkedChange)="toggleMember(option.value, $event)"
                />
              }
            </div>
            @if (canWrite() && movableGroupOptions().length > 0) {
              <form class="move-form" (ngSubmit)="moveSelected()">
                <generic-select
                  label="Mover seleccionados a"
                  placeholder="Elegí grupo destino"
                  [options]="movableGroupOptions()"
                  [value]="selectedMoveGroupId()"
                  [disabled]="busy() || selectedMemberIds().size === 0"
                  (valueChange)="selectedMoveGroupId.set($event)"
                />
                <generic-button
                  variant="primary"
                  size="sm"
                  type="submit"
                  [disabled]="busy() || selectedMemberIds().size === 0 || !selectedMoveGroupId()"
                >
                  Cambiar grupo ({{ selectedMemberIds().size }})
                </generic-button>
              </form>
            }
          } @else {
            <generic-empty-state
              title="Grupo sin integrantes"
              description="Seleccioná un estudiante disponible y presioná Añadir."
            />
          }
        </section>

        <div class="transfer-actions" aria-label="Acciones de integrantes">
          <generic-button
            variant="primary"
            size="sm"
            [disabled]="!canWrite() || busy() || selectedCandidateIds().size === 0"
            (click)="addSelected()"
          >
            ← Añadir ({{ selectedCandidateIds().size }})
          </generic-button>
          <generic-button
            variant="secondary"
            size="sm"
            [disabled]="!canWrite() || busy() || selectedMemberIds().size === 0"
            (click)="removeSelected()"
          >
            Quitar ({{ selectedMemberIds().size }}) →
          </generic-button>
        </div>

        <section class="participant-panel" aria-labelledby="available-students-title">
          <div class="panel-heading">
            <h3 id="available-students-title">Estudiantes disponibles</h3>
            <span>{{ candidateOptions().length }}</span>
          </div>
          @if (candidateOptions().length > 0) {
            <div class="participant-options">
              @for (option of candidateOptions(); track option.value) {
                <generic-checkbox
                  [label]="option.label"
                  [description]="option.description"
                  [checked]="selectedCandidateIds().has(option.value)"
                  [disabled]="busy() || (option.disabled ?? false)"
                  (checkedChange)="toggleCandidate(option.value, $event)"
                />
              }
            </div>
          } @else {
            <generic-empty-state
              title="Sin estudiantes disponibles"
              description="No hay coincidencias para añadir en esta página."
            />
          }
        </section>
      </div>

      @if (totalPages() > 1) {
        <footer class="pagination">
          <span>
            Página {{ page() + 1 }} de {{ totalPages() }} · {{ totalElements() }} estudiantes
          </span>
          <div>
            <generic-button
              variant="ghost"
              size="sm"
              [disabled]="page() === 0 || busy()"
              (click)="previousPage.emit()"
            >
              Anterior
            </generic-button>
            <generic-button
              variant="ghost"
              size="sm"
              [disabled]="page() >= totalPages() - 1 || busy()"
              (click)="nextPage.emit()"
            >
              Siguiente
            </generic-button>
          </div>
        </footer>
      }
    </section>
  `,
  styles: `
    .manager {
      display: grid;
      gap: 1.25rem;
      padding: 1.25rem;
      border: 1px solid var(--tpi-border);
      border-radius: 12px;
      background: var(--tpi-surface);
    }

    .manager-header,
    .search-row,
    .panel-heading,
    .pagination,
    .pagination div {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 1rem;
    }

    .manager-header h2,
    .panel-heading h3 {
      margin: 0;
      color: var(--tpi-text);
    }

    .eyebrow {
      color: var(--tpi-primary);
      font-size: 0.72rem;
      font-weight: 700;
      letter-spacing: 0.1em;
      text-transform: uppercase;
    }

    .search-row generic-input {
      flex: 1;
    }

    .search-actions,
    .transfer-actions {
      display: flex;
      gap: 0.5rem;
    }

    .transfer-grid {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
      gap: 1rem;
      align-items: stretch;
    }

    .participant-panel {
      min-height: 20rem;
      padding: 1rem;
      overflow: auto;
      border: 1px solid var(--tpi-border);
      border-radius: 8px;
      background: var(--tpi-bg);
    }

    .participant-options {
      display: grid;
      gap: 0.5rem;
    }

    .move-form {
      display: flex;
      align-items: flex-end;
      gap: 0.75rem;
      margin-top: 1rem;
      padding-top: 1rem;
      border-top: 1px solid var(--tpi-border);
    }

    .move-form generic-select {
      flex: 1;
    }

    .panel-heading {
      margin-bottom: 1rem;
      padding-bottom: 0.75rem;
      border-bottom: 1px solid var(--tpi-border);
    }

    .panel-heading h3 {
      font-size: 0.95rem;
    }

    .panel-heading span,
    .pagination {
      color: var(--tpi-text-secondary);
      font-size: 0.8rem;
    }

    .transfer-actions {
      flex-direction: column;
      justify-content: center;
    }

    .pagination {
      padding-top: 1rem;
      border-top: 1px solid var(--tpi-border);
    }

    @media (max-width: 52rem) {
      .manager-header,
      .search-row,
      .pagination {
        align-items: stretch;
        flex-direction: column;
      }

      .transfer-grid {
        grid-template-columns: 1fr;
      }

      .transfer-actions {
        flex-direction: row;
        justify-content: center;
      }

      .move-form {
        align-items: stretch;
        flex-direction: column;
      }

      .participant-panel {
        min-height: 12rem;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CohortGroupMembersManagerComponent {
  readonly group = input.required<CohortGroup>();
  readonly participants = input.required<CohortParticipant[]>();
  readonly search = input('');
  readonly page = input(0);
  readonly totalPages = input(0);
  readonly totalElements = input(0);
  readonly canWrite = input(false);
  readonly busy = input(false);
  readonly availableGroups = input<readonly CohortGroup[]>([]);

  readonly searchChange = output<string>();
  readonly addParticipants = output<readonly string[]>();
  readonly removeParticipants = output<readonly string[]>();
  readonly moveParticipants = output<MoveParticipantsRequest>();
  readonly previousPage = output<void>();
  readonly nextPage = output<void>();

  readonly searchDraft = signal('');
  readonly selectedMemberIds = signal<ReadonlySet<string>>(new Set());
  readonly selectedCandidateIds = signal<ReadonlySet<string>>(new Set());
  readonly selectedMoveGroupId = signal('');

  readonly memberOptions = computed<ParticipantOption[]>(() =>
    this.participants()
      .filter(participant => participantBelongsToGroup(participant, this.group().id))
      .flatMap(participant => this.toOption(participant)),
  );
  readonly candidateOptions = computed<ParticipantOption[]>(() =>
    this.participants()
      .filter(participant => !participantBelongsToGroup(participant, this.group().id))
      .flatMap(participant => this.toOption(participant, participant.status !== 'VALIDATED')),
  );
  readonly movableGroupOptions = computed<GenericSelectOption[]>(() =>
    this.availableGroups()
      .filter(group => group.id !== this.group().id)
      .map(group => ({ value: group.id, label: group.name })),
  );

  constructor() {
    effect(() => this.searchDraft.set(this.search()));
    effect(() => {
      const selectionContext = `${this.group().id}:${this.page()}`;
      if (selectionContext) {
        this.selectedMemberIds.set(new Set());
        this.selectedCandidateIds.set(new Set());
        this.selectedMoveGroupId.set('');
      }
    });
    effect(() => {
      const selectedIds = this.selectedMemberIds();
      if ([...selectedIds].some(id => !this.memberOptions().some(option => option.value === id))) {
        this.selectedMemberIds.set(new Set());
      }
    });
    effect(() => {
      const selectedIds = this.selectedCandidateIds();
      if (
        [...selectedIds].some(id => !this.candidateOptions().some(option => option.value === id))
      ) {
        this.selectedCandidateIds.set(new Set());
      }
    });
    effect(() => {
      const groupId = this.selectedMoveGroupId();
      if (groupId && !this.movableGroupOptions().some(option => option.value === groupId)) {
        this.selectedMoveGroupId.set('');
      }
    });
  }

  applySearch(): void {
    this.searchChange.emit(this.searchDraft().trim());
  }

  clearSearch(): void {
    this.searchDraft.set('');
    this.searchChange.emit('');
  }

  toggleMember(participantId: string, checked: boolean): void {
    this.selectedMemberIds.update(selectedIds =>
      this.toggleSelection(selectedIds, participantId, checked),
    );
  }

  toggleCandidate(participantId: string, checked: boolean): void {
    this.selectedCandidateIds.update(selectedIds =>
      this.toggleSelection(selectedIds, participantId, checked),
    );
  }

  addSelected(): void {
    const participantIds = [...this.selectedCandidateIds()];
    if (participantIds.length > 0 && !this.busy()) this.addParticipants.emit(participantIds);
  }

  removeSelected(): void {
    const participantIds = [...this.selectedMemberIds()];
    if (participantIds.length > 0 && !this.busy()) this.removeParticipants.emit(participantIds);
  }

  moveSelected(): void {
    const participantIds = [...this.selectedMemberIds()];
    const cohortGroupId = this.selectedMoveGroupId();
    if (participantIds.length === 0 || !cohortGroupId || this.busy()) return;
    this.moveParticipants.emit({ participantIds, cohortGroupId });
  }

  private toggleSelection(
    selectedIds: ReadonlySet<string>,
    participantId: string,
    checked: boolean,
  ): ReadonlySet<string> {
    const updatedIds = new Set(selectedIds);
    if (checked) updatedIds.add(participantId);
    else updatedIds.delete(participantId);
    return updatedIds;
  }

  private toOption(participant: CohortParticipant, disabled = false): ParticipantOption[] {
    if (!participant.id) return [];
    return [
      {
        value: participant.id,
        label: cohortParticipantName(participant),
        description: cohortParticipantEmail(participant) ?? 'Sin email',
        disabled,
      },
    ];
  }
}
