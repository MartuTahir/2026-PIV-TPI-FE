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
