import { HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, forkJoin, map, of, timeout } from 'rxjs';

import { SKIP_ERROR_TOAST } from '../../../../core/http/http-context-tokens';
import { HttpGenericService } from '../../../../core/http/http-generic.service';
import { AccountingApiService } from '../../../accounting/data-access/accounting-http/accounting-api.service';
import type { BackendInventoryItem } from '../../../accounting/data-access/accounting-http/backend-accounting.dto';
import { type ItemArt, itemArt } from '../../../accounting/data-access/item-art';
import { unitsForChallenge } from '../../../accounting/data-access/item-use';
import type { AttemptStatus } from '../../../challenges/data-access/my-attempts.models';
import type { AttemptNodeType } from './challenge-attempt.models';

/** Longest wait for the inventory before an attempt; past it the attempt opens as before. */
export const ENTRY_ITEMS_TIMEOUT_MS = 3000;

/** Statuses of an attempt the Motor resumes instead of opening a new one. */
const OPEN_STATUSES: readonly AttemptStatus[] = ['STARTED', 'PROVISIONING'];

/**
 * Own attempts read to find an open one; a student has very few open at a time. It is the largest page Motor
 * accepts for the own attempts (`MAX_OWN_ATTEMPTS_PAGE_SIZE`): a larger size answers 400.
 */
const OPEN_ATTEMPTS_PAGE_SIZE = 48;

/** One equipped unit the challenge would reserve, as the entry confirmation names it. */
export interface EntryItem {
  itemInstanceId: string;
  itemName: string;
  itemEffect: string | null;
  /** Sprite of the item, as the inventory draws it. */
  art: ItemArt;
}

/** The fields of `GET /engine-challenge/attempts/me` read to find an open attempt. */
interface OwnAttemptsPage {
  content?: { challengeId: string; courseId: string }[];
}

/**
 * Reads, before an attempt is created, which equipped items the challenge would reserve, so the
 * student confirms entering with them instead of spending them unnoticed. The Motor reserves them
 * when it creates the attempt, with Accounting's own rules (`unitsForChallenge`).
 */
@Injectable({ providedIn: 'root' })
export class ChallengeEntryItemsService {
  private readonly accounting = inject(AccountingApiService);
  private readonly http = inject(HttpGenericService);

  /**
   * Equipped units a challenge of this node type would reserve, or null when the inventory could
   * not be read: an error or a slow answer never holds the attempt back, but the student is not
   * told they enter without items when the Motor may still reserve some.
   * @param courseId course-cohort the attempt belongs to
   * @param nodeType type of the challenge node
   * @param exam whether the node is an exam, where the exercises-only row does not go in
   */
  forChallenge(
    courseId: string,
    nodeType: AttemptNodeType,
    exam = false,
  ): Observable<EntryItem[] | null> {
    const content = nodeType === 'theoretical-challenge' ? 'THEORETICAL' : 'PRACTICAL';
    return this.accounting.getMyItems(courseId).pipe(
      timeout({ first: ENTRY_ITEMS_TIMEOUT_MS }),
      map(inventory => unitsForChallenge(inventory.items ?? [], content, exam).map(toEntryItem)),
      catchError(() => of(null)),
    );
  }

  /**
   * Whether the student already has an open attempt of the challenge, which the Motor resumes
   * with the items it reserved the first time: there is nothing to confirm then. When it cannot
   * be told, the answer is no and the student is asked as usual.
   * @param courseId course-cohort the attempt belongs to
   * @param challengeId challenge of the node
   */
  hasOpenAttempt(courseId: string, challengeId: string): Observable<boolean> {
    const page = (status: AttemptStatus): Observable<boolean> =>
      this.http
        .get<OwnAttemptsPage>(
          `/engine-challenge/attempts/me?page=0&size=${OPEN_ATTEMPTS_PAGE_SIZE}&status=${status}`,
          // A courtesy read: a failure is answered as "no open attempt", without a toast.
          { context: new HttpContext().set(SKIP_ERROR_TOAST, true) },
        )
        .pipe(
          map(
            response =>
              response.content?.some(
                attempt => attempt.challengeId === challengeId && attempt.courseId === courseId,
              ) ?? false,
          ),
          // One status that cannot be read does not hide what the other one says.
          catchError(() => of(false)),
        );
    return forkJoin(OPEN_STATUSES.map(page)).pipe(
      timeout({ first: ENTRY_ITEMS_TIMEOUT_MS }),
      map(found => found.some(Boolean)),
      catchError(() => of(false)),
    );
  }
}

function toEntryItem(item: BackendInventoryItem): EntryItem {
  return {
    itemInstanceId: item.itemInstanceId,
    itemName: item.itemName,
    itemEffect: item.itemEffect ?? null,
    art: itemArt(item.itemType, item.maxCharges, {
      shape: item.iconShape,
      variant: item.iconVariant,
    }),
  };
}
