import { Routes } from '@angular/router';
import { RoadmapPageComponent } from './pages/roadmap-page/roadmap-page.component';

export const ROADMAP_ROUTES: Routes = [
  { path: '', component: RoadmapPageComponent },
  { path: ':courseId', component: RoadmapPageComponent },
];
