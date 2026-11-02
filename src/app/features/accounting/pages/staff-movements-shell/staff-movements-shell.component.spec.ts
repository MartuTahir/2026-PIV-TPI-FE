import { Component } from '@angular/core';
import { Router, provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { provideFakeI18n } from '../../../../core/i18n/i18n-testing';
import { StaffMovementsShellComponent } from './staff-movements-shell.component';

@Component({ template: '' })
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
                { path: 'ranking/:id', component: ScreenStubComponent },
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

  const buttons = (host: HTMLElement): HTMLButtonElement[] =>
    Array.from(host.querySelectorAll<HTMLButtonElement>('generic-segmented button'));

  it('goes to the ranking of the course and back to its economy', async () => {
    const { host, router } = await open('/courses/c1/market/movements');
    expect(buttons(host).length).toBe(2);

    buttons(host)[1].click();
    await new Promise(resolve => setTimeout(resolve));
    expect(router.url).toBe('/courses/c1/market/movements/ranking/c1');

    buttons(host)[0].click();
    await new Promise(resolve => setTimeout(resolve));
    expect(router.url).toBe('/courses/c1/market/movements');
  });
});
