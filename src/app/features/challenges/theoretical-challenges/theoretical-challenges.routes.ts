import { Routes } from '@angular/router';

/**
 * Routes for the theoretical challenges (Tema 04) slice, mounted by the
 * challenges hub under `/challenges/theoretical`.
 */
export const THEORETICAL_CHALLENGES_ROUTES: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'bank' },
  {
    path: 'bank',
    loadComponent: () =>
      import('./pages/theory-bank-page/theory-bank-page.component').then(
        m => m.TheoryBankPageComponent,
      ),
  },
  {
    path: 'questions/new',
    loadComponent: () =>
      import('./pages/question-editor-page/question-editor-page.component').then(
        m => m.QuestionEditorPageComponent,
      ),
  },
  {
    path: 'questions/:itemId/edit',
    loadComponent: () =>
      import('./pages/question-editor-page/question-editor-page.component').then(
        m => m.QuestionEditorPageComponent,
      ),
  },

  {
    path: 'quizzes',
    pathMatch: 'full',
    loadComponent: () =>
      import('./pages/my-quizzes-page/my-quizzes-page.component').then(
        m => m.MyQuizzesPageComponent,
      ),
  },
  {
    path: 'quizzes/new',
    loadComponent: () =>
      import('./pages/compose-quiz-page/compose-quiz-page.component').then(
        m => m.ComposeQuizPageComponent,
      ),
  },
  {
    path: 'quizzes/:contentId/preview',
    loadComponent: () =>
      import('./pages/quiz-preview-page/quiz-preview-page.component').then(
        m => m.QuizPreviewPageComponent,
      ),
  },
];
