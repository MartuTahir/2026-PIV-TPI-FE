/** Color of an attendance status, as the backend names it. */
export type AttendanceStatusColor =
  'GREEN' | 'RED' | 'AMBER' | 'ORANGE' | 'BLUE' | 'VIOLET' | 'GRAY';

/** How the professor marks the manual list. */
export type AttendanceEntryMode = 'KEYS' | 'CHECKS';

/** How the absence alert threshold is read. */
export type AbsenceThresholdType = 'COUNT' | 'PERCENT';

/** How a class takes attendance. */
export type AttendanceMethod = 'MANUAL' | 'QR';

/** Whether a class is open. */
export type AttendanceClassStatus = 'OPEN' | 'CLOSED';

/** Colors offered when creating or editing a status. */
export const ATTENDANCE_STATUS_COLORS: readonly AttendanceStatusColor[] = [
  'GREEN',
  'RED',
  'AMBER',
  'ORANGE',
  'BLUE',
  'VIOLET',
  'GRAY',
];

/** Longest optional label of a class. */
export const MAX_ATTENDANCE_LABEL_LENGTH = 30;

/** Fewest and most seconds a QR code can live before it rotates. */
export const MIN_QR_STEP_SECONDS = 3;
export const MAX_QR_STEP_SECONDS = 30;

/** From this many seconds on, a QR code lives long enough to be shared easily. */
export const SHAREABLE_QR_STEP_SECONDS = 10;

/** A cohort holds at most this many statuses, the two system ones included. */
export const MAX_ATTENDANCE_STATUSES = 6;

/** Keys that already have a meaning in the manual list and cannot move to the next student. */
export const RESERVED_NEXT_STUDENT_KEYS: readonly string[] = [
  'Backspace',
  'Delete',
  'Tab',
  'Escape',
  'ArrowUp',
  'ArrowLeft',
  'ArrowRight',
  'Shift',
  'Control',
  'Alt',
  'Meta',
  'AltGraph',
  'CapsLock',
  'Fn',
  'FnLock',
  'Hyper',
  'Super',
  'Symbol',
  'SymbolLock',
  'NumLock',
  'ScrollLock',
];

/** Default key that moves to the next student. */
export const DEFAULT_NEXT_STUDENT_KEY = 'ArrowDown';

/** Status template the settings screen suggests when adding a state. */
export interface AttendanceStatusSuggestion {
  /** i18n key of the status name. */
  nameKey: string;
  letter: string;
  color: AttendanceStatusColor;
  value: number;
}

/** Suggested custom statuses. */
export const ATTENDANCE_STATUS_SUGGESTIONS: readonly AttendanceStatusSuggestion[] = [
  {
    nameKey: 'courses.attendance.settings.suggestions.late',
    letter: 'T',
    color: 'AMBER',
    value: 0.5,
  },
  {
    nameKey: 'courses.attendance.settings.suggestions.leftEarly',
    letter: 'S',
    color: 'ORANGE',
    value: 0.5,
  },
];

/** Configurable attendance state of a cohort. */
export interface AttendanceStatus {
  id: string;
  code: string;
  name: string;
  letter: string;
  color: AttendanceStatusColor;
  /** How much the status counts as attendance, from 0 (absence) to 1 (full). */
  value: number;
  systemDefined: boolean;
  active: boolean;
  sortOrder: number;
}

/** Severity of a suspicion alert. */
export type AttendanceAlertLevel = 'HIGH' | 'MEDIUM' | 'LOW';

/** Kind of suspicion alert. */
export type AttendanceAlertType =
  | 'SHARED_DEVICE'
  | 'OTHER_STUDENT_DEVICE'
  | 'POSSIBLE_INCOGNITO'
  | 'NEW_DEVICE'
  | 'NETWORK_CHANGED'
  | 'EXTERNAL_NETWORK';

/** Alert types in the order the settings screen lists them. */
export const ATTENDANCE_ALERT_TYPES: readonly AttendanceAlertType[] = [
  'SHARED_DEVICE',
  'OTHER_STUDENT_DEVICE',
  'POSSIBLE_INCOGNITO',
  'NEW_DEVICE',
  'NETWORK_CHANGED',
  'EXTERNAL_NETWORK',
];

/** Levels offered for an alert type. */
export const ATTENDANCE_ALERT_LEVELS: readonly AttendanceAlertLevel[] = ['HIGH', 'MEDIUM', 'LOW'];

/** Level and visibility the cohort gives to one type of alert. */
export interface AttendanceAlertRule {
  type: AttendanceAlertType;
  level: AttendanceAlertLevel;
  visible: boolean;
}

/** Level each alert type has until the professor changes it. */
export const DEFAULT_ALERT_RULES: readonly AttendanceAlertRule[] = [
  { type: 'SHARED_DEVICE', level: 'HIGH', visible: true },
  { type: 'OTHER_STUDENT_DEVICE', level: 'HIGH', visible: true },
  { type: 'POSSIBLE_INCOGNITO', level: 'MEDIUM', visible: true },
  { type: 'NEW_DEVICE', level: 'MEDIUM', visible: true },
  { type: 'NETWORK_CHANGED', level: 'MEDIUM', visible: true },
  { type: 'EXTERNAL_NETWORK', level: 'LOW', visible: true },
];

/** Default seconds a QR code lives. */
export const DEFAULT_QR_STEP_SECONDS = 4;

/** Attendance settings of a cohort together with its statuses. */
export interface AttendanceSettings {
  entryMode: AttendanceEntryMode;
  nextStudentKey: string;
  alertHighVisible: boolean;
  alertMediumVisible: boolean;
  alertLowVisible: boolean;
  absenceThresholdType: AbsenceThresholdType;
  absenceThresholdCount: number;
  absenceThresholdPercent: number;
  /** Seconds each QR code lives before it rotates. */
  qrStepSeconds: number;
  alertRules: AttendanceAlertRule[];
  statuses: AttendanceStatus[];
}

/** Body of the settings update: the settings without the statuses. */
export type UpdateAttendanceSettingsRequest = Omit<AttendanceSettings, 'statuses'>;

/** Body used to add a custom status. */
export interface CreateAttendanceStatusRequest {
  name: string;
  letter: string;
  color: AttendanceStatusColor;
  value: number;
}

/** Body used to change a status; absent members stay as they are. */
export type UpdateAttendanceStatusRequest = Partial<CreateAttendanceStatusRequest> & {
  active?: boolean;
};

/** One class of a cohort. */
export interface AttendanceClass {
  id: string;
  courseCohortId: string;
  /** ISO date, `YYYY-MM-DD`. */
  classDate: string;
  label?: string | null;
  method: AttendanceMethod;
  status: AttendanceClassStatus;
}

/** Body used to create a class. */
export interface CreateAttendanceClassRequest {
  classDate?: string;
  method: AttendanceMethod;
  label?: string;
}

/** A student of the attendance roster with the status they have in one class. */
export interface AttendanceRosterStudent {
  studentId: string;
  fullName?: string | null;
  email?: string | null;
  /** Null or absent when the student is unmarked. */
  statusId?: string | null;
}

/** A class with its roster. */
export interface AttendanceClassDetail extends AttendanceClass {
  students: AttendanceRosterStudent[];
}

/** One mark to save. */
export interface AttendanceRecordInput {
  studentId: string;
  statusId: string;
}

/** One row of the history matrix. */
export interface AttendanceHistoryStudent {
  studentId: string;
  fullName?: string | null;
  email?: string | null;
  /** Status id per class id; unmarked classes have no entry. */
  statusByClass: Record<string, string>;
  absences: number;
  attendancePercent?: number | null;
  flagged: boolean;
}

/** Totals of the history. */
export interface AttendanceHistorySummary {
  classesGiven: number;
  averageAttendancePercent?: number | null;
  flaggedCount: number;
}

/** Students by classes matrix with the absence metrics. */
export interface AttendanceHistory {
  classes: AttendanceClass[];
  students: AttendanceHistoryStudent[];
  summary: AttendanceHistorySummary;
}

/** Display name of a student: the full name, else the email, else an empty string. */
export function attendanceStudentName(
  student: Pick<AttendanceRosterStudent, 'fullName' | 'email'>,
): string {
  const name = student.fullName?.trim();
  if (name) {
    return name;
  }
  return student.email?.trim() ?? '';
}

/** Network a student confirmed from, compared with the professor. */
export type AttendanceNetworkZone = 'CAMPUS' | 'EXTERNAL' | 'UNKNOWN';

/** What the professor decides about an alert. */
export type AttendanceResolveAction = 'CONFIRM_PRESENT' | 'SET_ABSENT';

/** Suspicion signal raised when a student confirms; it never blocks attendance. */
export interface AttendanceAlert {
  id: string;
  type: AttendanceAlertType;
  level: AttendanceAlertLevel;
  networkZone: AttendanceNetworkZone;
  studentId: string;
  relatedStudentId?: string | null;
  createdDatetime: string;
}

/** A record of a QR class as the live panel sees it. */
export interface AttendanceLiveRecord {
  studentId: string;
  statusId: string;
}

/** Live state of a QR class. */
export interface AttendanceLive {
  present: number;
  total: number;
  classStatus: AttendanceClassStatus;
  records: AttendanceLiveRecord[];
  alerts: AttendanceAlert[];
  hiddenAlertsCount: number;
}

/** Current QR token and the seconds before it rotates. */
export interface AttendanceQrToken {
  token: string;
  expiresInSeconds: number;
}

/** Class a student scanned, and whether they are already registered in it. */
export interface AttendanceClaim {
  classId: string;
  classDate: string;
  label?: string | null;
  registered: boolean;
}

/** Seconds between two polls of the live panel. */
export const ATTENDANCE_LIVE_POLL_SECONDS = 3;
