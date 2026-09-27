import { TestBed } from '@angular/core/testing';
import {
  ActivatedRouteSnapshot,
  GuardResult,
  Router,
  RouterStateSnapshot,
  UrlTree,
} from '@angular/router';
import { firstValueFrom, isObservable, Observable, of, throwError } from 'rxjs';

import { CohortContextFacade } from './cohort-context.facade';
import { CohortMembershipResponse, CourseCohortDetail } from './cohort-detail.models';
import { cohortProfessorGuard } from './cohort-professor.guard';
import { CoursesService } from './courses.service';

class CoursesServiceStub {
  membershipResponse: Observable<CohortMembershipResponse> = of({
    courseCohortId: 'cohort-123',
    role: 'PROFESSOR',
    canRead: true,
    canWrite: true,
  });
  lastCohortId = '';
  getMembershipCallCount = 0;

  getMembership(id: string): Observable<CohortMembershipResponse> {
    this.lastCohortId = id;
    this.getMembershipCallCount++;
    return this.membershipResponse;
  }

  getCohortById(_id: string): Observable<CourseCohortDetail> {
    return of({} as CourseCohortDetail);
  }
}

class RouterStub {
  lastParsedUrl = '';
  readonly mockRedirectTree = { redirected: true } as unknown as UrlTree;

  parseUrl(url: string): UrlTree {
    this.lastParsedUrl = url;
    return this.mockRedirectTree;
  }
}

describe('cohortProfessorGuard', () => {
  let coursesService: CoursesServiceStub;
  let router: RouterStub;
  let facade: CohortContextFacade;

  beforeEach(() => {
    coursesService = new CoursesServiceStub();
    router = new RouterStub();

    TestBed.configureTestingModule({
      providers: [
        CohortContextFacade,
        { provide: CoursesService, useValue: coursesService },
        { provide: Router, useValue: router },
      ],
    });

    facade = TestBed.inject(CohortContextFacade);
  });

  function createRouteSnapshot(cohortId: string | null): ActivatedRouteSnapshot {
    return {
      paramMap: {
        get: (param: string) => {
          if (param === 'cohortId' || param === 'courseId') return cohortId;
          return null;
        },
      },
    } as unknown as ActivatedRouteSnapshot;
  }

  async function resolveGuard(route: ActivatedRouteSnapshot): Promise<GuardResult> {
    const result = TestBed.runInInjectionContext(() =>
      cohortProfessorGuard(route, {} as RouterStateSnapshot),
    );
    if (isObservable(result)) {
      return firstValueFrom(result);
    }
    return result;
  }

  it('redirects to /courses if cohort ID is missing in route params', async () => {
    const route = createRouteSnapshot(null);
    const result = await resolveGuard(route);

    expect(result).toBe(router.mockRedirectTree);
    expect(router.lastParsedUrl).toBe('/courses');
  });

  it('allows access for a PROFESSOR with canRead = true', async () => {
    const membership: CohortMembershipResponse = {
      courseCohortId: 'cohort-123',
      role: 'PROFESSOR',
      canRead: true,
      canWrite: true,
    };
    coursesService.membershipResponse = of(membership);

    const route = createRouteSnapshot('cohort-123');
    const result = await resolveGuard(route);

    expect(result).toBe(true);
    expect(facade.membership()).toEqual(membership);
  });

  it('allows access for GESTOR role', async () => {
    const membership: CohortMembershipResponse = {
      courseCohortId: 'cohort-123',
      role: 'GESTOR',
      canRead: true,
      canWrite: true,
    };
    coursesService.membershipResponse = of(membership);

    const route = createRouteSnapshot('cohort-123');
    const result = await resolveGuard(route);

    expect(result).toBe(true);
    expect(facade.canWrite()).toBe(true);
  });

  it('allows access for PROFESSOR_READ_ONLY with canRead = true', async () => {
    const membership: CohortMembershipResponse = {
      courseCohortId: 'cohort-123',
      role: 'PROFESSOR_READ_ONLY',
      canRead: true,
      canWrite: false,
    };
    coursesService.membershipResponse = of(membership);

    const route = createRouteSnapshot('cohort-123');
    const result = await resolveGuard(route);

    expect(result).toBe(true);
    expect(facade.canWrite()).toBe(false);
  });

  it('redirects to /courses if role is STUDENT', async () => {
    const membership: CohortMembershipResponse = {
      courseCohortId: 'cohort-123',
      role: 'STUDENT',
      canRead: true,
      canWrite: false,
    };
    coursesService.membershipResponse = of(membership);

    const route = createRouteSnapshot('cohort-123');
    const result = await resolveGuard(route);

    expect(result).toBe(router.mockRedirectTree);
    expect(router.lastParsedUrl).toBe('/courses');
  });

  it('redirects to /courses when backend returns 403 or error', async () => {
    coursesService.membershipResponse = throwError(() => new Error('403 Forbidden'));

    const route = createRouteSnapshot('cohort-123');
    const result = await resolveGuard(route);

    expect(result).toBe(router.mockRedirectTree);
    expect(router.lastParsedUrl).toBe('/courses');
  });

  it('bypasses HTTP membership check if cohort is already loaded in facade with valid role', async () => {
    facade.setCohort({
      id: 'cohort-123',
      courseBaseId: 'base-1',
      courseBaseName: 'Programación IV',
      status: 'ACTIVE',
      startDate: '2026-03-01',
      endDate: '2026-07-01',
    });
    facade.setMembership({
      courseCohortId: 'cohort-123',
      role: 'PROFESSOR',
      canRead: true,
      canWrite: true,
    });

    const route = createRouteSnapshot('cohort-123');
    const result = await resolveGuard(route);

    expect(result).toBe(true);
    expect(coursesService.getMembershipCallCount).toBe(0);
  });
});
