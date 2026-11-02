import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';

import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { Route, Router, provideRouter } from '@angular/router';
import { it, vi } from 'vitest';

import { GenericDropdown, GenericTooltip } from '@2026-p4-fe/ui';

import { BreadcrumbService } from '../../../../core/layout/breadcrumb/breadcrumb.service';
import { MarketHeaderDataService } from '../../data-access/market-header-data.service';
import { CourseMarketHeaderComponent } from './course-market-header.component';

@Component({ template: '' })
class BlankPageComponent {}

describe('CourseMarketHeaderComponent', () => {
  let fixture: ComponentFixture<CourseMarketHeaderComponent>;

  function element(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  function nav(): HTMLElement | null {
    return element().querySelector('nav[aria-label="Secciones del mercado del curso"]');
  }

  function tabs(): HTMLAnchorElement[] {
    return Array.from(nav()?.querySelectorAll<HTMLAnchorElement>('a') ?? []);
  }

  function walletText(): string | undefined {
    return element().querySelector('a.wallet')?.textContent?.replace(/\s+/g, ' ').trim();
  }

  async function render(
    courseName: string | null,
    inputs: Record<string, unknown> = {},
    url = '/courses/c-1/market',
    routes: Route[] = [{ path: '**', component: BlankPageComponent }],
  ): Promise<void> {
    await TestBed.configureTestingModule({
      imports: [CourseMarketHeaderComponent],
      providers: [provideSpanishI18n(), provideRouter(routes)],
    }).compileComponents();
    await TestBed.inject(Router).navigateByUrl(url);
    fixture = TestBed.createComponent(CourseMarketHeaderComponent);
    fixture.componentRef.setInput('courseId', 'c-1');
    fixture.componentRef.setInput('courseName', courseName);
    for (const [name, value] of Object.entries(inputs)) {
      fixture.componentRef.setInput(name, value);
    }
    fixture.detectChanges();
  }

  it('puts the course and its section before the title of the screen that hangs from them', async () => {
    await render('Programación IV', {}, '/courses/c-1/market/goals/g-1', [
      {
        path: 'courses/:courseId/market/goals/:goalId',
        title: 'Meta',
        component: BlankPageComponent,
      },
    ]);

    const labels = TestBed.inject(BreadcrumbService)
      .items()
      .map(item => item.label);

    expect(labels).toEqual(['Cursos', 'Programación IV', 'Mercado', 'Metas colaborativas', 'Meta']);
  });

  describe('under the market route, which is titled like the shell section', () => {
    const marketRoutes = (): Route[] => [
      {
        path: 'marketplace',
        title: 'Mercado',
        children: [
          { path: 'course/:courseId/catalog', component: BlankPageComponent },
          {
            path: 'course/:courseId/goals/:goalId',
            title: 'Meta',
            component: BlankPageComponent,
          },
        ],
      },
    ];

    it('ends the trail at the section, without the market route coming back after it', async () => {
      await render('Programación IV', {}, '/marketplace/course/c-1/catalog', marketRoutes());

      const labels = TestBed.inject(BreadcrumbService)
        .items()
        .map(item => item.label);

      expect(labels).toEqual(['Cursos', 'Programación IV', 'Mercado', 'Tienda']);
    });

    it('ends the trail at the goal detail, with the market once', async () => {
      await render('Programación IV', {}, '/marketplace/course/c-1/goals/g-1', marketRoutes());

      const labels = TestBed.inject(BreadcrumbService)
        .items()
        .map(item => item.label);

      expect(labels).toEqual([
        'Cursos',
        'Programación IV',
        'Mercado',
        'Metas colaborativas',
        'Meta',
      ]);
    });
  });

  it('shows the course hierarchy in every market section', async () => {
    await render('Curso uno');
    const breadcrumb = TestBed.inject(BreadcrumbService);
    expect(breadcrumb.items().map(item => item.label)).toEqual([
      'Cursos',
      'Curso uno',
      'Mercado',
      'Vitrina',
    ]);

    for (const section of fixture.componentInstance.sections) {
      await TestBed.inject(Router).navigateByUrl(`/courses/c-1/market/${section.path}`);
      expect(
        breadcrumb
          .items()
          .slice(0, 3)
          .map(item => item.label),
      ).toEqual(['Cursos', 'Curso uno', 'Mercado']);
    }
  });

  it('links ancestors to the course list, course and market showcase', async () => {
    await render('Curso uno', {}, '/courses/c-1/market/catalog');
    const breadcrumb = TestBed.inject(BreadcrumbService);
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl');
    const items = breadcrumb.items();
    items.forEach(item => breadcrumb.go(item));
    expect(navigate.mock.calls.map(call => call[0])).toEqual([
      '/courses',
      '/courses/c-1',
      '/courses/c-1/market',
    ]);
  });

  it('uses the course selector with the real course name', async () => {
    await render('Programaci\u00f3n IV');
    expect(element().querySelector('h1')?.textContent?.trim()).toBe(
      'Vitrina \u00b7 Programaci\u00f3n IV',
    );
    expect(element().querySelector('app-course-switcher')?.textContent).toContain(
      'Programación IV',
    );
  });

  it('switches real courses while keeping the current market section', async () => {
    await render(
      'Curso uno',
      { courses: [{ id: 'c-2', name: 'Curso dos' }] },
      '/courses/c-1/market/catalog',
    );
    const dropdown = fixture.debugElement
      .query(By.directive(GenericDropdown))
      .injector.get(GenericDropdown);
    dropdown.itemSelect.emit({ id: 'c-2', label: 'Curso dos' });
    await fixture.whenStable();
    expect(TestBed.inject(Router).url).toBe('/courses/c-2/market/catalog');
  });

  it('updates the accessible section when navigation changes to an offer detail', async () => {
    await render('Curso uno', {}, '/courses/c-1/market/catalog');
    await TestBed.inject(Router).navigateByUrl('/courses/c-1/market/offers/42');
    fixture.detectChanges();

    expect(element().querySelector('h1')?.textContent).toContain('Tienda · Curso uno');
    expect(tabs()[1]?.getAttribute('aria-current')).toBe('page');
  });

  it('names the current course on the trigger and lists only the other courses', async () => {
    await render(null, {
      courses: [
        { id: 'c-1', name: 'Curso uno' },
        { id: 'c-2', name: 'Curso dos' },
      ],
    });
    const dropdown = fixture.debugElement
      .query(By.directive(GenericDropdown))
      .injector.get(GenericDropdown);
    expect(dropdown.label()).toBe('Curso uno');
    expect(dropdown.items().map(item => item.id)).toEqual(['c-2']);
  });

  it('waits for the courses before showing the course switcher', async () => {
    await render('Curso uno', { coursesLoading: true });
    expect(element().querySelector('app-course-switcher')).toBeNull();

    fixture.componentRef.setInput('coursesLoading', false);
    fixture.componentRef.setInput('courses', [
      { id: 'c-1', name: 'Curso uno' },
      { id: 'c-2', name: 'Curso dos' },
    ]);
    fixture.detectChanges();
    expect(fixture.debugElement.query(By.directive(GenericDropdown))).not.toBeNull();
  });

  it('falls back to a generic name while the course is unknown', async () => {
    await render(null);

    expect(element().querySelector('h1')?.textContent).toContain('Curso');
  });

  describe('wallet chip', () => {
    function tooltip(): GenericTooltip {
      return fixture.debugElement.query(By.directive(GenericTooltip)).injector.get(GenericTooltip);
    }

    it('shows the plain coins of the course, with no tooltip, when nothing is reserved', async () => {
      await render('Programación IV', { balance: 1240, reservedBalance: 0 });

      const wallet = element().querySelector<HTMLAnchorElement>('a.wallet');
      expect(walletText()).toBe('1.240 monedas');
      expect(wallet?.getAttribute('href')).toBe('/accounting');
      expect(wallet?.querySelector('generic-item-icon')).not.toBeNull();
      expect(wallet?.querySelector('.reserved')).toBeNull();
      expect(tooltip().disabled()).toBe(true);
    });

    it('splits available and reserved coins, with the tooltip, when some are reserved', async () => {
      await render('Programación IV', { balance: 75, reservedBalance: 20 });

      expect(walletText()).toBe('75 disponibles 20 reservadas');
      expect(element().querySelector('a.wallet .reserved')?.textContent).toContain('20 reservadas');
      expect(element().querySelector('a.wallet .reserved generic-icon')).not.toBeNull();
      expect(tooltip().disabled()).toBe(false);
      expect(tooltip().text()).toContain('Las monedas reservadas');
    });

    it('never subtracts the reserved coins from the available ones', async () => {
      await render('Programación IV', { balance: 100, reservedBalance: 100 });

      expect(walletText()).toBe('100 disponibles 100 reservadas');
    });

    it('shows an empty wallet', async () => {
      await render('Programación IV', { balance: 0 });

      expect(walletText()).toBe('0 monedas');
    });

    it('is hidden while the balance is unknown or unavailable', async () => {
      await render('Programación IV');
      expect(element().querySelector('a.wallet')).toBeNull();

      fixture.componentRef.setInput('balance', null);
      fixture.detectChanges();
      expect(element().querySelector('a.wallet')).toBeNull();
    });
  });

  describe('wallet that could not be read', () => {
    const accountFailed = signal(true);
    const reloadAccount = vi.fn();

    async function renderWithAccount(): Promise<void> {
      await TestBed.configureTestingModule({
        imports: [CourseMarketHeaderComponent],
        providers: [
          provideSpanishI18n(),
          provideRouter([{ path: '**', component: BlankPageComponent }]),
          {
            provide: MarketHeaderDataService,
            useValue: { accountErrorOf: () => accountFailed(), reloadAccount },
          },
        ],
      }).compileComponents();
      await TestBed.inject(Router).navigateByUrl('/courses/c-1/market');
      fixture = TestBed.createComponent(CourseMarketHeaderComponent);
      fixture.componentRef.setInput('courseId', 'c-1');
      fixture.componentRef.setInput('courseName', 'Programación IV');
      fixture.detectChanges();
    }

    afterEach(() => {
      accountFailed.set(true);
      reloadAccount.mockClear();
    });

    it('says the balance could not be read and offers a retry, instead of dropping the chip', async () => {
      await renderWithAccount();

      expect(element().querySelector('a.wallet')).toBeNull();
      expect(element().textContent).toContain('No pudimos leer tu saldo');
      Array.from(element().querySelectorAll('button'))
        .find(button => button.textContent?.includes('Reintentar'))
        ?.click();
      expect(reloadAccount).toHaveBeenCalledTimes(1);
    });

    it('says nothing while the balance is only loading', async () => {
      accountFailed.set(false);
      await renderWithAccount();

      expect(element().textContent).not.toContain('No pudimos leer tu saldo');
    });
  });

  describe('section tabs', () => {
    it('uses the tab bar of the kit instead of a hand-made nav', async () => {
      await render('Programación IV');

      const bar = element().querySelector('generic-nav-tabs');

      expect(bar?.querySelector('nav')?.getAttribute('aria-label')).toBe(
        'Secciones del mercado del curso',
      );
      expect(bar?.querySelectorAll('a.tpi-tab').length).toBe(5);
      expect(element().querySelector('nav.tpi-tabs:not(generic-nav-tabs nav)')).toBeNull();
    });

    it('links every market section of the course inside a labelled nav', async () => {
      await render('Programación IV');

      expect(tabs().map(a => a.textContent?.trim())).toEqual([
        'Vitrina',
        'Tienda',
        'Subastas',
        'Metas colaborativas',
        'Cofres',
      ]);
      expect(tabs().map(a => a.getAttribute('href'))).toEqual([
        '/courses/c-1/market',
        '/courses/c-1/market/catalog',
        '/courses/c-1/market/auctions',
        '/courses/c-1/market/goals',
        '/courses/c-1/market/chests',
      ]);
      expect(tabs().every(a => a.classList.contains('tpi-tab'))).toBe(true);
      expect(nav()?.classList.contains('tpi-tabs')).toBe(true);
    });

    it('keeps the tabs centered, as before the kit tab bar', async () => {
      await render('Programación IV');

      expect(
        element().querySelector('generic-nav-tabs nav')?.classList.contains('tpi-tabs-center'),
      ).toBe(true);
    });

    it('marks only the current section with aria-current', async () => {
      await render('Programación IV', {}, '/courses/c-1/market/auctions');

      expect(tabs().map(a => a.getAttribute('aria-current'))).toEqual([
        null,
        null,
        'page',
        null,
        null,
      ]);
    });

    it('marks the vitrina as current at the course root, not in every section', async () => {
      await render('Programación IV');

      expect(tabs().map(a => a.getAttribute('aria-current'))).toEqual([
        'page',
        null,
        null,
        null,
        null,
      ]);
    });

    it('draws no icons on the tabs', async () => {
      await render('Programación IV');

      expect(tabs().every(a => a.querySelector('svg') === null)).toBe(true);
    });

    it.each([true, false])(
      'never renders the orders or inventory tabs (showInventory=%s)',
      async showInventory => {
        await render('Programación IV');
        fixture.componentRef.setInput('showInventory', showInventory);
        fixture.detectChanges();

        const hrefs = tabs().map(a => a.getAttribute('href') ?? '');
        expect(hrefs.length).toBe(5);
        expect(hrefs.filter(href => /\/(orders|inventory)$/.test(href))).toEqual([]);
      },
    );
  });
  describe('way back to the 3D world (#1369)', () => {
    function backLink(): HTMLAnchorElement | undefined {
      return Array.from(element().querySelectorAll<HTMLAnchorElement>('a')).find(
        link => link.textContent?.trim() === 'Volver a la unidad',
      );
    }

    it('links back to the unit the market was opened from, query included', async () => {
      await render('Programación IV', { returnTo: '/roadmap/play/c-1?unit=u2' });

      expect(backLink()?.getAttribute('href')).toBe('/roadmap/play/c-1?unit=u2');
      expect(backLink()?.querySelector('generic-icon')).not.toBeNull();
    });

    it('offers no way back when the market was not opened from the world', async () => {
      await render('Programación IV');

      expect(backLink()).toBeUndefined();
    });
  });
});
