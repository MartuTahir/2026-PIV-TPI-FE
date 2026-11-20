import { Routes } from '@angular/router';

/**
 * Game Room (`/game-rooms`): the course picker, then the rooms of the picked course, the detail
 * of one and, for the staff, the form that creates or edits one. Open to every signed-in role: the pages ask the staff or the student routes of
 * tpi-market by capability, and the backend refuses a course the person does not belong to.
 */
export const CASINO_ROUTES: Routes = [
  {
    path: '',
    pathMatch: 'full',
    loadComponent: () =>
      import('./pages/casino-course-picker-page/casino-course-picker-page.component').then(
        m => m.CasinoCoursePickerPageComponent,
      ),
  },
  {
    path: ':courseId',
    loadComponent: () =>
      import('./pages/casino-rooms-page/casino-rooms-page.component').then(
        m => m.CasinoRoomsPageComponent,
      ),
  },
  {
    path: ':courseId/rooms/new',
    loadComponent: () =>
      import('./pages/casino-room-form-page/casino-room-form-page.component').then(
        m => m.CasinoRoomFormPageComponent,
      ),
  },
  {
    path: ':courseId/rooms/:roomId/edit',
    loadComponent: () =>
      import('./pages/casino-room-form-page/casino-room-form-page.component').then(
        m => m.CasinoRoomFormPageComponent,
      ),
  },
  {
    path: ':courseId/rooms/:roomId/play',
    loadComponent: () =>
      import('./pages/casino-play-page/casino-play-page.component').then(
        m => m.CasinoPlayPageComponent,
      ),
  },
  {
    path: ':courseId/rooms/:roomId',
    loadComponent: () =>
      import('./pages/casino-room-detail-page/casino-room-detail-page.component').then(
        m => m.CasinoRoomDetailPageComponent,
      ),
  },
];
