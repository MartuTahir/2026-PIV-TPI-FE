import type { ArcadeTone } from '@2026-p4-fe/ui';

/**
 * Indicators monitored by configurable alerts in reporting (HU14).
 * Matches ar.edu.utn.frc.tup.p4.reporting.entities.AlertIndicator on the backend.
 */
export type AlertIndicator =
  | 'FAILURE_RATE'
  | 'INACTIVITY_DAYS'
  | 'HIGH_RISK_STUDENTS_RATE'
  | 'DROPOUT_RATE'
  | 'CSAT_SATISFACTION'
  | 'CSAT_DETRACTORS';

/**
 * Lifecycle status of an alert.
 * Matches ar.edu.utn.frc.tup.p4.reporting.entities.AlertStatus on the backend.
 */
export type AlertStatus = 'ACTIVE' | 'RESOLVED';

/**
 * Configurable alert threshold returned by the Backoffice (HU14, Task #326).
 */
export interface AlertThreshold {
  id: string;
  indicator: AlertIndicator;
  courseId: string | null;
  minValue: number | null;
  maxValue: number | null;
  enabled: boolean;
  durationMinutes?: number | null;
  createdAt: string;
  updatedAt: string | null;
}

/**
 * Payload sent to create or update an alert threshold.
 */
export interface AlertThresholdRequest {
  indicator: AlertIndicator;
  courseId?: string | null;
  minValue?: number | null;
  maxValue?: number | null;
  enabled?: boolean;
  durationMinutes?: number | null;
}

/**
 * Internal alert record evaluated by the reporting engine.
 */
export interface Alert {
  id: string;
  thresholdId: string;
  indicator: AlertIndicator;
  courseId: string | null;
  currentValue: number;
  status: AlertStatus;
  triggeredAt: string;
  resolvedAt: string | null;
  details: string | null;
  durationMinutes?: number | null;
  notifiedAt?: string | null;
  notifiedBy?: string | null;
  dispatchedNoticesCount?: number | null;
}

/**
 * Request payload sent to notify affected students of an active alert (HU23 / S3-28 / S3-30).
 */
export interface AlertNotificationRequest {
  studentIds?: string[];
  reason?: string;
}

/**
 * Affected student representation displayed in the accessible notification modal.
 * Always displays the student's full name, never their raw technical UUID (HU23 / CA2).
 */
export interface AffectedStudentItem {
  id: string;
  name: string;
  riskTone?: ArcadeTone;
  riskLabel?: string;
}

/** Backend endpoints for alert thresholds and active alerts. */
export const ALERT_THRESHOLDS_ENDPOINT = '/backoffice/reports/alert-thresholds';
export const ALERTS_ENDPOINT = '/backoffice/reports/alerts';

/** Human-readable labels in Spanish for each monitored indicator. */
export const ALERT_INDICATOR_LABELS: Record<AlertIndicator, string> = {
  FAILURE_RATE: 'Tasa de reprobación',
  INACTIVITY_DAYS: 'Días de inactividad',
  HIGH_RISK_STUDENTS_RATE: 'Alumnos en alto riesgo',
  DROPOUT_RATE: 'Tasa de abandono',
  CSAT_SATISFACTION: 'CSAT: Satisfacción',
  CSAT_DETRACTORS: 'CSAT: Detractores',
};

/** Unit / metric suffix for display purposes. */
export const ALERT_INDICATOR_UNITS: Record<AlertIndicator, string> = {
  FAILURE_RATE: '%',
  INACTIVITY_DAYS: 'días',
  HIGH_RISK_STUDENTS_RATE: '%',
  DROPOUT_RATE: '%',
  CSAT_SATISFACTION: '%',
  CSAT_DETRACTORS: '%',
};

/** All available indicators for dropdown selection. */
export const ALERT_INDICATORS: AlertIndicator[] = [
  'FAILURE_RATE',
  'INACTIVITY_DAYS',
  'HIGH_RISK_STUDENTS_RATE',
  'DROPOUT_RATE',
  'CSAT_SATISFACTION',
  'CSAT_DETRACTORS',
];

/**
 * Indicators with operational telemetry and active data feeds in the backend.
 * Indicators without operational feeds (DROPOUT_RATE, CSAT_SATISFACTION, CSAT_DETRACTORS)
 * are excluded from creation to prevent configuring thresholds that can never trigger.
 */
export const OPERATIONAL_ALERT_INDICATORS: AlertIndicator[] = [
  'FAILURE_RATE',
  'INACTIVITY_DAYS',
  'HIGH_RISK_STUDENTS_RATE',
];
