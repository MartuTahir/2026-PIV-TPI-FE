import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';

import { TokenStoreService } from '../../../core/services/token-store.service';
import { ROLES_WITH_CHAT } from '../../../core/layout/navigation/navigation';
import { ChatPanelStateService } from './chat-panel-state.service';

const COURSE_CHAT = /\/courses\/([0-9a-f-]{36})\/chat/i;

/**
 * The full-page chat desk is gone. Any old chat url opens the top-bar panel and
 * returns the person to the dashboard.
 */
export const redirectChatGuard: CanActivateFn = (_route, state) => {
  const panel = inject(ChatPanelStateService);
  const router = inject(Router);
  const roles = inject(TokenStoreService).roles();
  const hasChat = roles.some(role => ROLES_WITH_CHAT.includes(role));
  panel.setAvailable(hasChat);
  if (hasChat) {
    const cohort = COURSE_CHAT.exec(state.url);
    if (cohort) {
      panel.open();
      panel.selectCourse(cohort[1]);
      panel.selectTab('group');
      panel.openTarget({ kind: 'course', courseId: cohort[1] });
    } else if (!panel.openFromUrl(state.url)) {
      panel.open();
    }
  }
  return router.createUrlTree(['/dashboard']);
};
