import { RiskLevel } from './reports.models';

/**
 * UI label of every risk level. The teacher panel and the report builder word them the same way,
 * so they live next to the shared report contracts instead of inside one of the two slices.
 */
export const RISK_LEVEL_LABELS: Record<RiskLevel, string> = {
  GREEN: 'Riesgo bajo',
  YELLOW: 'Riesgo medio',
  RED: 'Riesgo alto',
};
