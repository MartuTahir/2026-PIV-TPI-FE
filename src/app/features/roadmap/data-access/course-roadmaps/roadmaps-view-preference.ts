/** Layout of the course roadmaps screen the teacher picked (list-views §1). */
export type RoadmapsViewPreference = 'cards' | 'list';

const STORAGE_KEY = 'tpi.view.roadmap.course-roadmaps';

function isViewPreference(value: unknown): value is RoadmapsViewPreference {
  return value === 'cards' || value === 'list';
}

/** Reads the layout picked in a previous visit; `list` (dense management data) by default. */
export function readRoadmapsView(): RoadmapsViewPreference {
  try {
    const value = localStorage.getItem(STORAGE_KEY);
    return isViewPreference(value) ? value : 'list';
  } catch {
    return 'list';
  }
}

/** Remembers the layout. Storage failures are ignored. */
export function storeRoadmapsView(view: RoadmapsViewPreference): void {
  try {
    localStorage.setItem(STORAGE_KEY, view);
  } catch {
    // Storage can be unavailable (private mode, blocked site data): not critical.
  }
}
