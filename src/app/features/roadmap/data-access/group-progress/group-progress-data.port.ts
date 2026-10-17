import { HttpResourceRef } from '@angular/common/http';

import { GroupProgress } from './group-progress.models';

/**
 * Data gateway for the progress of a group (HU-45, T-45.3). Only the teacher who owns the cohort
 * and admins can read it; the server answers 403 to anyone else.
 */
export abstract class GroupProgressDataPort {
  /**
   * Progress of every student of the group, as a reactive query: it asks again when the cohort or
   * the group change (cancelling the request in flight) and stays idle while either is missing.
   * The ranking never uses this filter.
   */
  abstract groupProgress(
    courseCohortId: () => string | undefined,
    groupId: () => string | undefined,
  ): HttpResourceRef<GroupProgress | undefined>;
}
