import { CalibrationStatus } from './course-cohort.models';

/** Maximum character length allowed for a course base short name / sigla. */
export const COURSE_BASE_SHORT_NAME_MAX_LENGTH = 20;

/** Maximum character length allowed for a course base full name. */
export const COURSE_BASE_NAME_MAX_LENGTH = 100;

/** Payload accepted by the Course Base creation endpoint. */
export interface CreateCourseBaseRequest {
  institutionId: string;
  shortName?: string;
  name: string;
  shortDescription?: string;
  longDescription?: string;
}

/** Course Base returned by the courses microservice. */
export interface CourseBaseResponse {
  id: string;
  institutionId: string;
  shortName?: string;
  name: string;
  shortDescription?: string;
  longDescription?: string;
  calibrationStatus?: CalibrationStatus;
  createdAt: string;
}

/** Institution returned by the name lookup endpoint. */
export interface InstitutionResponse {
  id: string;
  name: string;
}
