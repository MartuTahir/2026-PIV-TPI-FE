/**
 * Wire types of the calibration catalogs of llm-service: course rubric packs
 * (`/api/llm/courses/{id}/rubric-packs`) and shadow runs (`/api/llm/courses/{id}/shadow-runs`).
 * Snake_case like the rest of the calibration wire.
 */
import { RubricAnchors, VersionState } from './calibration.models';

/** How long a search box waits after the last key before it asks the server. */
export const SEARCH_DEBOUNCE_MS = 300;

// ---- Rubric packs ----------------------------------------------------------------------------

/** A free dimension of a pack: the teacher names its key. */
export interface PackDimension {
  key: string;
  label: string;
  criterion: string;
  anchors: RubricAnchors;
  weight: number | null;
}

/** A version of a course rubric pack. */
export interface RubricPack {
  id: string;
  family_id: string;
  version: number;
  name: string;
  state: VersionState;
  revision: number;
  dimensions: PackDimension[];
}

/** Limits the backend checks on a pack (422 otherwise). */
export const PACK_KEY_MAX = 64;
export const PACK_LABEL_MAX = 160;

// ---- Shadow runs -----------------------------------------------------------------------------

export type ShadowSource = 'GOLDEN_SET' | 'TUTOR_CONVERSATIONS';
export type ShadowState = 'QUEUED' | 'RUNNING' | 'COMPLETED' | 'FAILED';
export type ShadowRecommendation = 'PROCEED_TO_CALIBRATION' | 'REVIEW' | 'INSUFFICIENT_DATA';

export const SHADOW_SOURCES: readonly ShadowSource[] = ['GOLDEN_SET', 'TUTOR_CONVERSATIONS'];
/** The backend's defaults when a shadow run leaves them out. */
export const SHADOW_DEFAULT_SAMPLE = 100; // also the backend maximum
export const SHADOW_DEFAULT_THRESHOLD = 10;

/** A case where the two rubrics disagreed the most. */
export interface ShadowCaseDelta {
  source_ref: string;
  baseline_final: number;
  candidate_final: number;
  delta: number;
}

/** What a finished shadow run found. */
export interface ShadowSummary {
  total_cases: number;
  compared_cases: number;
  failed_cases: number;
  mae: number;
  bias: number;
  max_divergence: number;
  share_over_threshold: number;
  baseline_mae_vs_human?: number | null;
  candidate_mae_vs_human?: number | null;
  most_divergent: ShadowCaseDelta[];
  recommendation: ShadowRecommendation;
}

/** A shadow run: the active rubric and a candidate grade the same cases, nothing changes. */
export interface ShadowRun {
  id: string;
  course_id: string;
  baseline_rubric_version_id: string;
  candidate_rubric_version_id: string;
  source: ShadowSource;
  golden_set_version_id?: string | null;
  sample_size: number;
  divergence_threshold: number;
  state: ShadowState;
  progress: number;
  summary?: ShadowSummary | null;
  failure_code?: string | null;
  created_by_user_id?: string | null;
  created_at: string;
  started_at?: string | null;
  finished_at?: string | null;
}

/** Body of `POST /shadow-runs`. */
export interface ShadowRunRequest {
  candidate_rubric_version_id: string;
  source: ShadowSource;
  golden_set_version_id?: string;
  sample_size?: number;
  divergence_threshold?: number;
}

/** @param state a shadow run state @returns whether the run will not change any more */
export function isShadowFinished(state: ShadowState): boolean {
  return state === 'COMPLETED' || state === 'FAILED';
}
