/** Payload accepted by the Course Base creation endpoint. */
export interface CreateCourseBaseRequest {
  institutionId: string;
  name: string;
  description?: string;
}

/** Course Base returned by the courses microservice. */
export interface CourseBaseResponse {
  id: string;
  institutionId: string;
  name: string;
  description?: string;
  createdAt: string;
}

/** Institution returned by the name lookup endpoint. */
export interface InstitutionResponse {
  id: string;
  name: string;
}

export type CohortModality = 'PRESENTIAL' | 'VIRTUAL' | 'HYBRID';

/** Payload accepted by the Course Cohort creation endpoint. */
export interface CreateCourseCohortRequest {
  courseBaseId: string;
  startDate: string;
  endDate: string;
  professorId?: string;
  professorIds?: string[];
  modality?: CohortModality;
  startTime?: string;
  endTime?: string;
  classroom?: string;
  maxStudents?: number;
  enrollmentDeadline?: string;
  settings?: Record<string, unknown>;
}

/** Lifecycle status for a Course Cohort. */
export type CohortStatus = 'DRAFT' | 'ACTIVE' | 'ARCHIVED';

/** Course Cohort returned by the courses microservice. */
export interface CourseCohortResponse {
  id: string;
  courseBaseId: string;
  courseBaseName?: string;
  professorId?: string;
  status: CohortStatus;
  invitationCode?: string;
  isActive?: boolean;
  courseCohortOriginId?: string;
  startDate: string;
  endDate: string;
  createdAt?: string;
  settings?: Record<string, unknown>;
}
