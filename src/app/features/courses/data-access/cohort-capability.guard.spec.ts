import { TestBed } from '@angular/core/testing';
import {
  provideRouter,
  Router,
  convertToParamMap,
  type ActivatedRouteSnapshot,
  type RouterStateSnapshot,
} from '@angular/router';
import { firstValueFrom, isObservable, of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { PermissionsService } from '../../../core/services/permissions.service';
import { UserCapabilitiesService } from '../../../core/services/user-capabilities.service';
import { cohortCapabilityGuard } from './cohort-capability.guard';
import { ACCESS_DENIED_PATH } from './cohort-membership.guard';

describe('cohortCapabilityGuard', () => {
  const can = vi.fn<(capability: string) => boolean>();
  let state: 'loading' | 'ready' | 'error';
  const ensureLoaded = vi.fn(() => of('ready' as const));
  let router: Router;

  beforeEach(() => {
    can.mockReset();
    ensureLoaded.mockClear();
    state = 'ready';
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: PermissionsService, useValue: { can } },
        { provide: UserCapabilitiesService, useValue: { state: () => state, ensureLoaded } },
      ],
    });
    router = TestBed.inject(Router);
  });

  function run(id: string | null = 'c1'): ReturnType<ReturnType<typeof cohortCapabilityGuard>> {
    const cohortRoute = { paramMap: convertToParamMap(id ? { cohortId: id } : {}) };
    const route = {
      pathFromRoot: [
        { paramMap: convertToParamMap({}) },
        cohortRoute,
        { paramMap: convertToParamMap({}) },
      ],
    } as unknown as ActivatedRouteSnapshot;
    return TestBed.runInInjectionContext(() =>
      cohortCapabilityGuard('readCourseContent', 'participants')(route, {} as RouterStateSnapshot),
    );
  }

  it('lets a member whose pack grants the capability open the tab', () => {
    can.mockReturnValue(true);
    expect(run()).toBe(true);
    expect(can).toHaveBeenCalledWith('readCourseContent');
  });

  it('sends a member without the capability to the fallback tab of the same cohort', () => {
    can.mockReturnValue(false);
    expect(run()).toEqual(router.createUrlTree(['/courses', 'c1', 'participants']));
  });

  it('waits for the permission snapshot before deciding', async () => {
    state = 'loading';
    can.mockReturnValue(false);
    const result = run();
    expect(isObservable(result)).toBe(true);
    if (!isObservable(result)) return;
    expect(await firstValueFrom(result)).toEqual(
      router.createUrlTree(['/courses', 'c1', 'participants']),
    );
    expect(ensureLoaded).toHaveBeenCalled();
  });

  it('rejects a route without a cohort id', () => {
    expect(run(null)).toEqual(router.parseUrl(ACCESS_DENIED_PATH));
    expect(can).not.toHaveBeenCalled();
  });
});
