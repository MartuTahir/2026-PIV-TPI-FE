import { Injectable } from '@angular/core';

/** Key of the remembered islands in sessionStorage. */
const STORAGE_KEY = 'roadmap.archipelago.dock';

/**
 * Island where the boat of each course was last docked, so coming back from a unit puts the boat
 * where it was instead of at the start. Kept in memory and, for a reload, in sessionStorage (this
 * tab only); without storage it simply forgets. Not a preference nor progress: never sent anywhere.
 */
@Injectable({ providedIn: 'root' })
export class ArchipelagoDockService {
  private readonly docks = new Map<string, string>(Object.entries(read()));

  /**
   * Island the boat of the course was last docked at.
   * @param courseCohortId course-cohort
   * @returns the island (unit) id, or undefined to start at the first island
   */
  lastOf(courseCohortId: string): string | undefined {
    return this.docks.get(courseCohortId);
  }

  /**
   * Remembers where the boat of the course is docked.
   * @param courseCohortId course-cohort
   * @param sectionId island (unit) id
   */
  remember(courseCohortId: string, sectionId: string): void {
    if (!courseCohortId || !sectionId) return;
    this.docks.set(courseCohortId, sectionId);
    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(Object.fromEntries(this.docks)));
    } catch {
      /* ignore: without storage it is only remembered until a reload */
    }
  }
}

function read(): Record<string, string> {
  try {
    const raw: unknown = JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? '{}');
    if (typeof raw !== 'object' || raw === null) return {};
    return Object.fromEntries(
      Object.entries(raw).filter(
        (entry): entry is [string, string] => typeof entry[1] === 'string',
      ),
    );
  } catch {
    return {};
  }
}
