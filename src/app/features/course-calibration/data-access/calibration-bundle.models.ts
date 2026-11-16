/**
 * Wire types of the calibration bundle that the teacher's agent builds (`CourseCalibrationBundleController`
 * of llm-service). Fields are snake_case, as the backend sends them.
 */

/** An error or a warning of the bundle, with the JSON pointer of the field that causes it. */
export interface BundleIssue {
  /** For example `/dimensions/0/weight`: paste it to the agent to fix the file. */
  path: string;
  message: string;
}

/** `POST /calibration-bundles:validate`: 200 also when the bundle is invalid. */
export interface BundleValidation {
  valid: boolean;
  errors: BundleIssue[];
  warnings: BundleIssue[];
}

/** `POST /calibration-bundles`: 201 with what was created as a draft. */
export interface BundleCreated {
  draft_id: string;
  rubric_version_id: string;
  golden_set_version_id: string;
  skill_version_ids: string[];
  warnings: BundleIssue[];
}

/** The `errors` of a 422 of the create endpoint, read from the ProblemDetail. */
export function bundleIssuesOf(failure: unknown): BundleIssue[] {
  const body = (failure as { error?: unknown } | null)?.error;
  const errors = (body as { errors?: unknown } | null)?.errors;
  if (!Array.isArray(errors)) return [];
  return errors.filter(
    (item): item is BundleIssue =>
      typeof item === 'object' &&
      item !== null &&
      typeof (item as BundleIssue).path === 'string' &&
      typeof (item as BundleIssue).message === 'string',
  );
}
