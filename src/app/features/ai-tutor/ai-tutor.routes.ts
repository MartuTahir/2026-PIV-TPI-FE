import { inject } from '@angular/core';
import { Routes } from '@angular/router';

import { I18nPort } from '../../core/i18n';
import { AiChatPageComponent } from './pages/ai-chat-page/ai-chat-page.component';

export const AI_TUTOR_ROUTES: Routes = [
  {
    path: '',
    title: () => inject(I18nPort).t('navbar.items.aiTutor'),
    component: AiChatPageComponent,
  },
  {
    path: ':challengeId/chat',
    title: () => inject(I18nPort).t('navbar.items.aiTutor'),
    component: AiChatPageComponent,
  },
];
