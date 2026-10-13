import { ALERT_INDICATOR_UNITS, Alert } from './alerts.models';

const MANUAL_RESOLUTION_SPLIT = /\s*\|\s*Alert resolved manually by administrator/i;
const MANUAL_RESOLUTION_STANDALONE = /^Alert resolved manually by administrator$/i;
const RESTORED_PATTERN =
  /restored to acceptable boundaries\s*\(\s*min:\s*([^,]+),\s*max:\s*([^)]+)\)/i;
const BREACH_PATTERN = /boundaries:\s*min[=:]\s*([^,]+),\s*max[=:]\s*([^)]+)/i;
const GENERIC_BREACH_PATTERN = /breached threshold/i;

/**
 * Formats a single boundary value with its unit.
 */
function formatBoundary(valStr: string, unit: string): string | null {
  const clean = valStr.trim();
  if (clean === 'null' || clean === '') {
    return null;
  }
  // The backend prints NUMERIC(10, 2) as "50.00"; the threshold table shows it as 50.
  const value = Number(clean);
  const text = Number.isFinite(value) ? String(value) : clean;
  return unit ? `${text} ${unit}` : text;
}

/**
 * Translates and formats the technical alert details from the backend into a
 * user-friendly Spanish description, presenting current values and acceptable ranges.
 *
 * @param alert The evaluated alert entity.
 * @returns Spanish user-facing text.
 */
export function formatAlertDescription(alert: Alert): string {
  if (!alert.details?.trim()) {
    return 'Sin detalles adicionales registrados.';
  }

  let text = alert.details.trim();
  let manualResolutionSuffix = '';

  // Handle manual resolution suffix if concatenated by backend
  const manualSplit = text.split(MANUAL_RESOLUTION_SPLIT);
  if (manualSplit.length > 1) {
    text = manualSplit[0].trim();
    manualResolutionSuffix = ' (Resuelta manualmente por el administrador)';
  } else if (MANUAL_RESOLUTION_STANDALONE.test(text)) {
    return 'Alerta resuelta manualmente por el administrador.';
  }

  const unit = ALERT_INDICATOR_UNITS[alert.indicator] ?? '';
  const formattedVal = unit ? `${alert.currentValue} ${unit}` : `${alert.currentValue}`;

  // Check restoration to acceptable boundaries
  const restoredMatch = RESTORED_PATTERN.exec(text);
  if (restoredMatch) {
    const min = formatBoundary(restoredMatch[1], unit) ?? 'sin mín.';
    const max = formatBoundary(restoredMatch[2], unit) ?? 'sin máx.';
    return (
      `El valor registrado (${formattedVal}) se restableció dentro del rango aceptable (${min} — ${max}).` +
      manualResolutionSuffix
    );
  }

  // Check threshold breach: "boundaries: min=..., max=..." or "boundaries: min: ..., max: ..."
  const breachMatch = BREACH_PATTERN.exec(text);
  if (breachMatch) {
    const min = formatBoundary(breachMatch[1], unit);
    const max = formatBoundary(breachMatch[2], unit);

    if (max && !min) {
      return (
        `El valor registrado (${formattedVal}) superó el límite máximo tolerado de ${max}.` +
        manualResolutionSuffix
      );
    }
    if (min && !max) {
      return (
        `El valor registrado (${formattedVal}) cayó por debajo del límite mínimo tolerado de ${min}.` +
        manualResolutionSuffix
      );
    }
    if (min && max) {
      return (
        `El valor registrado (${formattedVal}) transgredió el rango aceptable (${min} — ${max}).` +
        manualResolutionSuffix
      );
    }
    return (
      `El valor registrado (${formattedVal}) transgredió el umbral configurado.` +
      manualResolutionSuffix
    );
  }

  // Generic breach message without boundary details
  if (GENERIC_BREACH_PATTERN.test(text)) {
    return (
      `El valor registrado (${formattedVal}) transgredió el umbral configurado.` +
      manualResolutionSuffix
    );
  }

  // Already friendly Spanish or custom message
  return text + manualResolutionSuffix;
}
