import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import {
  GenericButton,
  GenericConfirmModal,
  GenericIcon,
  GenericInput,
  GenericTextarea,
} from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import type {
  Activity,
  BoundaryText,
  NodeBoundary,
} from '../../data-access/roadmap/roadmap.models';

/** Limits of the backend for a node's name and text (`GraphValidation`). */
export const BOUNDARY_NAME_MIN = 2;
export const BOUNDARY_NAME_MAX = 80;
export const BOUNDARY_TEXT_MAX = 2000;

/**
 * The start or the end node of a section (HU-64), as the teacher sees it in the section's node
 * list: its name and its text and, for whoever may edit the roadmap, a form to change both and a ✕
 * to delete it (the list offers to restore it). While the text is empty it shows a guide on how to
 * add nodes to the section. Unlike the other nodes it is never dragged or moved.
 */
@Component({
  selector: 'app-boundary-node-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [GenericButton, GenericConfirmModal, GenericIcon, GenericInput, GenericTextarea, TPipe],
  templateUrl: './boundary-node-card.component.html',
  styleUrl: './boundary-node-card.component.css',
})
export class BoundaryNodeCardComponent {
  readonly boundary = input.required<NodeBoundary>();
  readonly node = input.required<Activity>();
  /** The viewer may edit the roadmap. */
  readonly canWrite = input(false);
  /** A save of this card is in flight. */
  readonly saving = input(false);
  /** Why the last save failed, shown next to the form; empty when it did not fail. */
  readonly error = input('');

  /** A delete of this card is in flight. */
  readonly removing = input(false);

  readonly save = output<BoundaryText>();
  /** The teacher confirmed deleting the node. */
  readonly remove = output<void>();

  protected readonly confirmingRemoval = signal(false);

  protected readonly editing = signal(false);
  protected readonly name = signal('');
  protected readonly text = signal('');
  protected readonly touched = signal(false);

  protected readonly nameMax = BOUNDARY_NAME_MAX;
  protected readonly textMax = BOUNDARY_TEXT_MAX;

  /** The teacher's own text, if any; otherwise the card shows the guide. */
  protected readonly ownText = computed(() => this.node().description?.trim() ?? '');

  protected readonly nameError = computed(() => {
    const length = this.name().trim().length;
    return length < BOUNDARY_NAME_MIN || length > BOUNDARY_NAME_MAX;
  });

  protected startEditing(): void {
    this.name.set(this.node().name);
    this.text.set(this.node().description ?? '');
    this.touched.set(false);
    this.editing.set(true);
  }

  protected cancel(): void {
    this.editing.set(false);
  }

  protected submit(): void {
    this.touched.set(true);
    if (this.nameError() || this.saving()) return;
    this.save.emit({ name: this.name().trim(), description: this.text().trim() });
  }

  protected confirmRemoval(): void {
    this.confirmingRemoval.set(false);
    this.remove.emit();
  }

  /** The parent closes the form once its save succeeded. */
  close(): void {
    this.editing.set(false);
  }
}
