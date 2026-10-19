import { Routes } from '@angular/router';

import { redirectChatGuard } from './data-access/redirect-chat.guard';

/**
 * Chat lives in the top-bar panel. These urls only open that panel.
 */
export const CHAT_ROUTES: Routes = [
  {
    path: '**',
    canActivate: [redirectChatGuard],
    children: [],
  },
];
