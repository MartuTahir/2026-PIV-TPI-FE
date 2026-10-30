import { HttpContext, HttpResourceRequest } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';

import { HttpGenericService, valueOr } from '../../../../core/http';
import { SKIP_ERROR_TOAST } from '../../../../core/interceptors/auth.interceptor';
import { PermissionsService } from '../../../../core/services/permissions.service';
import { CHALLENGE_VARIANTS_ENABLED } from './challenge-variants.flag';
import { PRACTICAL_CHALLENGE_API_PATH } from './practical-challenges.service';

/**
 * One base challenge of a cohort, as `GET /practical-challenge/challenges` lists it. The response
 * interceptor turns the wire keys into camelCase, so the fields are read in camelCase.
 */
export interface PracticalChallengeSummary {
  readonly id: string;
  readonly title: string;
  readonly difficulty: string;
  readonly creationDatetime: string | null;
  readonly testCount: number | null;
  /** Rows of the pool, the base included: 1 for a challenge without variants. */
  readonly variantCount: number;
}

/** Badge of a pool row: its translation key and the number of variants it names. */
export interface PoolBadge {
  readonly key: string;
  readonly count: number;
}

/** Endpoint that lists the base challenges of a cohort with their pool size. */
export const CHALLENGE_SUMMARIES_ENDPOINT = `${PRACTICAL_CHALLENGE_API_PATH}/challenges`;

const NO_ROWS: readonly PracticalChallengeSummary[] = [];

const quietContext = (): HttpContext => new HttpContext().set(SKIP_ERROR_TOAST, true);

/**
 * Badge of a catalog row from its pool size. The backend counts every row of the pool, the base
 * included, so a challenge without variants has 1 and shows no badge. The badge names the variants
 * only: a pool of the base and two variants reads "2 variantes".
 * @param rowCount pool rows of the challenge, or undefined when the list has no row for it
 * @returns the badge, or null when the challenge is not a pool or its size is unknown
 */
export const poolBadgeOf = (rowCount: number | undefined): PoolBadge | null => {
  if (rowCount === undefined || !Number.isInteger(rowCount) || rowCount < 2) return null;
  const variants = rowCount - 1;
  return {
    key: variants === 1 ? 'challengeVariants.poolBadgeOne' : 'challengeVariants.poolBadgeMany',
    count: variants,
  };
};

/**
 * Pool sizes of the base challenges of one cohort, for the teacher catalog badge. Reads only; the
 * variant pool itself is managed by `ChallengeVariantsService`.
 *
 * Nothing is requested while the variants flag is off, the viewer lacks the `readChallengeVariants`
 * capability, or no cohort is selected. A failed read yields an empty map, so a challenge with no
 * row in it shows no badge rather than a count of 0.
 */
@Injectable({ providedIn: 'root' })
export class ChallengePoolCountService {
  private readonly httpService = inject(HttpGenericService);
  private readonly permissions = inject(PermissionsService);
  private readonly variantsEnabled = inject(CHALLENGE_VARIANTS_ENABLED);
  private readonly cohortId = signal<string | undefined>(undefined);

  private readonly summaries = this.httpService.resource<PracticalChallengeSummary[]>(
    (): HttpResourceRequest | undefined => {
      const cohort = this.cohortId();
      if (!cohort || !this.variantsEnabled || !this.permissions.can('readChallengeVariants')) {
        return undefined;
      }
      return {
        url: CHALLENGE_SUMMARIES_ENDPOINT,
        params: { course_cohort_id: cohort },
        context: quietContext(),
      };
    },
  );

  /** Pool rows per base id, the base included. Empty while unread, loading or after a failed read. */
  readonly variantCounts = computed<ReadonlyMap<string, number>>(() => {
    const rows: readonly PracticalChallengeSummary[] = valueOr(this.summaries, NO_ROWS) ?? NO_ROWS;
    return new Map(rows.map((row): [string, number] => [row.id, row.variantCount]));
  });

  /**
   * Selects the cohort whose base challenges are counted, or none to stop reading.
   * @param cohortId id of the cohort, or undefined when the page has none
   */
  select(cohortId: string | undefined): void {
    this.cohortId.set(cohortId);
  }
}
