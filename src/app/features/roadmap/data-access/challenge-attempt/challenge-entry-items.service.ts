import { HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, forkJoin, map, of, switchMap, timeout } from 'rxjs';

import { SKIP_ERROR_TOAST } from '../../../../core/http/http-context-tokens';
import { HttpGenericService } from '../../../../core/http/http-generic.service';
import type { ApiResponse } from '../../../../core/models/api-response.model';
import { AccountingApiService } from '../../../accounting/data-access/accounting-http/accounting-api.service';
import type { BackendInventoryItem } from '../../../accounting/data-access/accounting-http/backend-accounting.dto';
import { type ItemArt, itemArt } from '../../../accounting/data-access/item-art';
import {
  type ChallengeItemRules,
  unitsBlockedByChallenge,
  unitsForChallenge,
} from '../../../accounting/data-access/item-use';
import type { AttemptStatus } from '../../../challenges/data-access/my-attempts.models';
import type { BackendSectionResponse } from '../roadmap-http/backend-roadmap.dto';
import { ChallengeIntroService } from '../../../courses/data-access/challenge-intro.service';
import type { AttemptNodeType } from './challenge-attempt.models';

/** Longest wait for the inventory before an attempt; past it the attempt opens as before. */
export const ENTRY_ITEMS_TIMEOUT_MS = 3000;

/**
 * Longest wait for each rule read (the intro, the node): shorter, so a slow one never drops the
 * inventory.
 */
const RULE_TIMEOUT_MS = 2000;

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

/**
 * What the entry question names: the units the challenge would reserve, and the equipped ones its
 * rules leave out, which stay equipped and are not spent.
 */
export interface EntryItems {
  items: EntryItem[];
  blocked: EntryItem[];
  /**
   * Whether the challenge takes some item at all, as far as the front can tell: false when it
   * takes none (its intro) or its node allows no effect, so equipping is not the way in.
   */
  acceptsItems: boolean;
}

/** What the caller already knows about the challenge's item rules. */
export interface EntryItemsOptions {
  /** Whether the node is an exam, where the exercises-only row does not go in. */
  exam?: boolean;
  /** Effects the node allows; absent when it does not restrict them. */
  nodeEffects?: readonly string[];
  /** Whether the challenge takes items, when the caller already read its intro. */
  itemsAllowed?: boolean;
  /**
   * Node whose allowed effects are read from the course roadmap, for a caller that does not know
   * them (an intro opened from a link without them). Ignored when `nodeEffects` is given.
   */
  lookupNodeId?: string;
}

/** The fields of a roadmap unit read to find a node's allowed effects. */
type SectionNodes = Pick<BackendSectionResponse, 'nodes' | 'subsections'>;

/** The fields of `GET /roadmap/courses/{courseId}` read to find a node's allowed effects. */
interface RoadmapSections {
  sections?: SectionNodes[];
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
  private readonly intro = inject(ChallengeIntroService);

  /**
   * Equipped units a challenge of this node would reserve, and the ones its rules leave out; null
   * when the inventory could not be read: an error or a slow answer never holds the attempt back,
   * but the student is not told they enter without items when the Motor may still reserve some.
   * The rules come from the node (its allowed effects) and from the challenge intro (whether it
   * takes items at all); an intro that cannot be read only leaves its part unknown.
   * @param courseId course-cohort the attempt belongs to
   * @param challengeId challenge of the node
   * @param nodeType type of the challenge node
   * @param options what the caller already knows: exam, the node's effects, the intro's answer
   */
  forChallenge(
    courseId: string,
    challengeId: string,
    nodeType: AttemptNodeType,
    options: EntryItemsOptions = {},
  ): Observable<EntryItems | null> {
    const content = nodeType === 'theoretical-challenge' ? 'THEORETICAL' : 'PRACTICAL';
    const exam = options.exam === true;
    return this.accounting.getMyItems(courseId).pipe(
      switchMap(inventory => {
        const units = inventory.items ?? [];
        // The rules only matter when some equipped unit would go in by its row; what the caller
        // already knows is passed in, so nothing is read twice.
        const applies = unitsForChallenge(units, content, exam).length > 0;
        const itemsAllowed$ =
          options.itemsAllowed !== undefined
            ? of(options.itemsAllowed)
            : applies
              ? this.itemsAllowed(courseId, challengeId)
              : of(null);
        const nodeEffects$ =
          options.nodeEffects !== undefined
            ? of(options.nodeEffects)
            : applies && options.lookupNodeId
              ? this.nodeEffects(courseId, options.lookupNodeId)
              : of(null);
        return forkJoin({ itemsAllowed: itemsAllowed$, nodeEffects: nodeEffects$ }).pipe(
          map(({ itemsAllowed, nodeEffects }) => ({ units, itemsAllowed, nodeEffects })),
        );
      }),
      timeout({ first: ENTRY_ITEMS_TIMEOUT_MS }),
      map(({ units, itemsAllowed, nodeEffects }) => {
        const rules: ChallengeItemRules = { itemsAllowed, allowedEffects: nodeEffects };
        return {
          items: unitsForChallenge(units, content, exam, rules).map(toEntryItem),
          blocked: unitsBlockedByChallenge(units, content, exam, rules).map(toEntryItem),
          acceptsItems: itemsAllowed !== false && rules.allowedEffects?.length !== 0,
        };
      }),
      catchError(() => of(null)),
    );
  }

  /**
   * Whether the challenge takes items at all, from its intro; null when it cannot be told, so a
   * failed read never blocks an item the challenge may take.
   */
  private itemsAllowed(courseId: string, challengeId: string): Observable<boolean | null> {
    // A courtesy read: a failure leaves the rule unknown (the intro read raises no toast).
    return this.intro.read(courseId, challengeId).pipe(
      timeout({ first: RULE_TIMEOUT_MS }),
      map(intro => (typeof intro?.itemsAllowed === 'boolean' ? intro.itemsAllowed : null)),
      catchError(() => of(null)),
    );
  }

  /**
   * Effects a node allows, read from the course roadmap; null when it does not restrict them or
   * they cannot be read, so a failed read never blocks an item the node may take.
   * @param courseId course-cohort whose roadmap holds the node
   * @param nodeId node of the challenge
   */
  private nodeEffects(courseId: string, nodeId: string): Observable<readonly string[] | null> {
    // A courtesy read, like the intro's: a failure leaves the rule unknown, without a toast.
    return this.http
      .get<ApiResponse<RoadmapSections>>(`/roadmap/courses/${encodeURIComponent(courseId)}`, {
        context: new HttpContext().set(SKIP_ERROR_TOAST, true),
      })
      .pipe(
        timeout({ first: RULE_TIMEOUT_MS }),
        map(response => {
          const effects = findNode(response.data?.sections ?? [], nodeId)?.allowedItemEffects;
          return Array.isArray(effects) ? effects : null;
        }),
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

/** A node of the roadmap by id, searched through the units and their subsections. */
function findNode(
  sections: readonly SectionNodes[],
  nodeId: string,
): { allowedItemEffects?: string[] | null } | undefined {
  for (const section of sections) {
    const node =
      section.nodes?.find(candidate => candidate.id === nodeId) ??
      findNode(section.subsections ?? [], nodeId);
    if (node) return node;
  }
  return undefined;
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
