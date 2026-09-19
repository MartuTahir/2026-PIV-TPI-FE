import { Routes } from '@angular/router';
import { AiChatPageComponent } from './pages/ai-chat-page/ai-chat-page.component';

export const AI_TUTOR_ROUTES: Routes = [
  { path: ':challengeId/chat', component: AiChatPageComponent },
];
