import { Observable } from 'rxjs';

import { GroupProgress } from './group-progress.models';

/**
 * Data gateway for the progress of a group (HU-45, T-45.3). Only the teacher who owns the cohort
 * and admins can read it; the server answers 403 to anyone else.
 */
export abstract class GroupProgressDataPort {
  /** Progress of every student of the group. The ranking never uses this filter. */
  abstract getGroupProgress(courseCohortId: string, groupId: string): Observable<GroupProgress>;
}
