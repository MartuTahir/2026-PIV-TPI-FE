import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { describe, expect, it } from 'vitest';

import { provideFakeI18n } from '../../i18n/i18n-testing';
import { BreadcrumbService } from './breadcrumb.service';

@Component({ template: '' })
class PageStub {}

describe('BreadcrumbService', () => {
  const setup = (): { service: BreadcrumbService; router: Router } => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          {
            path: 'courses',
            children: [
              { path: '', component: PageStub, title: 'Mis cursos' },
              { path: ':id/settings', component: PageStub, title: 'Ajustes' },
            ],
          },
          { path: 'other', component: PageStub },
          { path: 'dashboard', component: PageStub },
        ]),
        provideFakeI18n({ 'navbar.items.courses': 'Cursos' }),
      ],
    });
    return { service: TestBed.inject(BreadcrumbService), router: TestBed.inject(Router) };
  };

  it('starts with the shell section and adds the titled routes after it', async () => {
    const { service, router } = setup();
    await router.navigateByUrl('/courses/7/settings');

    expect(service.items().map(item => item.label)).toEqual(['Cursos', 'Ajustes']);
  });

  it('does not repeat a title already said by the section', async () => {
    const { service, router } = setup();
    await router.navigateByUrl('/courses');

    expect(service.items().map(item => item.label)).toEqual(['Cursos', 'Mis cursos']);
  });

  it('leaves out the section that is the role home', async () => {
    const { service, router } = setup();
    await router.navigateByUrl('/dashboard');

    expect(service.items()).toEqual([]);
  });

  it('is empty on a route with no section and no title', async () => {
    const { service, router } = setup();
    await router.navigateByUrl('/other');

    expect(service.items()).toEqual([]);
  });

  it('appends the crumbs a page binds after the route ones', async () => {
    const { service, router } = setup();
    await router.navigateByUrl('/courses');
    TestBed.runInInjectionContext(() =>
      service.bindPageCrumbs(() => [{ label: 'Programación IV' }]),
    );
    expect(service.items().at(-1)?.label).toBe('Programación IV');
  });
});
