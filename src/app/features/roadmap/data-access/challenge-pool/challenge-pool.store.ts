import { inject, Injectable, signal } from '@angular/core';

import { ChallengePoolDataPort } from './challenge-pool-data.port';
import type {
  ChallengePoolCatalog,
  ChallengePoolChoices,
  ChallengePoolItem,
  ChallengePoolType,
} from './challenge-pool.models';

interface TypeState {
  status: 'idle' | 'loading' | 'ready' | 'error';
  items: ChallengePoolItem[];
}

const IDLE: TypeState = { status: 'idle', items: [] };

/**
 * Loads the Motor challenge pool (HU-47) once per course and exposes it as the choices the editor
 * needs. Same pattern as the materials read of `RoadmapStore`, but keyed by challenge modality:
 * the node type can change inside the dialog, so both are read together.
 */
@Injectable({ providedIn: 'root' })
export class ChallengePoolStore {
  private readonly port = inject(ChallengePoolDataPort);
  private readonly _courseCohortId = signal('');
  private readonly _byType = signal<Record<ChallengePoolType, TypeState>>({
    PRACTICAL: IDLE,
    THEORETICAL: IDLE,
  });

  /**
   * Reads both modalities for a course. Opening another course resets the cache; for the same
   * course it is a no-op while a read is in flight or already done, and retries after a failure.
   */
  load(courseCohortId: string): void {
    if (!courseCohortId) return;
    if (this._courseCohortId() !== courseCohortId) {
      this._courseCohortId.set(courseCohortId);
      this._byType.set({ PRACTICAL: IDLE, THEORETICAL: IDLE });
    }
    this.loadType('PRACTICAL');
    this.loadType('THEORETICAL');
  }

  private loadType(type: ChallengePoolType): void {
    const courseCohortId = this._courseCohortId();
    const status = this._byType()[type].status;
    if (!courseCohortId || status === 'loading' || status === 'ready') return;
    this.setType(type, { status: 'loading', items: [] });
    this.port.listChallengePool(courseCohortId, type).subscribe({
      next: items => {
        if (this._courseCohortId() !== courseCohortId) return;
        this.setType(type, { status: 'ready', items });
      },
      error: () => {
        if (this._courseCohortId() !== courseCohortId) return;
        this.setType(type, { status: 'error', items: [] });
      },
    });
  }

  private setType(type: ChallengePoolType, state: TypeState): void {
    this._byType.update(current => ({ ...current, [type]: state }));
  }

  /** Challenges the editor can offer for a modality of a course, with its loading/empty/error state. */
  choicesOf(courseCohortId: string, type: ChallengePoolType): ChallengePoolChoices {
    if (this._courseCohortId() !== courseCohortId) return { status: 'loading', challenges: [] };
    const state = this._byType()[type];
    if (state.status === 'ready') {
      return state.items.length > 0
        ? { status: 'ready', challenges: state.items }
        : { status: 'empty', challenges: [] };
    }
    return { status: state.status === 'error' ? 'error' : 'loading', challenges: [] };
  }

  /** Both modalities at once, for the dialog and the wizard. */
  catalog(courseCohortId: string): ChallengePoolCatalog {
    return {
      PRACTICAL: this.choicesOf(courseCohortId, 'PRACTICAL'),
      THEORETICAL: this.choicesOf(courseCohortId, 'THEORETICAL'),
    };
  }
}
