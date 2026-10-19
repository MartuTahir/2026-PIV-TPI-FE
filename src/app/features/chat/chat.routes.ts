import { Routes } from '@angular/router';

import { redirectChatGuard } from './data-access/redirect-chat.guard';

/**
 * Chat opens only from the button beside the bell. These urls go back to the dashboard.
 */
export const CHAT_ROUTES: Routes = [
  {
    path: '**',
    canActivate: [redirectChatGuard],
    children: [],
  },
];
