import { inject } from '@angular/core';
import type { Routes } from '@angular/router';

import { permissionGuard } from '../../core/guards/permission.guard';
import { unsavedChangesGuard } from '../../core/guards/unsaved-changes.guard';
import { I18nPort } from '../../core/i18n';
import { DesktopOnlyOutletComponent } from '../../core/ui/desktop-gate/desktop-only-outlet.component';
import { RoadmapRoleService } from './data-access/session/roadmap-role.service';
import { RoadmapShellComponent } from './pages/roadmap-shell/roadmap-shell.component';
import { ROADMAP_PROVIDERS } from './roadmap.providers';

/**
 * Where `/roadmap` goes: the teacher home, relative to /roadmap, or Courses for a student, whose
 * former home only redirects there. Redirecting to the `student` path instead chains two redirects
 * and the router leaves a blank screen.
 */
function homeOfCurrentRole(): string {
  return inject(RoadmapRoleService).role() === 'TEACHER' ? 'teacher' : '/courses';
}

/**
 * The builder and the progress screens of the teacher: students are sent to the dashboard. Hiding
 * the entry points is UX; this keeps a typed URL from opening the editing controls.
 */
const TEACHER_ONLY = [permissionGuard('editRoadmap')];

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
        canMatch: TEACHER_ONLY,
        title: () => inject(I18nPort).t('teacherHome.heading'),
        loadComponent: () =>
          import('./pages/teacher-home-page/teacher-home-page.component').then(
            m => m.TeacherHomePageComponent,
          ),
      },
      // Simplified requirements picker: the prerequisites of a node or a unit, with AND / OR groups
      // and a minimum XP per group. It sits before the course editor so its own path wins.
      {
        path: 'teacher/course/:id/requirements',
        canMatch: TEACHER_ONLY,
        title: () => inject(I18nPort).t('requirementsPicker.sideTitle'),
        // Back, the sidebar or a link with unsaved prerequisites ask before discarding them.
        canDeactivate: [unsavedChangesGuard],
        loadComponent: () =>
          import('./pages/requirements-picker-page/requirements-picker-page.component').then(
            m => m.RequirementsPickerPageComponent,
          ),
      },
      // Map of the course roadmap. Its nodes are edited in the course content of Courses.
      {
        path: 'teacher/course/:id',
        canMatch: TEACHER_ONLY,
        title: () => inject(I18nPort).t('breadcrumb.courseBuilder'),
        // Unsaved changes of the guide tab: the page asks to discard them or stay before leaving.
        canDeactivate: [unsavedChangesGuard],
        loadComponent: () =>
          import('./pages/course-editor-page/course-editor-page.component').then(
            m => m.CourseEditorPageComponent,
          ),
        children: [
          { path: '', pathMatch: 'full', redirectTo: 'map' },
          { path: 'list', redirectTo: 'map' },
          // Unified graph editor: units and nodes with their unlock rules.
          {
            path: 'map',
            title: () => inject(I18nPort).t('graphEditor.title'),
            canDeactivate: [unsavedChangesGuard],
            runGuardsAndResolvers: 'paramsOrQueryParamsChange',
            loadComponent: () =>
              import('./pages/graph-editor-page/graph-editor-page.component').then(
                m => m.GraphEditorPageComponent,
              ),
          },
          { path: 'graph', pathMatch: 'full', redirectTo: 'map' },
          // Roadmaps of the course: allow several, create, rename, primary, XP mode, archive (T-57.3).
          {
            path: 'roadmaps',
            loadComponent: () =>
              import('./pages/course-roadmaps-page/course-roadmaps-page.component').then(
                m => m.CourseRoadmapsPageComponent,
              ),
          },
          {
            path: 'roadmaps/setup',
            title: () => inject(I18nPort).t('roadmapSetup.title'),
            loadComponent: () =>
              import('./pages/roadmap-setup-page/roadmap-setup-page.component').then(
                m => m.RoadmapSetupPageComponent,
              ),
          },
          {
            // Reuses the existing badge catalog; the parent `:id` is the course cohort.
            path: 'badges',
            title: () => inject(I18nPort).t('breadcrumb.badge'),
            loadComponent: () =>
              import('./pages/badges-catalog-page/badges-catalog-page.component').then(
                m => m.BadgesCatalogPageComponent,
              ),
          },
        ],
      },
      // Progress of the students of a group, for the teacher (HU-45, T-45.3).
      {
        path: 'teacher/progress/:id',
        canMatch: TEACHER_ONLY,
        title: () => inject(I18nPort).t('groupProgress.title'),
        loadComponent: () =>
          import('./pages/group-progress-page/group-progress-page.component').then(
            m => m.GroupProgressPageComponent,
          ),
      },
      // Former paths of the separate editors, kept so saved links still open the course map.
      { path: 'teacher/build/:id', redirectTo: 'teacher/course/:id/map' },
      { path: 'teacher/section/:id', redirectTo: 'teacher/course/:id/map' },
      { path: 'teacher/map/:id', redirectTo: 'teacher/course/:id/map' },
      // The student enters a course from My courses (/courses); this former home only redirects.
      { path: 'student', pathMatch: 'full', redirectTo: '/courses' },
      // The 3D views, not created outside a desktop. The shell shows the notice.
      {
        path: '',
        component: DesktopOnlyOutletComponent,
        data: { gateInParent: true },
        children: [
          // Worlds hub of the course
          {
            path: 'play/:id',
            title: () => inject(I18nPort).t('hexWorld.worlds'),
            loadComponent: () =>
              import('./pages/worlds-page/worlds-page.component').then(m => m.WorldsPageComponent),
          },
          // 3D hexagon map per section
          {
            path: 'play/:id/:sectionId',
            title: () => inject(I18nPort).t('hexWorld.contents'),
            loadComponent: () =>
              import('./pages/hex-world-page/hex-world-page.component').then(
                m => m.HexWorldPageComponent,
              ),
          },
          {
            path: 'student/play/:sectionId',
            title: () => inject(I18nPort).t('hexWorld.contents'),
            loadComponent: () =>
              import('./pages/hex-world-page/hex-world-page.component').then(
                m => m.HexWorldPageComponent,
              ),
          },
        ],
      },
      {
        path: 'badges/:id',
        title: () => inject(I18nPort).t('breadcrumb.badge'),
        loadComponent: () =>
          import('./pages/badges-catalog-page/badges-catalog-page.component').then(
            m => m.BadgesCatalogPageComponent,
          ),
      },
      // Student inventory and equip (HU-35, T-35.4).
      {
        path: 'student/inventory',
        title: () => inject(I18nPort).t('navbar.account.inventory'),
        loadComponent: () =>
          import('./pages/my-inventory-page/my-inventory-page.component').then(
            m => m.MyInventoryPageComponent,
          ),
      },
      { path: '**', redirectTo: homeOfCurrentRole },
    ],
  },
];
