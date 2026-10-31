import { ActivatedRoute } from '@angular/router';

/** The cohort id belongs to the layout route, which is an ancestor of settings. */
export function cohortIdFromRoute(route: ActivatedRoute): string | null {
  for (const current of route.pathFromRoot) {
    const id = current.snapshot.paramMap.get('cohortId');
    if (id) return id;
  }
  return null;
}
