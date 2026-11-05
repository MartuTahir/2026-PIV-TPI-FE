import { inject } from '@angular/core';
import { ActivatedRouteSnapshot, Routes, Router, UrlTree } from '@angular/router';

import { I18nPort } from '../../../core/i18n';
import { unsavedChangesGuard } from '../../../core/guards/unsaved-changes.guard';
import { GENERATOR_ENABLED } from './generator-flag';
import { Role } from '../../../core/models/auth.model';
import { permissionGuard } from '../../../core/guards/permission.guard';
import { TokenStoreService } from '../../../core/services/token-store.service';

import { cohortProfessorGuard } from '../../courses/data-access/cohort-professor.guard';
import { COHORT_PARAM, GENERATOR_COURSE_PARAM, generatorUrl } from './data-access/course-bank';

/**
 * Lets in only the given platform role. It reads the session claims
 * (`PROFESSOR`, `STUDENT`), not `AuthService.roles()`, which holds the legacy
 * names (`teacher`, `student`) and never matches.
 */
export const localRoleGuard =
  (requiredRole: Role): (() => true | UrlTree) =>
  () =>
    inject(TokenStoreService).hasAnyRole([requiredRole]) ||
    inject(Router).createUrlTree(['/dashboard']);

/**
 * The AI generator (HU85) and the review of its drafts (HU86/HU87) are mounted only
 * when `GENERATOR_ENABLED` (on since HU120). Turned off, their pages and services stay in
 * the code: they are only left out of the routes, not deleted.
 */
export const GENERATOR_ROUTES: Routes = [
  // The generator hangs from the bank and the draft review from the generator: the group names the
  // generator in the top bar and sends its crumb to the generator of the same course (HU120), read
  // from the review route or from the generator's own `?course=`.
  {
    path: '',
    title: () => inject(I18nPort).t('theoretical.generator.title'),
    data: {
      // The pages bind the course and its bank above: the challenges are only in the URL.
      breadcrumbRoot: true,
      breadcrumbPath: (route: ActivatedRouteSnapshot): string =>
        generatorUrl(
          route.firstChild?.paramMap.get(COHORT_PARAM) ??
            route.queryParamMap.get(GENERATOR_COURSE_PARAM),
        ),
    },
    children: [
      // HU85: el profesor pide preguntas al generador de LLM (Tema 07) y sigue el pedido.
      {
        path: 'generator',
        canMatch: [permissionGuard('generateQuestions')],
        title: () => inject(I18nPort).t('theoretical.generator.title'),
        loadComponent: () =>
          import('./pages/question-generator-page/question-generator-page.component').then(
            m => m.QuestionGeneratorPageComponent,
          ),
      },
      // HU86/HU87: revisar el borrador de un pedido y pasar las aprobadas al banco.
      {
        path: 'generator/:cohortId/requests/:requestId',
        canMatch: [permissionGuard('generateQuestions')],
        // HU123: only a professor of that course, and the guard puts the course in context.
        canActivate: [cohortProfessorGuard],
        title: () => inject(I18nPort).t('theoretical.draftReview.title'),
        loadComponent: () =>
          import('./pages/draft-review-page/draft-review-page.component').then(
            m => m.DraftReviewPageComponent,
          ),
      },
    ],
  },
];

/**
 * Routes for the theoretical challenges (Tema 04) slice, mounted by the
 * challenges hub under `/challenges/theoretical`.
 */
export const THEORETICAL_CHALLENGES_ROUTES: Routes = [
  // La cola de corrección vive en el curso (`/courses/:cohortId/grades/corrections`): sin curso en la URL
  // no hay una cola global que mostrar, así que la entrada por defecto es el catálogo de desafíos.
  { path: '', pathMatch: 'full', redirectTo: '/challenges' },
  // The question bank and its editor live only in the course (`/courses/:cohortId/question-bank`,
  // see courses.routes.ts): there is no bank of every course here.
  ...(GENERATOR_ENABLED ? GENERATOR_ROUTES : []),
  {
    path: '',
    title: () => inject(I18nPort).t('myQuizzes.title'),
    data: { breadcrumbPath: '/challenges/theoretical/quizzes' },
    children: [
      {
        path: 'quizzes',
        canMatch: [permissionGuard('readTheoreticalChallenges')],
        pathMatch: 'full',
        title: () => inject(I18nPort).t('myQuizzes.title'),
        loadComponent: () =>
          import('./pages/my-quizzes-page/my-quizzes-page.component').then(
            m => m.MyQuizzesPageComponent,
          ),
      },
      {
        path: 'quizzes/:contentId/preview',
        canMatch: [permissionGuard('readTheoreticalChallenges')],
        title: () => inject(I18nPort).t('myQuiz.preview.title'),
        loadComponent: () =>
          import('./pages/quiz-preview-page/quiz-preview-page.component').then(
            m => m.QuizPreviewPageComponent,
          ),
      },
    ],
  },
  {
    path: 'history/:challengeId',
    canMatch: [permissionGuard('readTheoreticalChallenges')],
    title: () => inject(I18nPort).t('quizHistory.title'),
    loadComponent: () =>
      import('./pages/quiz-history-page/quiz-history-page.component').then(
        m => m.QuizHistoryPageComponent,
      ),
  },
  {
    // A quiz is authored for a challenge the Motor already created: a new one starts from the
    // challenge form, never from a made-up id that would post against a missing challenge.
    path: 'quizzes/new',
    pathMatch: 'full',
    redirectTo: '/challenges/new',
  },
  {
    // HU64: el motor redirige al profesor aca con el desafio que esta armando.
    path: 'authoring/:challengeId',
    canMatch: [permissionGuard('readTheoreticalChallenges')],
    canDeactivate: [unsavedChangesGuard],
    title: () => inject(I18nPort).t('myQuiz.title'),
    loadComponent: () =>
      import('./pages/compose-quiz-page/compose-quiz-page.component').then(
        m => m.ComposeQuizPageComponent,
      ),
  },
  {
    // HU61/HU62: el motor abre el intento y redirige al alumno con su attemptId.
    path: 'attempts/:attemptId',
    canMatch: [permissionGuard('answerTheoreticalAttempts')],
    title: () => inject(I18nPort).t('theoretical.attempt.header.title'),
    loadComponent: () =>
      import('./pages/attempt-page/attempt-page.component').then(m => m.AttemptPageComponent),
  },
  {
    // HU74: el alumno repasa lo que respondio y como salio cada pregunta, ya entregado el intento.
    path: 'attempts/:attemptId/review',
    canMatch: [permissionGuard('reviewOwnTheoreticalAttempts')],
    title: () => inject(I18nPort).t('theoretical.attempt.review.title'),
    loadComponent: () =>
      import('./pages/attempt-review-page/attempt-review-page.component').then(
        m => m.AttemptReviewPageComponent,
      ),
  },
  {
    // Grading (10.2/10.3b/10.6): the professor reviews the attempt and corrects its grades. With
    // unapplied changes, the page asks before leaving. It lives under `teacher/`, not `attempts/`,
    // because the student view requires the STUDENT role.
    path: 'teacher/attempts/:attemptId',
    canActivate: [localRoleGuard('PROFESSOR')],
    canDeactivate: [unsavedChangesGuard],
    title: () => inject(I18nPort).t('teacherAttempt.title'),
    loadComponent: () =>
      import('./pages/teacher-attempt-detail-page/teacher-attempt-detail-page.component').then(
        m => m.TeacherAttemptDetailPageComponent,
      ),
  },
  {
    // HU36/HU56: la cola de correccion manual del profesor es del curso (courses.routes.ts); el enlace global
    // anterior queda como redireccion para no dar 404 a un favorito.
    path: 'corrections',
    pathMatch: 'full',
    redirectTo: '/challenges',
  },
  {
    path: ':challengeId/rectify',
    canMatch: [permissionGuard('readTheoreticalChallenges')],
    title: () => inject(I18nPort).t('rectifyAnswers.title'),
    loadComponent: () =>
      import('./pages/rectify-answers-page/rectify-answers-page.component').then(
        m => m.RectifyAnswersPageComponent,
      ),
  },
  {
    // O-6 and HU53: the professor resolves grade recalculation conflicts without student data.
    path: 'recalculation-conflicts',
    canActivate: [localRoleGuard('PROFESSOR')],
    title: () => inject(I18nPort).t('recalculationConflicts.title'),
    loadComponent: () =>
      import('./pages/recalculation-conflicts-page/recalculation-conflicts-page.component').then(
        m => m.RecalculationConflictsPageComponent,
      ),
  },
  {
    path: 'integrity',
    canMatch: [permissionGuard('readTheoreticalChallenges')],
    title: () => inject(I18nPort).t('integrity.title'),
    loadComponent: () =>
      import('./pages/integrity-review-page/integrity-review-page.component').then(
        m => m.IntegrityReviewPageComponent,
      ),
  },
  {
    path: 'integrity/:evaluationId',
    canMatch: [permissionGuard('readTheoreticalChallenges')],
    title: () => inject(I18nPort).t('integrity.detailTitleShort'),
    loadComponent: () =>
      import('./pages/integrity-review-detail-page/integrity-review-detail-page.component').then(
        m => m.IntegrityReviewDetailPageComponent,
      ),
  },
];
