/**
 * Current state of a global parameter, as returned by
 * `GET /api/administration/parameters` (backend: ParameterResponseDto).
 * It never carries who modified it nor its history (RF-CFG-05).
 */
export interface ParameterToEdit {
  /** Parameter identifier in the registry, e.g. "PAR-01". */
  key: string;
  /** Current value. Free JSON (number, text, array or object); its shape depends on each parameter. */
  value: unknown;
  /** Current version number, incremented on every change. */
  version: number;
}

/**
 * Body sent to `PUT /api/administration/parameters/{key}` (backend: UpdateParameterRequestDto).
 */
export interface UpdateParameterPayload {
  /** New value. Free JSON; it cannot be null. */
  value: unknown;
  /** Reason for the change. Mandatory, at least REASON_MIN_LENGTH characters. */
  reason: string;
}

/**
 * Minimum length of the change reason.
 * Mirrors `UpdateParameterRequestDto.REASON_MIN_LENGTH` in the backend
 * (feature/us-01-parametros). Still marked provisional there — confirm
 * with Damian (US-01 T1/T2 owner) before relying on this value long term.
 */
export const REASON_MIN_LENGTH = 10;
