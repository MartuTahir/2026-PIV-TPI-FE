import { Component } from '@angular/core';
import { Router, provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { provideFakeI18n } from '../../../../core/i18n/i18n-testing';
import { StaffMovementsShellComponent } from './staff-movements-shell.component';

@Component({ selector: 'app-screen-stub', template: '' })
class ScreenStubComponent {}

describe('StaffMovementsShellComponent', () => {
  async function open(url: string): Promise<{ host: HTMLElement; router: Router }> {
    TestBed.configureTestingModule({
      providers: [
        provideFakeI18n(),
        provideHttpClient(),
        provideHttpClientTesting(),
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
          ],
          withComponentInputBinding(),
        ),
      ],
    });
    const harness = await RouterTestingHarness.create(url);
    return { host: harness.routeNativeElement!, router: TestBed.inject(Router) };
  }

  it('shows the economy of the course, with no selector to the ranking', async () => {
    const { host } = await open('/courses/c1/market/movements');
    expect(host.querySelector('generic-segmented')).toBeNull();
    expect(host.querySelector('app-screen-stub')).not.toBeNull();
  });

  it('takes an old link to the ranking of the section back to the economy', async () => {
    const { router } = await open('/courses/c1/market/movements/ranking/c1');
    expect(router.url).toBe('/courses/c1/market/movements');
  });
});
