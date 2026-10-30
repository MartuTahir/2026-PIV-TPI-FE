import type { HelpTopic } from '../../../../core/ui/help-hint/help-hint.models';

/**
 * Help topics for the Admin Dashboard Home overview:
 * - academicRisk: How students are evaluated and grouped by academic risk.
 * - attentionQueue: Immediate alerts and actions requiring backoffice intervention.
 * - recentChanges: Summary of recent configuration and audit events.
 * - courseSatisfaction: Student CSAT feedback and course perception.
 * - dataFreshness: Ingestion status and microservice event freshness.
 */
export const ADMIN_DASHBOARD_HELP_TOPICS: Readonly<
  Record<
    'academicRisk' | 'attentionQueue' | 'recentChanges' | 'courseSatisfaction' | 'dataFreshness',
    HelpTopic
  >
> = {
  academicRisk: {
    id: 'academicRisk',
    titleKey: 'admin.backoffice.home.help.academicRisk.title',
    stepKeys: [
      'admin.backoffice.home.help.academicRisk.step1',
      'admin.backoffice.home.help.academicRisk.step2',
      'admin.backoffice.home.help.academicRisk.step3',
    ],
  },
  attentionQueue: {
    id: 'attentionQueue',
    titleKey: 'admin.backoffice.home.help.attentionQueue.title',
    stepKeys: [
      'admin.backoffice.home.help.attentionQueue.step1',
      'admin.backoffice.home.help.attentionQueue.step2',
      'admin.backoffice.home.help.attentionQueue.step3',
    ],
  },
  recentChanges: {
    id: 'recentChanges',
    titleKey: 'admin.backoffice.home.help.recentChanges.title',
    stepKeys: [
      'admin.backoffice.home.help.recentChanges.step1',
      'admin.backoffice.home.help.recentChanges.step2',
      'admin.backoffice.home.help.recentChanges.step3',
    ],
  },
  courseSatisfaction: {
    id: 'courseSatisfaction',
    titleKey: 'admin.backoffice.home.help.courseSatisfaction.title',
    stepKeys: [
      'admin.backoffice.home.help.courseSatisfaction.step1',
      'admin.backoffice.home.help.courseSatisfaction.step2',
      'admin.backoffice.home.help.courseSatisfaction.step3',
    ],
  },
  dataFreshness: {
    id: 'dataFreshness',
    titleKey: 'admin.backoffice.home.help.dataFreshness.title',
    stepKeys: [
      'admin.backoffice.home.help.dataFreshness.step1',
      'admin.backoffice.home.help.dataFreshness.step2',
      'admin.backoffice.home.help.dataFreshness.step3',
    ],
  },
};
