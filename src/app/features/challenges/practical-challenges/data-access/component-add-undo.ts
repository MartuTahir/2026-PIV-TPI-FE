import { signal } from '@angular/core';

import { draftFilesSignature } from './authoring-draft.store';
import { ExistingComponentRef } from './component-add.models';
import { WorkspaceFileDto } from './practical-challenges.models';

/** Most additions that can be undone one after another; older ones are forgotten. */
const MAX_UNDO_DEPTH = 20;

/**
 * What the screen held right before a component was added to the draft, plus the signature of the
 * draft right after the merge so a later edit can be told apart from the addition itself.
 */
export interface ComponentAddUndoSnapshot {
  readonly files: readonly WorkspaceFileDto[];
  readonly openPaths: readonly string[];
  readonly selectedPath: string | null;
  /** Components added to the draft and not saved yet, before this addition. */
  readonly pending: readonly ExistingComponentRef[];
  readonly componentName: string;
  /** {@link draftFilesSignature} of the draft right after the addition was merged. */
  readonly afterSignature: string;
}

/**
 * Whether the draft differs from the one the addition produced, so undoing would also discard
 * edits made afterwards.
 * @param snapshot the addition to undo
 * @param files the current draft
 * @returns true when the draft is not the merged one any more
 */
export const changedSince = (
  snapshot: ComponentAddUndoSnapshot,
  files: readonly WorkspaceFileDto[],
): boolean => draftFilesSignature(files) !== snapshot.afterSignature;

/** Additions of components to the draft that were not saved yet, newest last. In memory only. */
export class ComponentAddUndoStack {
  private readonly items = signal<readonly ComponentAddUndoSnapshot[]>([]);

  /** Number of additions that can be undone. */
  readonly size = (): number => this.items().length;

  /** The addition the next undo reverts, or null when there is none. */
  readonly latest = (): ComponentAddUndoSnapshot | null => this.items().at(-1) ?? null;

  /** Remembers an addition that was just merged. */
  push(snapshot: ComponentAddUndoSnapshot): void {
    this.items.update(list => [...list, snapshot].slice(-MAX_UNDO_DEPTH));
  }

  /** Removes and returns the latest addition, or null when there is none. */
  pop(): ComponentAddUndoSnapshot | null {
    const last = this.latest();
    if (last) this.items.update(list => list.slice(0, -1));
    return last;
  }

  /** Forgets every addition: the draft was saved, discarded or replaced. */
  clear(): void {
    this.items.set([]);
  }
}
