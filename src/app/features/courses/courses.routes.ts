import { inject } from '@angular/core';
import { Routes } from '@angular/router';

import { permissionGuard } from '../../core/guards/permission.guard';
import { I18nPort } from '../../core/i18n';

import { cohortMembershipGuard } from './data-access/cohort-membership.guard';
import { cohortProfessorGuard } from './data-access/cohort-professor.guard';
import { cohortStudentGuard } from './data-access/cohort-student.guard';
import { pendingSurveyGuard } from './data-access/pending-survey.guard';
import { redirectChatGuard } from '../chat/data-access/redirect-chat.guard';
import { CohortGeneralPageComponent } from './pages/cohort-general-page/cohort-general-page.component';
import { CohortLayoutPageComponent } from './pages/cohort-layout-page/cohort-layout-page.component';
import { CourseListPageComponent } from './pages/course-list-page/course-list-page.component';
import { pendingCorrectionsGuard } from '../course-calibration/data-access/pending-corrections.guard';
import { provideRoadmapEditor } from '../roadmap/embeds';
import { unsavedChangesGuard } from '../challenges/data-access/unsaved-changes.guard';

/**
 * Routes for the courses feature.
 */
export const COURSES_ROUTES: Routes = [
  { path: '', component: CourseListPageComponent },
  {
    path: 'access-denied',
    loadComponent: () =>
      import('./pages/access-denied-page/access-denied-page.component').then(
        m => m.AccessDeniedPageComponent,
      ),
  },
  { path: 'import', redirectTo: '' },
  {
    path: ':courseId/trades/:tradeItemId',
    loadComponent: () =>
      import('../marketplace/pages/offer-detail-page/offer-detail-page.component').then(
        m => m.OfferDetailPageComponent,
      ),
  },
  {
    path: ':cohortId/chat',
    canActivate: [redirectChatGuard, pendingSurveyGuard],
    children: [],
  },
  {
    path: ':cohortId/community',
    loadChildren: () => import('../community/community.routes').then(m => m.COMMUNITY_ROUTES),
  },
  {
    path: 'surveys',
    loadComponent: () =>
      import('./pages/survey-list-page/survey-list-page.component').then(
        m => m.SurveyListPageComponent,
      ),
    data: {
      title: 'surveys.list.title',
    },
  },
  {
    path: ':cohortId/survey',
    canActivate: [cohortMembershipGuard],
    loadComponent: () =>
      import('./pages/survey-respond-page/survey-respond-page.component').then(
        m => m.SurveyRespondPageComponent,
      ),
    data: {
      title: 'surveys.respond.title',
    },
  },
  {
    path: ':cohortId',
    component: CohortLayoutPageComponent,
    canActivate: [cohortMembershipGuard, pendingSurveyGuard],
    canActivateChild: [pendingSurveyGuard],
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'general' },
      {
        path: 'general/sections/:sectionId/settings',
        canActivate: [cohortProfessorGuard],
        loadComponent: () =>
          import('./pages/section-settings-page/section-settings-page.component').then(
            m => m.SectionSettingsPageComponent,
          ),
      },
      // The course content also edits the roadmap nodes of each section: one roadmap store per page.
      { path: 'general', component: CohortGeneralPageComponent, providers: provideRoadmapEditor() },
      { path: 'sections', pathMatch: 'full', redirectTo: 'general' },
      {
        path: 'my-attempts',
        title: () => inject(I18nPort).t('courses.nav.myAttempts'),
        canActivate: [cohortStudentGuard],
        loadComponent: () =>
          import('./pages/cohort-attempts-page/cohort-attempts-page.component').then(
            m => m.CohortAttemptsPageComponent,
          ),
      },
      {
        path: 'sections/:sectionId',
        loadComponent: () =>
          import('./pages/cohort-section-detail-page/cohort-section-detail-page.component').then(
            m => m.CohortSectionDetailPageComponent,
          ),
        // Same section container as `general`: it lists the unit's challenges from the roadmap store.
        providers: provideRoadmapEditor(),
      },
      {
        path: 'participants',
        canActivate: [cohortProfessorGuard],
        loadComponent: () =>
          import('./pages/cohort-participants-page/cohort-participants-page.component').then(
            m => m.CohortParticipantsPageComponent,
          ),
        data: {
          title: 'courses.routes.participants.title',
          description: 'courses.routes.participants.description',
        },
      },
      {
        path: 'roster',
        redirectTo: 'participants',
        pathMatch: 'full',
      },
      {
        path: 'import',
        redirectTo: 'participants',
        pathMatch: 'full',
      },
      {
        path: 'invitations',
        canActivate: [cohortProfessorGuard],
        loadComponent: () =>
          import('./pages/cohort-invitations-page/cohort-invitations-page.component').then(
            m => m.CohortInvitationsPageComponent,
          ),
        data: {
          title: 'courses.routes.invitations.title',
          description: 'courses.routes.invitations.description',
        },
      },
      {
        path: 'pending-requests',
        redirectTo: 'participants',
        pathMatch: 'full',
      },
      {
        path: 'attendance',
        canActivate: [cohortProfessorGuard],
        loadComponent: () =>
          import('./pages/attendance/attendance-layout-page/attendance-layout-page.component').then(
            m => m.AttendanceLayoutPageComponent,
          ),
        data: {
          title: 'courses.routes.attendance.title',
          description: 'courses.routes.attendance.description',
        },
        children: [
          {
            path: '',
            pathMatch: 'full',
            loadComponent: () =>
              import('./pages/attendance/attendance-start-page/attendance-start-page.component').then(
                m => m.AttendanceStartPageComponent,
              ),
          },
          {
            path: 'manual',
            loadComponent: () =>
              import('./pages/attendance/attendance-manual-page/attendance-manual-page.component').then(
                m => m.AttendanceManualPageComponent,
              ),
          },
          {
            path: 'qr/:classId',
            loadComponent: () =>
              import('./pages/attendance/attendance-qr-page/attendance-qr-page.component').then(
                m => m.AttendanceQrPageComponent,
              ),
          },
          {
            path: 'history',
            loadComponent: () =>
              import('./pages/attendance/attendance-history-page/attendance-history-page.component').then(
                m => m.AttendanceHistoryPageComponent,
              ),
          },
          {
            path: 'settings',
            loadComponent: () =>
              import('./pages/attendance/attendance-settings-page/attendance-settings-page.component').then(
                m => m.AttendanceSettingsPageComponent,
              ),
          },
          {
            path: 'ranking',
            loadComponent: () =>
              import('./pages/attendance/attendance-ranking-page/attendance-ranking-page.component').then(
                m => m.AttendanceRankingPageComponent,
              ),
          },
        ],
      },
      {
        path: 'my-attendance',
        canActivate: [cohortStudentGuard],
        loadComponent: () =>
          import('./pages/attendance/attendance-student-layout-page/attendance-student-layout-page.component').then(
            m => m.AttendanceStudentLayoutPageComponent,
          ),
        data: {
          title: 'courses.routes.attendance.title',
          description: 'courses.routes.attendance.description',
        },
        children: [
          {
            path: '',
            pathMatch: 'full',
            loadComponent: () =>
              import('./pages/attendance/attendance-student-page/attendance-student-page.component').then(
                m => m.AttendanceStudentPageComponent,
              ),
          },
          {
            path: 'ranking',
            loadComponent: () =>
              import('./pages/attendance/attendance-ranking-page/attendance-ranking-page.component').then(
                m => m.AttendanceRankingPageComponent,
              ),
          },
        ],
      },
      {
        path: 'grades',
        canActivate: [cohortProfessorGuard],
        loadComponent: () =>
          import('./pages/cohort-grades-page/cohort-grades-page.component').then(
            m => m.CohortGradesPageComponent,
          ),
        data: {
          title: 'courses.routes.grades.title',
          description: 'courses.routes.grades.description',
        },
      },
      {
        // TEMPORARY, while the challenges screen is retired: the professor's manual correction
        // queue, reached from the gradebook and kept inside the course shell.
        path: 'grades/corrections',
        canMatch: [permissionGuard('authorChallenges')],
        canActivate: [cohortProfessorGuard],
        loadComponent: () =>
          import('../challenges/theoretical-challenges/pages/manual-correction-page/manual-correction-page.component').then(
            m => m.ManualCorrectionPageComponent,
          ),
        data: {
          showTheoryNav: false,
          title: 'courses.routes.gradesCorrections.title',
          description: 'courses.routes.gradesCorrections.description',
        },
      },
      {
        // HU111: the professor's question bank of this course, with its editor, inside the course shell.
        path: 'question-bank',
        canMatch: [permissionGuard('authorChallenges')],
        canActivate: [cohortProfessorGuard],
        children: [
          {
            path: '',
            pathMatch: 'full',
            title: () => inject(I18nPort).t('theoryBankUi.title'),
            loadComponent: () =>
              import('../challenges/theoretical-challenges/pages/theory-bank-page/theory-bank-page.component').then(
                m => m.TheoryBankPageComponent,
              ),
          },
          {
            path: 'questions/new',
            canDeactivate: [unsavedChangesGuard],
            title: () => inject(I18nPort).t('theoryBankUi.editor.newTitle'),
            loadComponent: () =>
              import('../challenges/theoretical-challenges/pages/question-editor-page/question-editor-page.component').then(
                m => m.QuestionEditorPageComponent,
              ),
          },
          {
            path: 'questions/:itemId/edit',
            canDeactivate: [unsavedChangesGuard],
            title: () => inject(I18nPort).t('theoryBankUi.editor.editTitle'),
            loadComponent: () =>
              import('../challenges/theoretical-challenges/pages/question-editor-page/question-editor-page.component').then(
                m => m.QuestionEditorPageComponent,
              ),
          },
        ],
      },
      {
        path: 'groups',
        canActivate: [cohortProfessorGuard],
        loadComponent: () =>
          import('./pages/cohort-groups-page/cohort-groups-page.component').then(
            m => m.CohortGroupsPageComponent,
          ),
        data: {
          title: 'courses.routes.groups.title',
          description: 'courses.routes.groups.description',
        },
      },
      {
        path: 'settings/calibration',
        canActivate: [cohortProfessorGuard],
        loadComponent: () =>
          import('../course-calibration/pages/course-calibration-page/course-calibration-page.component').then(
            m => m.CourseCalibrationPageComponent,
          ),
        data: {
          title: 'courses.routes.calibration.title',
          description: 'courses.routes.calibration.description',
        },
      },
      {
        path: 'settings/calibration/history',
        canActivate: [cohortProfessorGuard],
        loadComponent: () =>
          import('../course-calibration/pages/calibration-history-page/calibration-history-page.component').then(
            m => m.CalibrationHistoryPageComponent,
          ),
        data: {
          title: 'courses.routes.calibrationHistory.title',
          description: 'courses.routes.calibrationHistory.description',
        },
      },
      {
        path: 'settings/calibration/assignments',
        canActivate: [cohortProfessorGuard],
        loadComponent: () =>
          import('../course-calibration/pages/calibration-assignments-page/calibration-assignments-page.component').then(
            m => m.CalibrationAssignmentsPageComponent,
          ),
        data: {
          title: 'courses.routes.calibrationAssignments.title',
          description: 'courses.routes.calibrationAssignments.description',
        },
      },
      {
        path: 'settings/calibration/skills',
        canActivate: [cohortProfessorGuard],
        loadComponent: () =>
          import('../course-calibration/pages/skill-catalog-page/skill-catalog-page.component').then(
            m => m.SkillCatalogPageComponent,
          ),
        data: {
          title: 'courses.routes.calibrationSkills.title',
          description: 'courses.routes.calibrationSkills.description',
        },
      },
      {
        path: 'settings/calibration/presets',
        canActivate: [cohortProfessorGuard],
        loadComponent: () =>
          import('../course-calibration/pages/presets-page/presets-page.component').then(
            m => m.PresetsPageComponent,
          ),
        data: {
          title: 'courses.routes.calibrationPresets.title',
          description: 'courses.routes.calibrationPresets.description',
        },
      },
      {
        path: 'settings/calibration/rubric-packs',
        canActivate: [cohortProfessorGuard],
        loadComponent: () =>
          import('../course-calibration/pages/rubric-packs-page/rubric-packs-page.component').then(
            m => m.RubricPacksPageComponent,
          ),
        data: {
          title: 'courses.routes.calibrationPacks.title',
          description: 'courses.routes.calibrationPacks.description',
        },
      },
      {
        path: 'settings/calibration/rubric-packs/:versionId',
        canActivate: [cohortProfessorGuard],
        loadComponent: () =>
          import('../course-calibration/pages/rubric-pack-editor-page/rubric-pack-editor-page.component').then(
            m => m.RubricPackEditorPageComponent,
          ),
        data: {
          title: 'courses.routes.calibrationPack.title',
          description: 'courses.routes.calibrationPack.description',
        },
      },
      {
        path: 'settings/calibration/shadow-runs',
        canActivate: [cohortProfessorGuard],
        loadComponent: () =>
          import('../course-calibration/pages/shadow-runs-page/shadow-runs-page.component').then(
            m => m.ShadowRunsPageComponent,
          ),
        data: {
          title: 'courses.routes.calibrationShadow.title',
          description: 'courses.routes.calibrationShadow.description',
        },
      },
      {
        path: 'settings/calibration/new',
        canActivate: [cohortProfessorGuard],
        loadComponent: () =>
          import('../course-calibration/pages/calibration-wizard-page/calibration-wizard-page.component').then(
            m => m.CalibrationWizardPageComponent,
          ),
        data: {
          title: 'courses.routes.calibrationWizard.title',
          description: 'courses.routes.calibrationWizard.description',
        },
      },
      {
        path: 'settings/calibration/runs/:runId',
        canActivate: [cohortProfessorGuard],
        canDeactivate: [pendingCorrectionsGuard],
        loadComponent: () =>
          import('../course-calibration/pages/calibration-run-page/calibration-run-page.component').then(
            m => m.CalibrationRunPageComponent,
          ),
        data: {
          title: 'courses.routes.calibrationRun.title',
          description: 'courses.routes.calibrationRun.description',
        },
      },
      {
        path: 'settings/calibration/rubrics/:versionId',
        canActivate: [cohortProfessorGuard],
        loadComponent: () =>
          import('../course-calibration/pages/rubric-editor-page/rubric-editor-page.component').then(
            m => m.RubricEditorPageComponent,
          ),
        data: {
          title: 'courses.routes.calibrationRubric.title',
          description: 'courses.routes.calibrationRubric.description',
        },
      },
      {
        path: 'settings/calibration/golden-sets/:versionId',
        canActivate: [cohortProfessorGuard],
        loadComponent: () =>
          import('../course-calibration/pages/golden-set-editor-page/golden-set-editor-page.component').then(
            m => m.GoldenSetEditorPageComponent,
          ),
        data: {
          title: 'courses.routes.calibrationGoldenSet.title',
          description: 'courses.routes.calibrationGoldenSet.description',
        },
      },
      {
        path: 'settings/calibration/golden-sets/:versionId/cases/:caseId',
        canActivate: [cohortProfessorGuard],
        loadComponent: () =>
          import('../course-calibration/pages/golden-set-case-page/golden-set-case-page.component').then(
            m => m.GoldenSetCasePageComponent,
          ),
        data: {
          title: 'courses.routes.calibrationCase.title',
          description: 'courses.routes.calibrationCase.description',
        },
      },
      {
        path: 'settings/ai',
        canActivate: [cohortProfessorGuard],
        loadComponent: () =>
          import('./pages/cohort-ai-settings-page/cohort-ai-settings-page.component').then(
            m => m.CohortAiSettingsPageComponent,
          ),
        data: {
          title: 'courses.routes.aiSettings.title',
          description: 'courses.routes.aiSettings.description',
        },
      },
      {
        path: 'settings',
        canActivate: [cohortProfessorGuard],
        loadComponent: () =>
          import('./pages/cohort-settings-page/cohort-settings-page.component').then(
            m => m.CohortSettingsPageComponent,
          ),
      },
      {
        path: 'survey',
        loadComponent: () =>
          import('./pages/survey-respond-page/survey-respond-page.component').then(
            m => m.SurveyRespondPageComponent,
          ),
      },
    ],
  },
];
