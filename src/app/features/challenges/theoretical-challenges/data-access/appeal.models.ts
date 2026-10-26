/**
 * Where an appeal stands (HU122). `PENDING` waits for a professor; `UPHELD` kept the grade and
 * `MODIFIED` changed it. Any other text is a state this build does not know: it reads as
 * "review", never as resolved in the student's favor. The known states are listed so the compiler
 * catches a typo; `(string & {})` keeps the type open to the unknown ones.
 */
export type AppealStatus = 'PENDING' | 'UPHELD' | 'MODIFIED' | (string & {});

/** The longest reason a student can give when appealing a grade (HU122). */
export const MAX_APPEAL_REASON_LENGTH = 1000;

/** An appeal of the student, as `GET /attempts/{id}/appeals` brings it. Scores are out of 100. */
export interface StudentAppeal {
  readonly appealId: string;
  readonly itemVersionId: number;
  readonly status: AppealStatus;
  readonly reason: string;
  /** The grade when it was appealed. */
  readonly previousPoints: number;
  /** The new grade; only with `MODIFIED`. */
  readonly newPoints?: number | null;
  /** The professor's answer; missing while the appeal is `PENDING`. */
  readonly teacherResponse?: string | null;
  readonly createdAt: string;
  readonly resolvedAt?: string | null;
}

/** The body of `POST /attempts/{id}/questions/{itemVersionId}/appeal`. */
export interface AppealRequest {
  readonly reason: string;
}
