import { inject } from '@angular/core';

import { BreadcrumbService } from '../../../core/layout/breadcrumb/breadcrumb.service';
import { CommunityStore } from './community.store';

/**
 * Puts the course ahead of the community crumbs (Inicio › Cursos › Course › Comunidad). The
 * community routes sit outside the cohort layout, which is what adds the course elsewhere.
 * The community name is the course name. Call in an injection context.
 */
export function bindCohortCrumb(): void {
  const store = inject(CommunityStore);
  inject(BreadcrumbService).bindPageCrumbs(() => {
    const name = store.community()?.name;
    const id = store.currentCohortId();
    return name && id ? [{ label: name, path: `/courses/${id}/general` }] : [];
  }, 'before');
}
