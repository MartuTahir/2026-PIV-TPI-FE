import { Injectable, inject } from '@angular/core';
import { Observable, catchError, map, of, timeout } from 'rxjs';

import { AccountingApiService } from '../../../accounting/data-access/accounting-http/accounting-api.service';
import type { BackendInventoryItem } from '../../../accounting/data-access/accounting-http/backend-accounting.dto';
import { type ItemArt, itemArt } from '../../../accounting/data-access/item-art';
import { unitsForChallenge } from '../../../accounting/data-access/item-use';
import type { AttemptNodeType } from './challenge-attempt.models';

/** Longest wait for the inventory before an attempt; past it the attempt opens as before. */
export const ENTRY_ITEMS_TIMEOUT_MS = 3000;

/** One equipped unit the challenge would reserve, as the entry confirmation names it. */
export interface EntryItem {
  itemInstanceId: string;
  itemName: string;
  itemEffect: string | null;
  /** Sprite of the item, as the inventory draws it. */
  art: ItemArt;
}

/**
 * Reads, before an attempt is created, which equipped items the challenge would reserve, so the
 * student confirms entering with them instead of spending them unnoticed. The Motor reserves them
 * when it creates the attempt, with Accounting's own rules (`unitsForChallenge`).
 */
@Injectable({ providedIn: 'root' })
export class ChallengeEntryItemsService {
  private readonly accounting = inject(AccountingApiService);

  /**
   * Equipped units a challenge of this node type would reserve. A failure or a slow answer
   * yields none: the inventory is a courtesy here and never holds the attempt back, and the
   * attempt screen still shows what was reserved.
   * @param courseId course-cohort the attempt belongs to
   * @param nodeType type of the challenge node
   */
  forChallenge(courseId: string, nodeType: AttemptNodeType): Observable<EntryItem[]> {
    const content = nodeType === 'theoretical-challenge' ? 'THEORETICAL' : 'PRACTICAL';
    return this.accounting.getMyItems(courseId).pipe(
      timeout({ first: ENTRY_ITEMS_TIMEOUT_MS }),
      map(inventory => unitsForChallenge(inventory.items ?? [], content).map(toEntryItem)),
      catchError(() => of([])),
    );
  }
}

function toEntryItem(item: BackendInventoryItem): EntryItem {
  return {
    itemInstanceId: item.itemInstanceId,
    itemName: item.itemName,
    itemEffect: item.itemEffect ?? null,
    art: itemArt(item.itemType, item.maxCharges),
  };
}
