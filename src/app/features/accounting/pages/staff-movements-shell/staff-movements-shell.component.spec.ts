import { Component, signal } from '@angular/core';
import { Router, provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';

import { RegionalFormatService } from '../../../../core/format';
import { provideFakeI18n } from '../../../../core/i18n/i18n-testing';
import { CoursesService } from '../../../courses/data-access/courses.service';
import { StaffMovementsShellComponent } from './staff-movements-shell.component';

@Component({ selector: 'app-screen-stub', template: '' })
class ScreenStubComponent {}

/** Two active courses of the professor, as the cohort list answers them. */
const COHORTS = [
  { id: 'c1', courseBaseName: 'Programación II', startDate: '2026-03-01', endDate: '2026-07-01' },
  { id: 'c2', courseBaseName: 'Programación IV', startDate: '2026-08-01', endDate: '2026-12-01' },
];

describe('StaffMovementsShellComponent', () => {
  async function open(
    url: string,
  ): Promise<{ host: HTMLElement; router: Router; shell: StaffMovementsShellComponent }> {
    TestBed.configureTestingModule({
      providers: [
        provideFakeI18n({ 'marketplace.misc.header.course': 'Curso' }),
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: CoursesService,
          useValue: {
            getMyActiveCohortsResource: () => ({ value: signal({ content: COHORTS }) }),
          },
        },
        { provide: RegionalFormatService, useValue: { date: (iso: string): string => iso } },
        provideRouter(
          [
            {
              path: 'courses/:courseId/market/movements',
              component: StaffMovementsShellComponent,
              children: [
                { path: '', pathMatch: 'full', component: ScreenStubComponent },
                { path: '**', redirectTo: '' },
              ],
            },
            { path: 'o/:slug/courses/:courseId/market/movements', component: ScreenStubComponent },
          ],
          withComponentInputBinding(),
        ),
      ],
    });
    const harness = await RouterTestingHarness.create(url);
    return {
      host: harness.routeNativeElement!,
      router: TestBed.inject(Router),
      shell: harness.routeDebugElement!.componentInstance as StaffMovementsShellComponent,
    };
  }

  it('shows the economy of the course under the course switcher, with no market tabs', async () => {
    const { host } = await open('/courses/c1/market/movements');

    expect(host.querySelector('app-screen-stub')).not.toBeNull();
    expect(host.querySelector('app-manage-market-nav')).toBeNull();
    expect(host.querySelector('.tpi-tab')).toBeNull();
    expect(host.querySelector('generic-segmented')).toBeNull();
    expect(host.querySelector('app-course-switcher')?.textContent).toContain('Programación II');
  });

  it('opens the movements of the course the person picks, inside their organization', async () => {
    const { router, shell } = await open('/courses/c1/market/movements');
    const navigate = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
    vi.spyOn(router, 'url', 'get').mockReturnValue('/o/tup/courses/c1/market/movements');

    (shell as unknown as { switchCourse(id: string): void }).switchCourse('c2');

    expect(navigate).toHaveBeenCalledWith('/o/tup/courses/c2/market/movements');
  });

  it('takes an old link to the ranking of the section back to the economy', async () => {
    const { router } = await open('/courses/c1/market/movements/ranking/c1');
    expect(router.url).toBe('/courses/c1/market/movements');
  });
});
