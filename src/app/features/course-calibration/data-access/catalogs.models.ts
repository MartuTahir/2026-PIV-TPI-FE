/**
 * Wire types of the calibration catalogs of llm-service: evaluation presets
 * (`/api/llm/evaluation-presets`), course rubric packs (`/api/llm/courses/{id}/rubric-packs`) and
 * shadow runs (`/api/llm/courses/{id}/shadow-runs`). Snake_case like the rest of the calibration
 * wire.
 */
import { RubricAnchors, VersionState } from './calibration.models';

// ---- Evaluation presets ----------------------------------------------------------------------

export type PresetVisibility = 'PUBLIC' | 'PRIVATE' | 'COURSE';

/** An item of `GET /evaluation-presets`. */
export interface PresetSummary {
  id: string;
  title: string;
  author_name: string;
  visibility: PresetVisibility;
  dimension_count: number;
  golden_set_case_count: number;
  created_at: string;
}

/** `GET /evaluation-presets`: one zero-based page. */
export interface PresetPage {
  items: PresetSummary[];
  total: number;
  page: number;
  size: number;
}

/** A dimension inside a preset's rubric snapshot (keys converted to snake_case by the server). */
export interface PresetSnapshotDimension {
  key: string;
  label?: string | null;
  criterion?: string | null;
  anchors?: RubricAnchors | null;
  weight?: number | null;
  display_order?: number | null;
}

/** A case of a preset's Golden Set snapshot: no id, the scores keyed by dimension. */
export interface PresetSnapshotCase {
  transcript?: { role: string; content: string }[] | null;
  reference_scores?: Record<string, number> | null;
  review_state?: string | null;
}

/** `GET /evaluation-presets/{id}`: the snapshots are the rubric and Golden Set it was made from. */
export interface PresetDetail {
  id: string;
  title: string;
  description: string;
  author_user_id: string;
  author_name: string;
  visibility: PresetVisibility;
  course_id?: string | null;
  rubric_snapshot?: {
    kind?: string;
    name?: string;
    user_prompt?: string | null;
    dimensions?: PresetSnapshotDimension[] | null;
  } | null;
  suggested_user_prompt?: string | null;
  golden_set_snapshot?: { cases?: PresetSnapshotCase[] | null } | null;
  created_at: string;
}

/**
 * `POST /evaluation-presets/{id}/clone-to-course/{courseId}`: the course's new draft modular rubric,
 * which the course lists as a rubric pack. A Golden Set snapshot becomes a new Golden Set draft.
 */
export interface ClonedRubric {
  id: string;
  family_id: string;
  version: number;
  name: string;
  state: VersionState;
  revision: number;
  rubric_kind: string;
}

/** Presets per page: the backend allows 1 to 100. */
export const PRESET_PAGE_SIZE = 10;

/** How long a search box waits after the last key before it asks the server. */
export const SEARCH_DEBOUNCE_MS = 300;

/**
 * @param detail a preset
 * @returns the dimensions of its rubric snapshot in their display order
 */
export function presetDimensions(detail: PresetDetail): PresetSnapshotDimension[] {
  return [...(detail.rubric_snapshot?.dimensions ?? [])].sort(
    (a, b) => (a.display_order ?? 0) - (b.display_order ?? 0),
  );
}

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

/** Body of `POST` and `PATCH /rubric-packs`. */
export interface RubricPackInput {
  name: string;
  dimensions: PackDimension[];
}

/** `POST /rubric-packs/{id}/derive-golden-set`: a Golden Set prepared for the pack. */
export interface DerivedGoldenSet {
  id: string;
  family_id: string;
  version: number;
  state: VersionState;
  based_on_version_id?: string | null;
  prepared_for_rubric_version_id?: string | null;
  prepared_dimension_keys?: string[] | null;
}

/** Limits the backend checks on a pack (422 otherwise). */
export const PACK_NAME_MAX = 160;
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
