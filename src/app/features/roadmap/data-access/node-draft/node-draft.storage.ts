import { Injectable } from '@angular/core';

import {
  DIFFICULTIES,
  ICON_KEYS,
  LIVES_POLICIES,
  NODE_TYPES,
  type Difficulty,
  type IconKey,
  type LivesPolicy,
  type NodeType,
} from '../roadmap/roadmap.models';

/** Why the node dialog was left: uploading a resource, or authoring the selected challenge. */
export type NodeDraftIntent = 'resource' | 'challenge';

/** Fields of a new node the dialog had when the teacher left it. */
export interface NodeDraftForm {
  readonly title: string;
  readonly description: string;
  readonly url: string;
  readonly isMandatory: boolean;
  readonly heading: string;
  readonly nodeType: NodeType;
  readonly challengeId?: string;
  readonly difficulty?: Difficulty;
  readonly livesPolicy?: LivesPolicy;
  readonly available?: boolean;
  readonly iconKey?: IconKey;
  /** Whether the node uses the platform AI; absent means off (a draft saved before this field). */
  readonly usesAi?: boolean;
}

/**
 * A new node waiting while the teacher uploads its resource or authors its challenge. `knownIds`
 * are the files of the unit when the teacher left, so the one uploaded meanwhile can be told apart
 * and linked on the way back.
 */
export interface NodeDraft {
  /** Roadmap unit the node belongs to. */
  readonly unitId: string;
  /** Courses section of that unit: its card opens on the way back so the dialog can show. */
  readonly courseSectionId: string;
  /** What the dialog was doing when the teacher left it. */
  readonly intent: NodeDraftIntent;
  /** Saved node the dialog was editing; absent for a node that does not exist yet. */
  readonly nodeId?: string;
  readonly form: NodeDraftForm;
  readonly knownIds: readonly string[];
  /** Epoch millis of the moment the teacher left, to drop drafts nobody came back to. */
  readonly savedAt: number;
}

/** Session key of the waiting draft: one at a time, the teacher edits one node at a time. */
export const NODE_DRAFT_KEY = 'roadmap.node-draft';

/** A draft older than this is dropped: the teacher did not come back to that node. */
export const NODE_DRAFT_TTL_MS = 2 * 60 * 60 * 1000;

/**
 * Keeps the new node the teacher was creating while they upload its resource or author its
 * challenge on another screen, so the dialog opens again with what was typed. It lives in the
 * session storage of the tab: nothing sensitive, and it ends with the tab. Without storage
 * (private window, blocked site data) the draft is simply not kept.
 */
@Injectable({ providedIn: 'root' })
export class NodeDraftStorage {
  /** Keeps the draft, replacing any previous one. */
  save(draft: NodeDraft): void {
    try {
      sessionStorage.setItem(NODE_DRAFT_KEY, JSON.stringify(draft));
    } catch {
      // Without storage the draft only lasts while the dialog is open.
    }
  }

  /**
   * Hands over the draft of a unit and forgets it, so the dialog opens again only once. A draft
   * of another unit stays for that unit; an expired or unreadable one is dropped.
   * @param unitId the roadmap unit being shown
   * @param now    epoch millis, for the expiry
   * @returns the draft of that unit, or null
   */
  take(unitId: string, now = Date.now()): NodeDraft | null {
    const draft = this.read();
    if (!draft) return null;
    if (now - draft.savedAt > NODE_DRAFT_TTL_MS) {
      this.clear();
      return null;
    }
    if (draft.unitId !== unitId) return null;
    this.clear();
    return draft;
  }

  /**
   * Courses section a still valid draft waits in, without taking it: the course page opens that
   * section so its node editor mounts and takes the draft.
   * @param now epoch millis, for the expiry
   */
  waitingCourseSectionId(now = Date.now()): string | null {
    const draft = this.read();
    return draft && now - draft.savedAt <= NODE_DRAFT_TTL_MS ? draft.courseSectionId : null;
  }

  /** Forgets the waiting draft. */
  clear(): void {
    try {
      sessionStorage.removeItem(NODE_DRAFT_KEY);
    } catch {
      // Nothing was kept.
    }
  }

  private read(): NodeDraft | null {
    try {
      const raw = sessionStorage.getItem(NODE_DRAFT_KEY);
      if (!raw) return null;
      const parsed: unknown = JSON.parse(raw);
      return isNodeDraft(parsed) ? parsed : null;
    } catch {
      return null;
    }
  }
}

function isNodeDraft(value: unknown): value is NodeDraft {
  if (typeof value !== 'object' || value === null) return false;
  const draft = value as Record<string, unknown>;
  const form = draft['form'] as Record<string, unknown> | null | undefined;
  return (
    typeof draft['unitId'] === 'string' &&
    typeof draft['courseSectionId'] === 'string' &&
    (draft['intent'] === 'resource' || draft['intent'] === 'challenge') &&
    optionalString(draft['nodeId']) &&
    typeof draft['savedAt'] === 'number' &&
    Array.isArray(draft['knownIds']) &&
    (draft['knownIds'] as unknown[]).every(id => typeof id === 'string') &&
    typeof form === 'object' &&
    form !== null &&
    typeof form['title'] === 'string' &&
    typeof form['description'] === 'string' &&
    typeof form['url'] === 'string' &&
    typeof form['isMandatory'] === 'boolean' &&
    typeof form['heading'] === 'string' &&
    isNodeType(form['nodeType']) &&
    optionalString(form['challengeId']) &&
    (form['difficulty'] === undefined || isDifficulty(form['difficulty'])) &&
    (form['livesPolicy'] === undefined || isLivesPolicy(form['livesPolicy'])) &&
    (form['iconKey'] === undefined || isIconKey(form['iconKey'])) &&
    (form['available'] === undefined || typeof form['available'] === 'boolean') &&
    (form['usesAi'] === undefined || typeof form['usesAi'] === 'boolean')
  );
}

function optionalString(value: unknown): boolean {
  return value === undefined || typeof value === 'string';
}

function isNodeType(value: unknown): value is NodeType {
  return isOneOf(NODE_TYPES, value);
}

function isDifficulty(value: unknown): value is Difficulty {
  return isOneOf(DIFFICULTIES, value);
}

function isLivesPolicy(value: unknown): value is LivesPolicy {
  return isOneOf(LIVES_POLICIES, value);
}

function isIconKey(value: unknown): value is IconKey {
  return isOneOf(ICON_KEYS, value);
}

function isOneOf<T extends string>(values: readonly T[], value: unknown): value is T {
  return typeof value === 'string' && (values as readonly string[]).includes(value);
}
