import { Routes } from '@angular/router';
import { ChannelListPageComponent } from './pages/channel-list-page/channel-list-page.component';
import { ChannelPageComponent } from './pages/channel-page/channel-page.component';

export const CHAT_ROUTES: Routes = [
  { path: '', component: ChannelListPageComponent },
  { path: ':channelId', component: ChannelPageComponent },
];
