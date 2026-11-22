import { DecimalUsd } from './decimal-usd';

/**
 * What the students of one course consumed together in the period, as the courses table draws it.
 * llm-service sums the students of each course (`GET /admin/consumption/courses`, 4.119.0): the
 * screen never lists a student on their own.
 */
export interface CourseConsumption {
  courseCohortId: string;
  /** Sums of the students of the course, exact; null when an amount could not be read. */
  allocatedUsd: DecimalUsd | null;
  consumedUsd: DecimalUsd | null;
  remainingUsd: DecimalUsd | null;
  calls: number;
  tokens: number;
}
