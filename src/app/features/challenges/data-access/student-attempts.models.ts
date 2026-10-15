/**
 * Domain models for Course Challenges Student Attempts.
 * Follows the wire specification for GET /api/engine-challenge/courses/{courseId}/challenges/{challengeId}/attempts.
 */

export type AttemptStatus =
  | 'PROVISIONING'
  | 'STARTED'
  | 'SUBMITTED'
  | 'EVALUATING'
  | 'COMPLETED'
  | 'PENDING_MANUAL'
  | 'FAILED';

export interface CourseAttempt {
  attemptId: string;
  studentId: string;
  courseId: string;
  challengeId: string;
  attemptNumber: number;
  status: AttemptStatus;
  startedAt: string; // ISO-8601
  submittedAt: string | null; // ISO-8601
  completedAt: string | null; // ISO-8601
  durationMinutes: number | null;
  score: number | null;
  effectiveScore: number | null;
  verdict: 'PASSED' | 'FAILED' | 'PENDING' | null;
  late: boolean;
  closureReason: string | null; // e.g. "TIMEOUT"
}

export interface StudentInfo {
  studentId: string;
  fullName: string;
  studentNumber: string | null;
  email: string | null;
}

export interface EnrichedCourseAttempt extends CourseAttempt {
  studentName: string;
  studentNumber: string | null;
  studentEmail: string | null;
}

export interface ChallengeCourseAssignment {
  courseId: string;
  courseName?: string;
}
