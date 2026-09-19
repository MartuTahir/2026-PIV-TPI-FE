/**
 * Course status enum.
 */
export enum CourseStatus {
  DRAFT = 'DRAFT',
  ACTIVE = 'ACTIVE',
  ARCHIVED = 'ARCHIVED',
}

/**
 * Course domain model.
 */
export interface Course {
  id: string;
  name: string;
  description: string;
  status: CourseStatus;
}

/**
 * Payload to create a new course.
 */
export interface CreateCoursePayload {
  name: string;
  description: string;
}

/**
 * Student in a roster.
 */
export interface RosterStudent {
  id: string;
  name: string;
  email: string;
}

/**
 * Student roster domain model.
 */
export interface StudentRoster {
  courseId: string;
  students: RosterStudent[];
}
