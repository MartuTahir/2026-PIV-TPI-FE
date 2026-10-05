import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  input,
  output,
  signal,
} from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericCard,
  GenericEmptyState,
  GenericSpinner,
} from '@2026-p4-fe/ui';

import { ChallengeVersion } from '../../types/challenge-response';

const FIELD_LABELS: Record<string, string> = {
  title: 'Título',
  description: 'Descripción',
  difficulty: 'Dificultad',
  mandatory: 'Obligatoriedad',
  retries: 'Reintentos',
  approvalThreshold: 'Umbral',
  approval_threshold: 'Umbral',
  contentReference: 'Contenido',
  content_reference: 'Contenido',
  baseVersion: 'Versión base',
  base_version: 'Versión base',
};

/**
 * Read-only version history rendered as a compact expandable list.
 * Each row always shows version, author, date, changed fields and threshold.
 */
@Component({
  selector: 'app-challenge-version-history',
  standalone: true,
  imports: [
    DatePipe,
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericCard,
    GenericEmptyState,
    GenericSpinner,
  ],
  templateUrl: './challenge-version-history.component.html',
  styleUrls: ['./challenge-version-history.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChallengeVersionHistoryComponent {
  /** Versions already sorted desc by the container; re-sorted defensively. */
  readonly versions = input.required<ChallengeVersion[]>();

  /** Loading flag mirrored from the versions httpResource. */
  readonly isLoading = input<boolean>(false);

  /** Error flag mirrored from the versions httpResource. */
  readonly hasError = input<boolean>(false);

  /** Emitted when the user requests a retry after an error. */
  readonly retry = output<void>();

  /** Ids of expanded rows. The current version starts expanded. */
  readonly expandedIds = signal<Set<string>>(new Set());

  /** Versions sorted desc by versionNumber. */
  readonly sortedVersions = computed<ChallengeVersion[]>(() =>
    [...this.versions()].sort((a, b) => b.versionNumber - a.versionNumber),
  );

  constructor() {
    effect(() => {
      const first = this.sortedVersions()[0];
      if (first && this.expandedIds().size === 0) {
        this.expandedIds.set(new Set([first.id]));
      }
    });
  }

  /**
   * Toggles the expanded state of a version row.
   */
  toggle(versionId: string): void {
    this.expandedIds.update(prev => {
      const next = new Set(prev);
      if (next.has(versionId)) {
        next.delete(versionId);
      } else {
        next.add(versionId);
      }
      return next;
    });
  }

  /**
   * Checks whether a version row is expanded.
   */
  isExpanded(versionId: string): boolean {
    return this.expandedIds().has(versionId);
  }

  /**
   * Maps technical field keys to Spanish labels for changedFields chips.
   */
  fieldLabel(field: string): string {
    return FIELD_LABELS[field] ?? field;
  }

  /**
   * Shortens UUIDs for list reading while keeping the full value in title attr.
   */
  shortAuthor(authorId: string): string {
    return authorId.length > 12 ? `${authorId.slice(0, 8)}…` : authorId;
  }

  /**
   * Forwards the retry request to the container.
   */
  onRetry(): void {
    this.retry.emit();
  }
}
