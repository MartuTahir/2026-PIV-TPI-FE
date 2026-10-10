/**
 * Severity of an AI-governance alert. The UI renders it as a badge.
 *
 * `ADVERTENCIA` is preventive: there is still time to act before the course starts.
 * `CRITICA` means the deadline is imminent, or a deviation already exceeded the threshold.
 */
export type GovernanceSeverity = 'ADVERTENCIA' | 'CRITICA';

/** Governance condition that produced the alert. */
export type GovernanceEventType = 'CURSO_SIN_CALIBRACION' | 'DESVIO_RECALIBRACION';

/** Role the alert was addressed to. */
export type GovernanceRecipientType = 'DOCENTE' | 'ADMIN';

/** Calibration status of a course, as projected from the calibration engine. */
export type CalibrationStatus = 'NO_CALIBRADA' | 'EN_PROCESO' | 'APROBADA';

/** Projected lifecycle status of a course. */
export type ProjectedCourseStatus = 'DRAFT' | 'ACTIVE' | 'CLOSED';

/**
 * One AI-governance alert as exposed by
 * `GET /api/notifications/ia-governance/alerts`.
 */
export interface IaGovernanceAlert {
  /** Alert identifier. */
  id: string;
  /** Docente titular or admin the alert was addressed to. */
  recipientId: string;
  /** Role the alert was addressed to. */
  recipientType: GovernanceRecipientType;
  /** Governance condition that produced the alert. */
  eventType: GovernanceEventType;
  /** Affected course. */
  courseId: string;
  /** Reported deviation percentage; null for preventive alerts. */
  deviationMetric: number | null;
  /** Severity, rendered as a badge. */
  severity: GovernanceSeverity;
  /** Deep link to the calibration console of the affected course. */
  targetUrl: string;
  /** Moment the condition was detected, ISO-8601 in UTC. */
  eventDate: string;
  /** Whether the recipient already opened the alert. */
  read: boolean;
  /** Moment the alert was read; null while unread. */
  readAt: string | null;
  /** Creation timestamp. */
  createdAt: string;
}

/**
 * Paginated envelope of the alerts endpoint. Mirrors the shape the bell
 * endpoints already use, so the frontend consumes a single contract.
 */
export interface IaGovernanceAlertsResponse {
  /** Alerts in the page. */
  items: IaGovernanceAlert[];
  /** Zero-based page index. */
  page: number;
  /** Page size. */
  size: number;
  /** Total number of alerts visible to the caller. */
  total: number;
  /** Total number of pages. */
  totalPages: number;
  /** Whether another page follows. */
  hasNext: boolean;
}

/**
 * Query accepted by the alerts endpoint. The course filter is honoured only
 * for admins: a docente always sees exactly the alerts addressed to them.
 */
export interface GovernanceAlertsQuery {
  /** Zero-based page index. */
  page: number;
  /** Page size. */
  size: number;
  /** Optional course filter, admins only. */
  courseId: string | null;
}

/**
 * Projected calibration state of a course, as exposed by
 * `GET /api/notifications/admin/courses/{courseId}/calibration-status`.
 */
export interface CourseCalibration {
  /** Affected course. */
  courseId: string;
  /** Calibration status. */
  status: CalibrationStatus;
  /** Last measured deviation percentage; null when never measured. */
  lastDeviationScore: number | null;
  /** Moment the calibration was approved; null while unapproved. */
  approvedAt: string | null;
  /** Docente that approved the calibration; null while unapproved. */
  approvedByDocenteId: string | null;
  /** Projected course lifecycle status. */
  courseStatus: ProjectedCourseStatus;
  /** Projected start date. */
  startsAt: string | null;
  /** Docente titular of the course. */
  titularDocenteId: string | null;
  /** Last projection refresh. */
  updatedAt: string;
}
