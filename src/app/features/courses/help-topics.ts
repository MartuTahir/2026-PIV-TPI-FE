import type { HelpTopic } from '../../core/ui/help-hint/help-hint.models';

/** Concepts of the Courses screens that have a help beside their heading. */
export type CoursesHelpTopicId =
  | 'restrictions'
  | 'conditions'
  | 'importMetrics'
  | 'skippedRows'
  | 'cohortStatus'
  | 'sectionVisibility'
  | 'lockedSections'
  | 'participants'
  | 'invitationCode'
  | 'groups'
  | 'enrollment'
  | 'invitations'
  | 'archiveCohort'
  | 'attendancePercent'
  | 'attendanceStatuses'
  | 'absenceAlert'
  | 'attendanceRanking'
  | 'qrAttendance'
  | 'suspicionAlerts';

/**
 * Help of each concept of the Courses screens: the course header, its tabs (General, Participants,
 * Groups, Attendance and Settings), the access restrictions of a section and the result of a roster
 * CSV import. The texts live in the `courses.help.*` dictionaries. The evidence behind each text is
 * in `help-sources.ts`, which only the spec reads, so it does not travel in the bundle.
 */
export const COURSES_HELP_TOPICS: Readonly<Record<CoursesHelpTopicId, HelpTopic>> = {
  restrictions: {
    id: 'restrictions',
    titleKey: 'courses.help.restrictions.title',
    stepKeys: [
      'courses.help.restrictions.step1',
      'courses.help.restrictions.step2',
      'courses.help.restrictions.step3',
    ],
  },
  conditions: {
    id: 'conditions',
    titleKey: 'courses.help.conditions.title',
    stepKeys: [
      'courses.help.conditions.step1',
      'courses.help.conditions.step2',
      'courses.help.conditions.step3',
    ],
  },
  importMetrics: {
    id: 'importMetrics',
    titleKey: 'courses.help.importMetrics.title',
    stepKeys: ['courses.help.importMetrics.step1', 'courses.help.importMetrics.step2'],
  },
  skippedRows: {
    id: 'skippedRows',
    titleKey: 'courses.help.skippedRows.title',
    stepKeys: [
      'courses.help.skippedRows.step1',
      'courses.help.skippedRows.step2',
      'courses.help.skippedRows.step3',
    ],
  },
  cohortStatus: {
    id: 'cohortStatus',
    titleKey: 'courses.help.cohortStatus.title',
    stepKeys: [
      'courses.help.cohortStatus.step1',
      'courses.help.cohortStatus.step2',
      'courses.help.cohortStatus.step3',
    ],
  },
  sectionVisibility: {
    id: 'sectionVisibility',
    titleKey: 'courses.help.sectionVisibility.title',
    stepKeys: [
      'courses.help.sectionVisibility.step1',
      'courses.help.sectionVisibility.step2',
      'courses.help.sectionVisibility.step3',
    ],
  },
  lockedSections: {
    id: 'lockedSections',
    titleKey: 'courses.help.lockedSections.title',
    stepKeys: [
      'courses.help.lockedSections.step1',
      'courses.help.lockedSections.step2',
      'courses.help.lockedSections.step3',
    ],
  },
  participants: {
    id: 'participants',
    titleKey: 'courses.help.participants.title',
    stepKeys: [
      'courses.help.participants.step1',
      'courses.help.participants.step2',
      'courses.help.participants.step3',
    ],
  },
  invitationCode: {
    id: 'invitationCode',
    titleKey: 'courses.help.invitationCode.title',
    stepKeys: [
      'courses.help.invitationCode.step1',
      'courses.help.invitationCode.step2',
      'courses.help.invitationCode.step3',
    ],
  },
  groups: {
    id: 'groups',
    titleKey: 'courses.help.groups.title',
    stepKeys: [
      'courses.help.groups.step1',
      'courses.help.groups.step2',
      'courses.help.groups.step3',
    ],
  },
  enrollment: {
    id: 'enrollment',
    titleKey: 'courses.help.enrollment.title',
    stepKeys: [
      'courses.help.enrollment.step1',
      'courses.help.enrollment.step2',
      'courses.help.enrollment.step3',
    ],
  },
  invitations: {
    id: 'invitations',
    titleKey: 'courses.help.invitations.title',
    stepKeys: ['courses.help.invitations.step1', 'courses.help.invitations.step2'],
  },
  archiveCohort: {
    id: 'archiveCohort',
    titleKey: 'courses.help.archiveCohort.title',
    stepKeys: [
      'courses.help.archiveCohort.step1',
      'courses.help.archiveCohort.step2',
      'courses.help.archiveCohort.step3',
    ],
  },
  attendancePercent: {
    id: 'attendancePercent',
    titleKey: 'courses.help.attendancePercent.title',
    stepKeys: ['courses.help.attendancePercent.step1', 'courses.help.attendancePercent.step2'],
  },
  attendanceStatuses: {
    id: 'attendanceStatuses',
    titleKey: 'courses.help.attendanceStatuses.title',
    stepKeys: [
      'courses.help.attendanceStatuses.step1',
      'courses.help.attendanceStatuses.step2',
      'courses.help.attendanceStatuses.step3',
    ],
  },
  absenceAlert: {
    id: 'absenceAlert',
    titleKey: 'courses.help.absenceAlert.title',
    stepKeys: [
      'courses.help.absenceAlert.step1',
      'courses.help.absenceAlert.step2',
      'courses.help.absenceAlert.step3',
    ],
  },
  attendanceRanking: {
    id: 'attendanceRanking',
    titleKey: 'courses.help.attendanceRanking.title',
    stepKeys: [
      'courses.help.attendanceRanking.step1',
      'courses.help.attendanceRanking.step2',
      'courses.help.attendanceRanking.step3',
    ],
  },
  qrAttendance: {
    id: 'qrAttendance',
    titleKey: 'courses.help.qrAttendance.title',
    stepKeys: [
      'courses.help.qrAttendance.step1',
      'courses.help.qrAttendance.step2',
      'courses.help.qrAttendance.step3',
    ],
  },
  suspicionAlerts: {
    id: 'suspicionAlerts',
    titleKey: 'courses.help.suspicionAlerts.title',
    stepKeys: [
      'courses.help.suspicionAlerts.step1',
      'courses.help.suspicionAlerts.step2',
      'courses.help.suspicionAlerts.step3',
    ],
  },
};
