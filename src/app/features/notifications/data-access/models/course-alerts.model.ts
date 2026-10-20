/**
 * Course inactivity and performance alert rule configured by a professor.
 */
export interface CourseAlertRuleView {
  readonly id: string;
  readonly course_id: string;
  readonly rule_type: string; // e.g. "INACTIVITY"
  readonly threshold_days: number;
  readonly threshold_percent: number;
  readonly enabled: boolean;
  readonly notify_channels: string; // e.g. "IN_APP,TELEGRAM"
  readonly updated_at: string;
  readonly updated_by: string;
}

/**
 * Request payload to create or update a course alert rule.
 */
export interface UpsertCourseAlertRuleRequest {
  readonly rule_type: string;
  readonly threshold_days: number;
  readonly threshold_percent: number;
  readonly enabled: boolean;
  readonly notify_channels?: string;
}
