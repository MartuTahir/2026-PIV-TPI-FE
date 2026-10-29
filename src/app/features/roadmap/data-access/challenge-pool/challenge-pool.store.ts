import type { HttpResourceRef } from '@angular/common/http';
import { computed, inject, Injectable } from '@angular/core';

import { HttpGenericService } from '../../../../core/http/http-generic.service';
import type { ApiResponse } from '../../../../core/models/api-response.model';
import { PermissionsService } from '../../../../core/services/permissions.service';
import { RoadmapStore } from '../roadmap/roadmap.store';
import type { BackendChallengePoolItem } from './backend-challenge-pool.dto';
import { backendChallengePoolToItems } from './challenge-pool-mapper';
import type {
  ChallengePoolCatalog,
  ChallengePoolChoices,
  ChallengePoolItem,
  ChallengePoolType,
} from './challenge-pool.models';

type PoolResource = HttpResourceRef<ChallengePoolItem[] | undefined>;

/**
 * Motor challenge pool (HU-47) of the course whose roadmap is open, read with one `httpResource`
 * per modality: the node type can change inside the dialog, so both are read together. Changing
 * course cancels the request in flight, so a late answer of the previous course never lands.
 *
 * Not `providedIn: 'root'`: it reads `RoadmapStore`, so it lives in the roadmap route injector.
 */
@Injectable()
export class ChallengePoolStore {
  private readonly http = inject(HttpGenericService);
  private readonly roadmapStore = inject(RoadmapStore);
  private readonly permissions = inject(PermissionsService);

  /**
   * Course to read, once its roadmap is open: nothing is fetched for the seed course id. The pool
   * is staff-only (the backend answers a student 403), so a student never asks for it.
   */
  private readonly courseCohortId = computed(() =>
    this.roadmapStore.roadmap() && this.permissions.can('readChallengePool')
      ? this.roadmapStore.courseCohortId()
      : '',
  );

  private readonly practical = this.poolOf('PRACTICAL');
  private readonly theoretical = this.poolOf('THEORETICAL');

  /** Both modalities at once, for the dialog and the wizard. */
  readonly catalog = computed<ChallengePoolCatalog>(() => ({
    PRACTICAL: choicesOf(this.practical),
    THEORETICAL: choicesOf(this.theoretical),
  }));

  /** Reads both modalities again: after a failure, or to pick up challenges created in the Motor. */
  reload(): void {
    this.practical.reload();
    this.theoretical.reload();
  }

  private poolOf(type: ChallengePoolType): PoolResource {
    return this.http.resource<ChallengePoolItem[]>(
      () => {
        const id = this.courseCohortId();
        return id
          ? { url: `/roadmap/courses/${encodeURIComponent(id)}/challenge-pool`, params: { type } }
          : undefined;
      },
      {
        // The selector must never offer a challenge of the other modality, even if the backend
        // ignores the `type` filter.
        parse: raw =>
          backendChallengePoolToItems(raw as ApiResponse<BackendChallengePoolItem[]> | null).filter(
            item => item.type === type,
          ),
      },
    );
  }
}

/** Loading/empty/error/ready state the editor shows for one modality. */
function choicesOf(pool: PoolResource): ChallengePoolChoices {
  if (pool.error()) return { status: 'error', challenges: [] };
  // `idle` is «no request was made» (no course open, or no permission to read the pool). It is not
  // a pending answer: reporting it as loading left the selector spinning for ever.
  if (pool.status() === 'idle') return { status: 'empty', challenges: [] };
  const items = pool.isLoading() ? undefined : pool.value();
  if (!items) return { status: 'loading', challenges: [] };
  return items.length > 0
    ? { status: 'ready', challenges: items }
    : { status: 'empty', challenges: [] };
}
