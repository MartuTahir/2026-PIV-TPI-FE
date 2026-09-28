/**
 * Validation status of a student Enrollment.
 * Aligned with tpi-course backend enum ('PENDING', 'VALIDATED', 'REJECTED').
 */
export type EnrollmentStatus = 'PENDING' | 'VALIDATED' | 'REJECTED';

/**
 * A single enrollment request, as returned by the Enrollments API.
 * `studentId` is an opaque identifier: this microservice does not resolve
 * student names or emails, that belongs to the Users domain. `studentNumber`
 * is the legajo declared when enrolling; it is null on enrollments created
 * before this field existed on the backend.
 */
export interface EnrollmentResponse {
  id: string;
  courseCohortId: string;
  studentId: string;
  studentNumber?: string;
  status: EnrollmentStatus;
  enrollmentType: string;
  finalAcademicStatus?: string;
  decisionReason?: string;
  active: boolean;
  createdAt: string;
}

/**
 * Raw Spring Boot paginated response from GET /course-cohorts/{id}/enrollments.
 */
export interface EnrollmentPageResponse {
  content: EnrollmentResponse[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

/**
 * Payload to approve by exception or reject a pending enrollment.
 * The reason is mandatory on the backend.
 */
export interface EnrollmentDecisionRequest {
  reason: string;
}
