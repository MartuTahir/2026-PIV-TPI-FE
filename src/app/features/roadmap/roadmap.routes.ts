import { inject } from '@angular/core';
import type { Routes } from '@angular/router';

import { RoadmapRoleService } from './data-access/session/roadmap-role.service';
import { RoadmapShellComponent } from './pages/roadmap-shell/roadmap-shell.component';
import { ROADMAP_PROVIDERS } from './roadmap.providers';

/** Path (relative to /roadmap) of the home of the current mock role. */
function homeOfCurrentRole(): string {
  return inject(RoadmapRoleService).role() === 'TEACHER' ? 'teacher' : 'student';
}

/**
 * Routes of the roadmap feature, mounted by the app under `/roadmap`.
 * Every path below is relative to that prefix.
 */
export const ROADMAP_ROUTES: Routes = [
  {
    path: '',
    component: RoadmapShellComponent,
    providers: ROADMAP_PROVIDERS,
    children: [
      // The mock session always has a role: the root goes to the home of the current one.
      { path: '', pathMatch: 'full', redirectTo: homeOfCurrentRole },
      {
        path: 'teacher',
        loadComponent: () =>
          import('./pages/teacher-home-page/teacher-home-page.component').then(
            m => m.TeacherHomePageComponent,
          ),
      },
      {
        path: 'teacher/build/:id',
        loadComponent: () =>
          import('./pages/course-builder-page/course-builder-page.component').then(
            m => m.CourseBuilderPageComponent,
          ),
      },
      {
        path: 'teacher/map/:id',
        loadComponent: () =>
          import('./pages/course-map-page/course-map-page.component').then(
            m => m.CourseMapPageComponent,
          ),
      },
      {
        path: 'teacher/section/:id',
        loadComponent: () =>
          import('./pages/course-builder-page/course-builder-page.component').then(
            m => m.CourseBuilderPageComponent,
          ),
      },
      // Student entry point: My Courses (courses with roadmap from RoadmapStore, created by the
      // teacher). Choosing one leads to the /play/:id worlds hub.
      {
        path: 'student',
        loadComponent: () =>
          import('./pages/my-courses-page/my-courses-page.component').then(
            m => m.MyCoursesPageComponent,
          ),
      },
      // 3D world city+islands of a course. The :id is the courseCohortId in RoadmapStore; the
      // component calls store.open(id).
      {
        path: 'student/course/:id',
        loadComponent: () =>
          import('./pages/world-3d-page/world-3d-page.component').then(m => m.World3dPageComponent),
      },
      // Customization of the avatar that walks the section board.
      {
        path: 'student/avatar',
        loadComponent: () =>
          import('./pages/avatar-editor-page/avatar-editor-page.component').then(
            m => m.AvatarEditorPageComponent,
          ),
      },
      // Internal board of the section (Mario 3 style) — entered from a house in the 3D world.
      {
        path: 'student/section/:id',
        loadComponent: () =>
          import('./pages/section-map-page/section-map-page.component').then(
            m => m.SectionMapPageComponent,
          ),
      },
      // Theory material of a course (T-46.2): entered from the Temple in the 3D world via the
      // postMessage `openMaterials`; the :id is the courseCohortId, like `student/course/:id`.
      {
        path: 'student/materials/:id',
        loadComponent: () =>
          import('./pages/materials-page/materials-page.component').then(
            m => m.MaterialsPageComponent,
          ),
      },
      // Old entry without a course: the page shows an empty state with a link back.
      {
        path: 'student/materials',
        loadComponent: () =>
          import('./pages/materials-page/materials-page.component').then(
            m => m.MaterialsPageComponent,
          ),
      },
      // Worlds hub of the course
      {
        path: 'play/:id',
        loadComponent: () =>
          import('./pages/worlds-page/worlds-page.component').then(m => m.WorldsPageComponent),
      },
      // 3D hexagon map per section
      {
        path: 'play/:id/:sectionId',
        loadComponent: () =>
          import('./pages/hex-world-page/hex-world-page.component').then(
            m => m.HexWorldPageComponent,
          ),
      },
      {
        path: 'student/play/:sectionId',
        loadComponent: () =>
          import('./pages/hex-world-page/hex-world-page.component').then(
            m => m.HexWorldPageComponent,
          ),
      },
      {
        path: 'badges',
        loadComponent: () =>
          import('./pages/badges-catalog-page/badges-catalog-page.component').then(
            m => m.BadgesCatalogPageComponent,
          ),
      },
      { path: '**', redirectTo: homeOfCurrentRole },
    ],
  },
];
