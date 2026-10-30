import { inject } from '@angular/core';
import {
  CanMatchFn,
  DefaultUrlSerializer,
  PRIMARY_OUTLET,
  RedirectCommand,
  Router,
} from '@angular/router';

import { map } from 'rxjs';

import { AuthService } from '../../../core/auth/auth.service';
import { RouteNames } from '../../../core/routing/named-url-serializer';

import { COURSE_FIXED_PATHS } from './course-route-names';
import { CourseUrlDirectory } from './course-url-directory.service';

/**
 * Warms course names before the existing routes match. On a fresh readable deep link, reparses
 * the URL once the directory is known so every existing guard/component still receives the ID.
 * Returning false continues with the existing routes; this entry never renders a page.
 */
export const courseNamedUrlGuard: CanMatchFn = (_route, segments) => {
  const segment = segments[0]?.path;
  if (!segment || COURSE_FIXED_PATHS.has(segment)) return false;
  if (!inject(AuthService).currentUser()) return false;
  const directory = inject(CourseUrlDirectory);
  const names = inject(RouteNames);
  const router = inject(Router);
  const navigation = router.currentNavigation();
  const original = navigation
    ? new DefaultUrlSerializer().serialize(navigation.extractedUrl)
    : `/courses/${segment}`;
  // UUID routes do not depend on the optional naming directory.
  if (/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(segment)) {
    directory.load(segment).subscribe();
    return false;
  }
  return directory.load(segment).pipe(
    map(loaded => {
      const id = names.id('courses', segment);
      const target = router.parseUrl(original);
      const changed =
        target.root.children[PRIMARY_OUTLET]?.segments.some(part => part.path === id) ?? false;
      if (loaded && id && id !== segment && changed) {
        return new RedirectCommand(target, { replaceUrl: true });
      }
      if (loaded && names.name('courses', segment)) return false;
      return new RedirectCommand(router.parseUrl(loaded ? '/courses/access-denied' : '/courses'), {
        replaceUrl: true,
      });
    }),
  );
};
