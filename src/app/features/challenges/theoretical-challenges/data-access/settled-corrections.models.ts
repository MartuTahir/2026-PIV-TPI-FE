import { CorrectionAnswer, CorrectionSuggestion } from './manual-correction.models';

/** Respuesta anónima ya calificada; conserva el orden del servicio. */
export interface SettledCorrectionAnswer extends CorrectionAnswer {
  readonly questionId: number;
  readonly questionNumber?: number;
  readonly questionType: 'OPEN_ANSWER' | 'SHORT_ANSWER';
  readonly currentScore: number;
  readonly gradedBy: 'TEACHER' | 'AI' | 'AUTO';
  readonly suggestion: CorrectionSuggestion | null;
}

// La sugerencia es la misma que ve la cola de corrección (HU91, HU123): un solo tipo.
export type { CorrectionSuggestion };

/** Modalidad de asignación de nota en la rectificación masiva. */
export type BulkRectifyMode = 'FULL_SCORE' | 'ZERO' | 'POINTS';

/** Estados posibles de cada respuesta procesada en la rectificación masiva. */
export type BulkRectifyItemStatus = 'UPDATED' | 'UNCHANGED' | 'FAILED';

/** Códigos de error posibles para respuestas fallidas en la rectificación masiva. */
export type BulkRectifyItemError =
  'EXPIRED' | 'NOT_FOUND' | 'INVALID_POINTS' | 'RECALCULATION_PENDING';

/** Resultado individual devuelto por el backend para cada respuesta. */
export interface BulkRectifyItemResult {
  readonly correctionId: string;
  readonly status: BulkRectifyItemStatus;
  readonly pointsObtained: number | null;
  readonly error: BulkRectifyItemError | null;
}

/** Petición enviada al endpoint POST /theoretical-challenge/corrections/bulk. */
export interface BulkRectifyRequest {
  readonly contentId: string;
  readonly questionId: number;
  readonly correctionIds: readonly string[];
  readonly mode: BulkRectifyMode;
  readonly points: number | null;
  readonly reason: string;
}

/** Respuesta 200 (parcial o total) del endpoint de rectificación masiva. */
export interface BulkRectifyResponse {
  readonly total: number;
  readonly updated: number;
  readonly unchanged: number;
  readonly failed: number;
  readonly results: readonly BulkRectifyItemResult[];
}

/** Resumen de impacto calculado localmente antes de confirmar la rectificación masiva. */
export interface BulkImpactSummary {
  readonly willChangeCount: number;
  readonly unchangedCount: number;
  readonly deltaPointsFormatted: string;
  readonly deltaCents: number;
}
