import { Routes } from '@angular/router';

import { AdminSupportPageComponent } from './pages/admin-support-page/admin-support-page.component';
import { ChatDeskComponent } from './pages/chat-desk/chat-desk.component';
import { ChannelListPageComponent } from './pages/channel-list-page/channel-list-page.component';
import { CourseChannelPageComponent } from './pages/course-channel-page/course-channel-page.component';
import { DirectConversationPageComponent } from './pages/direct-conversation-page/direct-conversation-page.component';
import { ProfessorAppealsInboxComponent } from './pages/professor-appeals-inbox/professor-appeals-inbox.component';
import { TeacherDirectPageComponent } from './pages/teacher-direct-page/teacher-direct-page.component';
import { adminSupportGuard } from './data-access/admin-support.guard';
import { professorAppealGuard } from './data-access/professor-appeal.guard';
import { teacherDirectGuard } from './data-access/teacher-direct.guard';

/**
 * Routes for the Chat & Social feature (G11).
 * Notice: Static routes like 'appeals' must be declared before ':channelId'
 * to avoid parameter collision.
 */
export const CHAT_ROUTES: Routes = [
  {
    path: '',
    component: ChatDeskComponent,
    children: [
      { path: '', component: ChannelListPageComponent },
      {
        path: 'appeals',
        component: ProfessorAppealsInboxComponent,
        canActivate: [professorAppealGuard],
      },
      {
        path: 'courses/:courseId/appeals',
        component: ProfessorAppealsInboxComponent,
        canActivate: [professorAppealGuard],
      },
      { path: 'courses/:courseId', component: CourseChannelPageComponent },
      {
        path: 'teacher',
        component: TeacherDirectPageComponent,
        canActivate: [teacherDirectGuard],
      },
      {
        path: 'support',
        component: AdminSupportPageComponent,
        canActivate: [adminSupportGuard],
      },
      { path: 'direct/:conversationId', component: DirectConversationPageComponent },
      { path: ':channelId', component: DirectConversationPageComponent },
    ],
  },
];
