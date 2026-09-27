import { TheoryItemType } from './theory-bank.models';

/**
 * How a content gets corrected (CI-73), decided by the backend when composing.
 */
export type CorrectionMode = 'INMEDIATA' | 'DIFERIDA';

/**
 * One row of the professor's "Mis cuestionarios" listing, as returned by
 * `GET /api/theoretical-challenge/contents` (`ContentSummaryResponse`).
 *
 * It never carries the questions: those come from the `teacher-view`
 * projection ({@link TeacherContent}).
 */
export interface ContentSummary {
  contenidoId: string;
  puntajeTotal: number;
  correccion: CorrectionMode;
  itemCount: number;
  createdAt: string;
}

/**
 * A page of the professor's own contents, from the newest to the oldest
 * (`ContentPageResponse`).
 */
export interface ContentPage {
  items: ContentSummary[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

/**
 * One question inside a content being composed, as the public contract names
 * it (`ContentItemRequest`). The interceptor only changes casing style, never
 * vocabulary, so these keys stay in Spanish to match the backend contract.
 */
export interface ComposeQuestionRequest {
  itemVersionId: number;
  orden: number;
  puntaje: number;
}

/**
 * Body of `POST /api/theoretical-challenge/contents` (`ComposeContentRequest`).
 * `challengeId` is the engine challenge the professor arrived from (HU64).
 */
export interface ComposeContentRequest {
  challengeId: string;
  items: ComposeQuestionRequest[];
}

/**
 * What a successful composition returns (`ComposedContentResponse`).
 */
export interface ComposedContent {
  contenidoId: string;
  puntajeTotal: number;
  correccion: CorrectionMode;
}

/**
 * A question as the owning professor sees it, with its correction key
 * (`TeacherContentResponse.Question`). `criterion` exists here for contract
 * completeness only: no component in this feature reads it, so the key is
 * never rendered (HU60 CA4).
 */
export interface TeacherContentQuestion {
  itemVersionId: number;
  statement: string;
  type: TheoryItemType;
  points: number;
  payload: unknown;
  criterio: unknown;
}

/**
 * The professor's own view of a composed content (`TeacherContentResponse`).
 */
export interface TeacherContent {
  contenidoId: string;
  questions: TeacherContentQuestion[];
}
