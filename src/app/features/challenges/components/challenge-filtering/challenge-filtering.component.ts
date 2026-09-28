import { ChangeDetectionStrategy, Component, computed, output, signal } from '@angular/core';
import {
  GenericButton,
  GenericCard,
  GenericInput,
  GenericSelect,
  GenericSelectOption,
  GenericSwitch,
} from '@2026-p4-fe/ui';

import { ChallengeFilters, DEFAULT_CHALLENGE_FILTERS } from '../../types/challenge-filters';
import {
  ChallengeDifficulty,
  ChallengeStatus,
  ChallengeType,
} from '../../types/challenge-response';

/**
 * Presentational component for filtering and searching challenges in the catalog.
 * Uses official components from @2026-p4-fe/ui.
 */
@Component({
  selector: 'app-challenge-filtering',
  standalone: true,
  imports: [GenericInput, GenericSelect, GenericSwitch, GenericButton, GenericCard],
  templateUrl: './challenge-filtering.component.html',
  styleUrls: ['./challenge-filtering.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChallengeFilteringComponent {
  /** Emits whenever any filter value changes */
  readonly filtersChange = output<ChallengeFilters>();

  /** Current search query */
  readonly search = signal(DEFAULT_CHALLENGE_FILTERS.search);
  /** Selected challenge type */
  readonly type = signal<string>(DEFAULT_CHALLENGE_FILTERS.type);
  /** Selected difficulty level */
  readonly difficulty = signal<string>(DEFAULT_CHALLENGE_FILTERS.difficulty);
  /** Selected publication status */
  readonly status = signal<string>(DEFAULT_CHALLENGE_FILTERS.status);
  /** Toggle for mandatory challenges only */
  readonly mandatoryOnly = signal(DEFAULT_CHALLENGE_FILTERS.mandatoryOnly);

  /** Options for challenge type select */
  readonly typeOptions: GenericSelectOption[] = [
    { value: 'ALL', label: 'Todos los tipos' },
    { value: 'PRACTICAL', label: 'Práctico' },
    { value: 'THEORETICAL', label: 'Teórico' },
  ];

  /** Options for difficulty select */
  readonly difficultyOptions: GenericSelectOption[] = [
    { value: 'ALL', label: 'Todas las dificultades' },
    { value: 'BASIC', label: 'Básico' },
    { value: 'MEDIUM', label: 'Intermedio' },
    { value: 'ADVANCED', label: 'Avanzado' },
  ];

  /** Options for status select */
  readonly statusOptions: GenericSelectOption[] = [
    { value: 'ALL', label: 'Todos los estados' },
    { value: 'PUBLISHED', label: 'Publicado' },
    { value: 'DRAFT', label: 'Borrador' },
    { value: 'ARCHIVED', label: 'Archivado' },
  ];

  /** Indicates whether any filter is currently active (deviating from defaults) */
  readonly hasActiveFilters = computed(() => {
    return (
      this.search().trim().length > 0 ||
      this.type() !== DEFAULT_CHALLENGE_FILTERS.type ||
      this.difficulty() !== DEFAULT_CHALLENGE_FILTERS.difficulty ||
      this.status() !== DEFAULT_CHALLENGE_FILTERS.status ||
      this.mandatoryOnly() !== DEFAULT_CHALLENGE_FILTERS.mandatoryOnly
    );
  });

  onSearchChange(val: string): void {
    this.search.set(val);
    this.emitFilters();
  }

  onTypeChange(val: string): void {
    this.type.set(val);
    this.emitFilters();
  }

  onDifficultyChange(val: string): void {
    this.difficulty.set(val);
    this.emitFilters();
  }

  onStatusChange(val: string): void {
    this.status.set(val);
    this.emitFilters();
  }

  onMandatoryChange(val: boolean): void {
    this.mandatoryOnly.set(val);
    this.emitFilters();
  }

  /**
   * Resets all filter values back to defaults and emits the updated state.
   */
  resetFilters(): void {
    this.search.set(DEFAULT_CHALLENGE_FILTERS.search);
    this.type.set(DEFAULT_CHALLENGE_FILTERS.type);
    this.difficulty.set(DEFAULT_CHALLENGE_FILTERS.difficulty);
    this.status.set(DEFAULT_CHALLENGE_FILTERS.status);
    this.mandatoryOnly.set(DEFAULT_CHALLENGE_FILTERS.mandatoryOnly);
    this.emitFilters();
  }

  private emitFilters(): void {
    this.filtersChange.emit({
      search: this.search(),
      type: this.type() as ChallengeType | 'ALL',
      difficulty: this.difficulty() as ChallengeDifficulty | 'ALL',
      status: this.status() as ChallengeStatus | 'ALL',
      mandatoryOnly: this.mandatoryOnly(),
      page: 0,
      size: 5,
    });
  }
}
