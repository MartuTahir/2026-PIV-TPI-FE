import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericCheckbox,
  GenericEmptyState,
  GenericPagination,
  GenericSearchField,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import {
  CohortGroup,
  CohortParticipant,
  cohortParticipantEmail,
  cohortParticipantName,
  isParticipantActive,
  participantBelongsToGroup,
} from '../../data-access/cohort-groups.models';
import { AnnouncePaginationDirective } from '../../../../core/a11y/pagination-announcer.directive';

interface ParticipantOption {
  value: string;
  label: string;
  description: string;
  disabled?: boolean;
}

/** Transfer-style shuttle editor for the students of one cohort group (Moodle style). */
@Component({
  selector: 'app-cohort-group-members-manager',
  standalone: true,
  imports: [
    AnnouncePaginationDirective,
    GenericBadge,
    GenericButton,
    GenericCheckbox,
    GenericEmptyState,
    GenericPagination,
    GenericSearchField,
    TPipe,
  ],
  template: `
    <section class="manager" [attr.aria-labelledby]="'group-title-' + group().id">
      <header class="manager-header">
        <div>
          <span class="eyebrow">{{ 'courses.groupMembers.eyebrow' | t }}</span>
          <h2 [id]="'group-title-' + group().id">{{ group().name }}</h2>
        </div>
        <generic-badge tone="cyan" appearance="outline" size="sm">
          {{ 'courses.groupMembers.membersOnPage' | t: { count: memberOptions().length } }}
        </generic-badge>
      </header>

      <div class="search-row">
        <generic-search-field
          class="search-field"
          [label]="'courses.groupMembers.search' | t"
          [placeholder]="'courses.groupMembers.searchPlaceholder' | t"
          [clearLabel]="'courses.groupMembers.searchClear' | t"
          [value]="searchDraft()"
          (valueChange)="onSearchInput($event)"
        />
      </div>

      <div class="transfer-grid">
        <section class="participant-panel" aria-labelledby="current-members-title">
          <div class="panel-heading">
            <div class="heading-title-group">
              <h3 id="current-members-title">{{ 'courses.groupMembers.members' | t }}</h3>
              <generic-badge tone="neutral" size="sm">{{ memberOptions().length }}</generic-badge>
            </div>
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
          } @else {
            <generic-empty-state
              [title]="'courses.groupMembers.emptyMembersTitle' | t"
              [description]="'courses.groupMembers.emptyMembersBody' | t"
            />
          }
        </section>

        <div class="transfer-actions" [attr.aria-label]="'courses.groupMembers.actionsAria' | t">
          <generic-button
            variant="primary"
            size="sm"
            [disabled]="!canWrite() || busy() || selectedCandidateIds().size === 0"
            (click)="addSelected()"
          >
            {{ 'courses.groupMembers.add' | t: { count: selectedCandidateIds().size } }}
          </generic-button>
          <generic-button
            variant="secondary"
            size="sm"
            [disabled]="!canWrite() || busy() || selectedMemberIds().size === 0"
            (click)="removeSelected()"
          >
            {{ 'courses.groupMembers.remove' | t: { count: selectedMemberIds().size } }}
          </generic-button>
        </div>

        <section class="participant-panel" aria-labelledby="available-students-title">
          <div class="panel-heading">
            <div class="heading-title-group">
              <h3 id="available-students-title">{{ 'courses.groupMembers.available' | t }}</h3>
              <generic-badge tone="neutral" size="sm">
                {{ candidateOptions().length }}
              </generic-badge>
            </div>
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
              [title]="
                (search().trim().length > 0
                  ? 'common.states.filtered.title'
                  : 'courses.groupMembers.emptyAvailableTitle'
                ) | t
              "
              [description]="
                (search().trim().length > 0
                  ? 'common.states.filtered.description'
                  : 'courses.groupMembers.emptyAvailableBody'
                ) | t
              "
            />
          }
        </section>
      </div>

      @if (totalPages() > 1) {
        <!-- A disabled fieldset disables the pager buttons while a membership change is in flight. -->
        <fieldset class="pagination" [disabled]="busy()">
          <generic-pagination
            appAnnouncePagination
            [page]="page()"
            (pageChange)="pageChange.emit($event)"
            [pageSize]="pageSize()"
            [pageSizeOptions]="[]"
            [total]="totalElements()"
            [noun]="'courses.groupMembers.paginationNoun' | t"
          />
        </fieldset>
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
    .panel-heading {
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

    .search-row {
      display: flex;
      align-items: center;
      gap: 1rem;
      width: 100%;
    }

    .search-field {
      width: 100%;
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

    .heading-title-group {
      display: flex;
      align-items: center;
      gap: 0.5rem;
    }

    .panel-heading {
      margin-bottom: 1rem;
      padding-bottom: 0.75rem;
      border-bottom: 1px solid var(--tpi-border);
    }

    .panel-heading h3 {
      font-size: 0.95rem;
    }

    .panel-heading span {
      color: var(--tpi-text-secondary);
      font-size: 0.8rem;
    }

    .transfer-actions {
      display: flex;
      flex-direction: column;
      justify-content: center;
      gap: 0.5rem;
    }

    .pagination {
      min-width: 0;
      margin: 0;
      padding: 1rem 0 0;
      border: 0;
      border-top: 1px solid var(--tpi-border);
    }

    @media (max-width: 52rem) {
      .manager-header,
      .search-row {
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
  readonly pageSize = input(10);
  readonly totalPages = input(0);
  readonly totalElements = input(0);
  readonly canWrite = input(false);
  readonly busy = input(false);
  readonly availableGroups = input<readonly CohortGroup[]>([]);

  readonly searchChange = output<string>();
  readonly addParticipants = output<readonly string[]>();
  readonly removeParticipants = output<readonly string[]>();
  /** Emits the zero-based index of the page the user picked. */
  readonly pageChange = output<number>();

  private readonly i18n = inject(I18nPort);

  readonly searchDraft = signal('');
  readonly selectedMemberIds = signal<ReadonlySet<string>>(new Set());
  readonly selectedCandidateIds = signal<ReadonlySet<string>>(new Set());

  readonly memberOptions = computed<ParticipantOption[]>(() =>
    this.participants()
      .filter(participant => participantBelongsToGroup(participant, this.group().id))
      .flatMap(participant => this.toOption(participant)),
  );
  readonly candidateOptions = computed<ParticipantOption[]>(() =>
    this.participants()
      .filter(
        participant =>
          !participantBelongsToGroup(participant, this.group().id) &&
          isParticipantActive(participant),
      )
      .flatMap(participant => this.toOption(participant, false)),
  );

  constructor() {
    effect(() => this.searchDraft.set(this.search()));
    effect(() => {
      const selectionContext = `${this.group().id}:${this.page()}`;
      if (selectionContext) {
        this.selectedMemberIds.set(new Set());
        this.selectedCandidateIds.set(new Set());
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
  }

  onSearchInput(value: string): void {
    this.searchDraft.set(value);
    this.searchChange.emit(value.trim());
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
    const email =
      cohortParticipantEmail(participant) ?? this.i18n.t('courses.groupMembers.noEmail');
    const groupNames = (participant.groups ?? []).map(g => g.name).filter(Boolean);
    const groupInfo =
      groupNames.length > 0 ? groupNames.join(', ') : this.i18n.t('courses.groupMembers.noGroup');

    return [
      {
        value: participant.id,
        label: cohortParticipantName(participant),
        description: `${email} • ${groupInfo}`,
        disabled,
      },
    ];
  }
}
