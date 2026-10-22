import type { Page, VersionState } from './calibration.models';
import type { PackDimension } from './catalogs.models';

/**
 * Wire types of the per-challenge rubric overlays of llm-service
 * (`/api/llm/courses/{id}/challenges/{challengeId}/rubric-overlay`). An overlay is a modular
 * rubric of one challenge: free dimensions (one or more) whose weights add up to 100.
 */

/** The dimension of an overlay has the same shape as the one of a rubric pack. */
export type OverlayDimension = PackDimension;

/** A version of a challenge overlay. */
export interface RubricOverlay {
  id: string;
  family_id: string;
  version: number;
  name: string;
  state: Extract<VersionState, 'DRAFT' | 'PUBLISHED'>;
  revision: number;
  rubric_kind: 'MODULAR_CUSTOM';
  baseline_version_id: string;
  user_prompt?: string | null;
  custom_dimensions?: OverlayDimension[] | null;
}

/** `GET /challenges/{challengeId}/rubric-overlay` items: the versions of one challenge. */
export type RubricOverlayPage = Page<RubricOverlay>;

/** Body of `POST /challenges/{challengeId}/rubric-overlay`: a draft anchored to a course rubric. */
export interface OverlayDraftRequest {
  name: string;
  baseline_version_id: string;
}

/** Body of `PATCH .../rubric-overlay/{versionId}`. */
export interface OverlayInput {
  name: string;
  user_prompt?: string;
  custom_dimensions: OverlayDimension[];
}

/** A dimension of the effective profile: what an evaluation of the challenge applies. */
export interface EffectiveDimension {
  key: string;
  label: string;
  criterion: string;
  weight: number;
  origin: 'OVERLAY';
}

/** `GET .../rubric-overlay/{versionId}/effective`. */
export interface EffectiveProfile {
  dimensions: EffectiveDimension[];
}

/** Limits the backend checks on an overlay (422 otherwise). */
export const OVERLAY_NAME_MAX = 160;
