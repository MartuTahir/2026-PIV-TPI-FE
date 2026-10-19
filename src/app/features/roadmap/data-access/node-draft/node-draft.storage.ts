import { Injectable } from '@angular/core';

/** Fields of a new reading the dialog had when the teacher left it. */
export interface NodeDraftForm {
  readonly title: string;
  readonly description: string;
  readonly url: string;
  readonly isMandatory: boolean;
}

/**
 * A new reading waiting while the teacher uploads its resource. `knownIds` are the files of the
 * unit when the teacher left, so the one uploaded meanwhile can be told apart and linked on the
 * way back.
 */
export interface NodeDraft {
  /** Roadmap unit the node belongs to. */
  readonly unitId: string;
  /** Courses section of that unit: its card opens on the way back so the dialog can show. */
  readonly courseSectionId: string;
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
 * Keeps the new reading the teacher was creating while they upload its resource on another
 * screen, so the dialog opens again with what was typed. It lives in the session storage of the
 * tab: nothing sensitive, and it ends with the tab. Without storage (private window, blocked site
 * data) the draft is simply not kept.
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
    typeof draft['savedAt'] === 'number' &&
    Array.isArray(draft['knownIds']) &&
    (draft['knownIds'] as unknown[]).every(id => typeof id === 'string') &&
    typeof form === 'object' &&
    form !== null &&
    typeof form['title'] === 'string' &&
    typeof form['description'] === 'string' &&
    typeof form['url'] === 'string' &&
    typeof form['isMandatory'] === 'boolean'
  );
}
