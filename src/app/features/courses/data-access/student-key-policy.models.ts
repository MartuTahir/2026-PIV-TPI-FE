/** How the IDE assistant picks the key in practice attempts. */
export type StudentKeyPracticeMode = 'SYSTEM_ONLY' | 'STUDENT_THEN_SYSTEM' | 'STUDENT_ONLY';

export const STUDENT_KEY_PRACTICE_MODES: readonly StudentKeyPracticeMode[] = [
  'SYSTEM_ONLY',
  'STUDENT_THEN_SYSTEM',
  'STUDENT_ONLY',
];

/** A model the course already uses for the students' keys of a provider. */
export interface StudentKeyPolicyModel {
  readonly provider: string;
  readonly deploymentId: string;
  readonly modelId: string;
}

/** A model the teacher can pick for a provider. */
export interface StudentKeyAvailableModel extends StudentKeyPolicyModel {
  readonly displayName: string;
}

/** `GET/PUT /llm/courses/{courseId}/student-key-policy`. */
export interface StudentKeyPolicy {
  readonly courseId: string;
  readonly configured: boolean;
  readonly practiceMode: StudentKeyPracticeMode;
  /** Assessments always use the platform key. */
  readonly assessmentMode: 'SYSTEM_ONLY';
  readonly models: readonly StudentKeyPolicyModel[];
  readonly availableModels: readonly StudentKeyAvailableModel[];
  readonly admittedProviders: readonly string[];
  readonly updatedAt: string | null;
  readonly updatedBy: string | null;
}

/** Body of the PUT: the mode and the deployment picked for each provider. */
export interface StudentKeyPolicyRequest {
  readonly practiceMode: StudentKeyPracticeMode;
  readonly models: readonly { readonly provider: string; readonly deploymentId: string }[];
}

export type StudentKeyState = 'CONFIGURED' | 'FAILING' | 'MISSING';

/** One student in `GET .../student-keys`. */
export interface StudentKeyEntry {
  readonly studentId: string;
  readonly status: StudentKeyState;
  readonly providers: readonly string[];
}

/** `GET /llm/courses/{courseId}/student-keys?student_ids=...`. */
export interface StudentKeysReport {
  readonly courseId: string;
  readonly practiceMode: StudentKeyPracticeMode;
  readonly students: readonly StudentKeyEntry[];
  readonly total: number;
  readonly withoutKey: number;
  readonly failing: number;
}

/** A row of the status table: the roster name joined with the key state. */
export interface StudentKeyRow {
  readonly studentId: string;
  readonly name: string;
  readonly status: StudentKeyState;
}

export interface StudentKeyTotals {
  readonly total: number;
  readonly withoutKey: number;
  readonly failing: number;
}
