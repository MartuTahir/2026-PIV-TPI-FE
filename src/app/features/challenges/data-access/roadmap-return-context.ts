import { Injectable, computed, inject } from '@angular/core';
import { rxResource, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, NavigationEnd, Params, Router, UrlTree } from '@angular/router';
import { catchError, filter, map, of } from 'rxjs';

import { I18nPort } from '../../../core/i18n';
import type { PageCrumb } from '../../../core/layout/breadcrumb/breadcrumb.service';
import { organizationPathPrefix } from '../../../core/organization/organization-route.util';
import { CoursesService } from '../../courses/data-access/courses.service';
import { cohortDisplayName } from '../../courses/data-access/cohort-settings.models';

/** Only a world in the current organization can become the return destination. */
export function roadmapReturnTarget(
  router: Router,
  currentUrl: string,
  returnUrl: string | null,
): { url: string; tree: UrlTree; courseId: string; sectionId: string; worldsUrl: string } | null {
  if (!returnUrl?.startsWith('/') || returnUrl.startsWith('//') || returnUrl.includes('\\'))
    return null;
  try {
    const tree = router.parseUrl(returnUrl);
    const prefix = organizationPathPrefix(currentUrl);
    const path = returnUrl.split(/[?#]/, 1)[0];
    const match = /^((?:\/o\/[^/]+)?)\/roadmap\/play\/([^/;()]+)\/([^/;()]+)$/.exec(path ?? '');
    if (match?.[1] !== prefix) return null;
    const worlds = router.parseUrl(`${prefix}/roadmap/play/${match[2]}`);
    if (typeof tree.queryParams['roadmap'] === 'string') {
      worlds.queryParams = { roadmap: tree.queryParams['roadmap'] };
    }
    return {
      url: router.serializeUrl(tree),
      tree,
      courseId: decodeURIComponent(match[2]),
      sectionId: decodeURIComponent(match[3]),
      worldsUrl: router.serializeUrl(worlds),
    };
  } catch {
    return null;
  }
}

/** Page-scoped context shared by the attempts list and theoretical review. */
@Injectable()
export class RoadmapReturnContext {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nPort);
  private readonly courses = inject(CoursesService);
  private readonly query = toSignal(this.route.queryParamMap, {
    initialValue: this.route.snapshot.queryParamMap,
  });
  private readonly currentUrl = toSignal(
    this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
      map(event => event.urlAfterRedirects),
    ),
    { initialValue: this.router.url },
  );
  readonly target = computed(() =>
    roadmapReturnTarget(this.router, this.currentUrl(), this.query().get('returnUrl')),
  );
  private readonly course = rxResource({
    params: () => this.target()?.courseId,
    stream: ({ params }) =>
      this.courses.getCohortById(params).pipe(catchError(() => of(undefined))),
  });

  readonly parents = computed<readonly PageCrumb[] | null>(() => {
    const target = this.target();
    if (!target) return null;
    const prefix = organizationPathPrefix(this.currentUrl());
    const course = this.course.hasValue() ? this.course.value() : undefined;
    const crumbs: PageCrumb[] = [
      { label: this.i18n.t('navbar.items.courses'), path: `${prefix}/courses` },
    ];
    if (course) {
      crumbs.push({
        label: cohortDisplayName(course),
        path: `${prefix}/courses/${encodeURIComponent(target.courseId)}/general`,
      });
    }
    crumbs.push({ label: this.i18n.t('navbar.items.roadmap'), path: target.worldsUrl });
    const sections = this.sections();
    for (const section of sections) {
      const url = this.router.parseUrl(target.worldsUrl);
      const worldPath = target.worldsUrl.split('?')[0];
      const link = this.router.parseUrl(`${worldPath}/${encodeURIComponent(section.id)}`);
      link.queryParams = url.queryParams;
      crumbs.push({
        label: section.name,
        path: section.id === target.sectionId ? target.url : this.router.serializeUrl(link),
      });
    }
    if (!sections.length) {
      crumbs.push({ label: this.i18n.t('hexWorld.contents'), path: target.url });
    }
    if (this.query().get('returnViaAttempts') === 'true') {
      const list = this.router.parseUrl(`${prefix}/attempts`);
      list.queryParams = this.originQuery();
      crumbs.push({ label: this.i18n.t('myAttempts.title'), path: this.router.serializeUrl(list) });
    }
    return crumbs;
  });

  private sections(): { id: string; name: string }[] {
    try {
      const sections: unknown = JSON.parse(this.query().get('returnSections') ?? '[]');
      if (!Array.isArray(sections) || sections.length > 50) return [];
      const valid = sections.every(
        (section: unknown): section is { id: string; name: string } =>
          typeof section === 'object' &&
          section !== null &&
          'id' in section &&
          typeof section.id === 'string' &&
          section.id.length > 0 &&
          'name' in section &&
          typeof section.name === 'string' &&
          section.name.trim().length > 0,
      );
      return valid && sections.at(-1)?.id === this.target()?.sectionId ? sections : [];
    } catch {
      return [];
    }
  }

  private originQuery(): Params {
    return {
      returnUrl: this.target()?.url,
      returnSections: this.query().get('returnSections'),
    };
  }

  /** Keep the origin when a row opens a review or the list's filters change. */
  actionQuery(challengeId: string | null, courseId: string | null = null): Params | null {
    const target = this.target();
    const params: Params = {
      ...(challengeId ? { challengeId } : {}),
      ...(courseId ? { courseId } : {}),
    };
    if (target) {
      Object.assign(params, this.originQuery(), { returnViaAttempts: 'true' });
    }
    return Object.keys(params).length ? params : null;
  }
}
