import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  input,
  model,
  output,
  signal,
  untracked,
} from '@angular/core';

import {
  GenericButton,
  GenericCallout,
  GenericEmptyState,
  GenericInput,
  GenericModal,
} from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../../core/a11y/overlay-focus.directive';
import { TPipe } from '../../../../../core/i18n';
import { NotebookLabel, NotebookSource } from '../../../data-access/notebook.models';

/** Longest label name the backend takes. */
export const NOTEBOOK_LABEL_NAME_MAX = 60;

/** Why a label name cannot be saved, before anything is sent. */
export type NotebookLabelNameProblem = 'empty' | 'tooLong' | 'duplicate';

/**
 * Checks a label name: not empty, not too long and not the name of another label (case and
 * spaces aside), as the backend would answer with the existing label instead of a new one.
 * @param name the name typed
 * @param labels the labels the student already has
 * @param exceptId the label being renamed, which may keep its own name
 * @returns the problem, or null
 */
export function labelNameProblem(
  name: string,
  labels: readonly NotebookLabel[],
  exceptId: string | null = null,
): NotebookLabelNameProblem | null {
  const clean = name.trim();
  if (!clean) return 'empty';
  if (clean.length > NOTEBOOK_LABEL_NAME_MAX) return 'tooLong';
  const taken = labels.some(
    label => label.id !== exceptId && label.name.trim().toLowerCase() === clean.toLowerCase(),
  );
  return taken ? 'duplicate' : null;
}

/** A rename the student confirmed. */
export interface NotebookLabelRename {
  readonly id: string;
  readonly name: string;
}

/**
 * "Etiquetas": the student's labels, to create, rename and delete them. Presentational: the page
 * calls the backend and reads the labels again; a deleted label leaves its sources without it.
 */
@Component({
  selector: 'app-notebook-labels-modal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    GenericButton,
    GenericCallout,
    GenericEmptyState,
    GenericInput,
    GenericModal,
    OverlayFocusDirective,
    TPipe,
  ],
  templateUrl: './notebook-labels-modal.component.html',
  styleUrl: './notebook-labels-modal.component.css',
})
export class NotebookLabelsModalComponent {
  readonly open = model(false);
  readonly labels = input<readonly NotebookLabel[]>([]);
  /** Own sources, to say how many use each label. */
  readonly sources = input<readonly NotebookSource[]>([]);
  readonly busy = input(false);
  /** The last change failed on the backend; the page clears it on the next one. */
  readonly failed = input(false);

  readonly created = output<string>();
  readonly renamed = output<NotebookLabelRename>();
  readonly removed = output<NotebookLabel>();

  protected readonly maxLength = NOTEBOOK_LABEL_NAME_MAX;
  protected readonly newName = signal('');
  /** The label being renamed, and the name typed for it. */
  protected readonly editingId = signal<string | null>(null);
  protected readonly editName = signal('');
  /** The label waiting for the student to confirm its deletion. */
  protected readonly confirmingId = signal<string | null>(null);

  protected readonly newProblem = computed(() =>
    this.newName().trim() === '' ? null : labelNameProblem(this.newName(), this.labels()),
  );
  protected readonly editProblem = computed(() =>
    labelNameProblem(this.editName(), this.labels(), this.editingId()),
  );

  /** How many own sources carry each label, by name (sources keep label names). */
  protected readonly usage = computed(() => {
    const counts = new Map<string, number>();
    for (const source of this.sources()) {
      for (const name of source.labels) counts.set(name, (counts.get(name) ?? 0) + 1);
    }
    return counts;
  });

  constructor() {
    // Each opening starts clean: nothing half typed or half confirmed carries over.
    effect(() => {
      if (!this.open()) return;
      untracked(() => {
        this.newName.set('');
        this.editingId.set(null);
        this.confirmingId.set(null);
      });
    });
  }

  protected create(): void {
    if (this.busy() || labelNameProblem(this.newName(), this.labels())) return;
    this.created.emit(this.newName().trim());
    this.newName.set('');
  }

  protected startRename(label: NotebookLabel): void {
    this.confirmingId.set(null);
    this.editingId.set(label.id);
    this.editName.set(label.name);
  }

  protected saveRename(): void {
    const id = this.editingId();
    if (!id || this.busy() || this.editProblem()) return;
    const label = this.labels().find(item => item.id === id);
    const name = this.editName().trim();
    this.editingId.set(null);
    if (label && label.name !== name) this.renamed.emit({ id, name });
  }

  protected askRemove(label: NotebookLabel): void {
    this.editingId.set(null);
    this.confirmingId.set(label.id);
  }

  protected confirmRemove(label: NotebookLabel): void {
    if (this.busy()) return;
    this.confirmingId.set(null);
    this.removed.emit(label);
  }
}
