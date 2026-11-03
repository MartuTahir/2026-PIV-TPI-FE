import { HttpErrorResponse } from '@angular/common/http';
import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  ActivatedRouteSnapshot,
  Router,
  RouterOutlet,
  RouterStateSnapshot,
  provideRouter,
} from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { firstValueFrom, isObservable, of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { TokenStoreService } from '../../../core/services/token-store.service';
import { CohortContextFacade } from './cohort-context.facade';
import { CohortMembershipService } from './cohort-membership.service';
import {
  cohortParametersMembershipGuard,
  cohortParametersProfessorGuard,
} from './cohort-parameters-access.guard';

@Component({
  selector: 'app-cohort-guard-shell-stub',
  imports: [RouterOutlet],
  template: '<router-outlet />',
})
class CohortGuardShellStub {}

@Component({ selector: 'app-cohort-parameters-stub', template: 'Parameters' })
class CohortParametersStub {}

@Component({ selector: 'app-cohort-participants-stub', template: 'Participants' })
class CohortParticipantsStub {}

@Component({ selector: 'app-cohort-access-denied-stub', template: 'Access denied' })
class CohortAccessDeniedStub {}

describe('cohort parameters access guards', () => {
  const isAdmin = signal(false);
  const getMembership = vi.fn(() =>
    of({
      courseCohortId: 'cohort-1',
      role: 'PROFESSOR',
      canRead: true,
      canWrite: true,
    }),
  );
  const membership = vi.fn(() => null);
  const setMembership = vi.fn();
  const loadCohort = vi.fn();

  beforeEach(() => {
    isAdmin.set(false);
    getMembership.mockClear();
    membership.mockClear();
    setMembership.mockClear();
    loadCohort.mockClear();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'courses/access-denied', component: CohortAccessDeniedStub },
          {
            path: 'courses/:cohortId',
            component: CohortGuardShellStub,
            canActivate: [cohortParametersMembershipGuard],
            canActivateChild: [cohortParametersMembershipGuard],
            children: [
              { path: 'parameters', component: CohortParametersStub },
              { path: 'participants', component: CohortParticipantsStub },
            ],
          },
        ]),
        { provide: TokenStoreService, useValue: { isAdmin } },
        { provide: CohortMembershipService, useValue: { getMembership } },
        {
          provide: CohortContextFacade,
          useValue: { membership, setMembership, loadCohort },
        },
      ],
    });
  });

  function parentRouteWithChild(path: string): ActivatedRouteSnapshot {
    return {
      paramMap: { get: (name: string) => (name === 'cohortId' ? 'cohort-1' : null) },
      children: [{ routeConfig: { path } }],
    } as unknown as ActivatedRouteSnapshot;
  }

  function parameterRoute(): ActivatedRouteSnapshot {
    return {
      paramMap: { get: (name: string) => (name === 'cohortId' ? 'cohort-1' : null) },
      parent: {
        paramMap: { get: (name: string) => (name === 'cohortId' ? 'cohort-1' : null) },
      },
    } as unknown as ActivatedRouteSnapshot;
  }

  async function resolve(
    result: ReturnType<typeof cohortParametersMembershipGuard>,
  ): Promise<unknown> {
    return isObservable(result) ? firstValueFrom(result) : result;
  }

  it('lets an admin reach parameters without asking for cohort membership', async () => {
    isAdmin.set(true);

    const result = await TestBed.runInInjectionContext(() =>
      resolve(
        cohortParametersMembershipGuard(
          parentRouteWithChild('parameters'),
          {} as RouterStateSnapshot,
        ),
      ),
    );

    expect(result).toBe(true);
    expect(getMembership).not.toHaveBeenCalled();
  });

  it('lets an admin pass the professor gate for parameters', () => {
    isAdmin.set(true);

    const result = TestBed.runInInjectionContext(() =>
      cohortParametersProfessorGuard(parameterRoute(), {} as RouterStateSnapshot),
    );

    expect(result).toBe(true);
    expect(getMembership).not.toHaveBeenCalled();
  });

  it('still requires professor membership from non-admins', async () => {
    const result = await TestBed.runInInjectionContext(() =>
      resolve(
        cohortParametersMembershipGuard(
          parentRouteWithChild('parameters'),
          {} as RouterStateSnapshot,
        ),
      ),
    );

    expect(result).toBe(true);
    expect(getMembership).toHaveBeenCalledWith('cohort-1');
  });

  it('still requires membership from an admin opening a different cohort tab', async () => {
    isAdmin.set(true);

    const result = await TestBed.runInInjectionContext(() =>
      resolve(
        cohortParametersMembershipGuard(
          parentRouteWithChild('participants'),
          {} as RouterStateSnapshot,
        ),
      ),
    );

    expect(result).toBe(true);
    expect(getMembership).toHaveBeenCalledWith('cohort-1');
  });

  it('rechecks membership when an admin leaves parameters for another cohort tab', async () => {
    isAdmin.set(true);
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/courses/cohort-1/parameters');
    expect(harness.routeNativeElement?.textContent).toContain('Parameters');
    expect(getMembership).not.toHaveBeenCalled();

    getMembership.mockReturnValue(
      throwError(() => new HttpErrorResponse({ status: 403, statusText: 'Forbidden' })),
    );
    await harness.navigateByUrl('/courses/cohort-1/participants');

    expect(TestBed.inject(Router).url).toBe('/courses/access-denied');
    expect(harness.routeNativeElement?.textContent).toContain('Access denied');
    expect(getMembership).toHaveBeenCalledWith('cohort-1');
  });
});
