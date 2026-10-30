import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';

import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { Route, Router, provideRouter } from '@angular/router';
import { it, vi } from 'vitest';

import { GenericDropdown, GenericTooltip } from '@2026-p4-fe/ui';

import { BreadcrumbService } from '../../../../core/layout/breadcrumb/breadcrumb.service';
import { CourseMarketHeaderComponent } from './course-market-header.component';

@Component({ template: '' })
class BlankPageComponent {}

describe('CourseMarketHeaderComponent', () => {
  let fixture: ComponentFixture<CourseMarketHeaderComponent>;

  function element(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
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

  it('adds no crumbs: the course layout routes already name the course and the market', async () => {
    await render('Curso uno', {}, '/courses/c-1/market/catalog');

    // Only the shell section of the URL is left; this test router has no course layout.
    expect(
      TestBed.inject(BreadcrumbService)
        .items()
        .map(item => item.label),
    ).toEqual(['Mis cursos']);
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
      // The wallet opens on this course, not on whichever one comes first.
      expect(wallet?.getAttribute('href')).toBe('/accounting?course=c-1');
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

  it('draws no section tabs: the store is one page', async () => {
    await render('Programación IV');

    expect(element().querySelector('nav')).toBeNull();
  });

  it('keeps the organization when switching courses under /o/:slug', async () => {
    await render(
      'Curso uno',
      { courses: [{ id: 'c-2', name: 'Curso dos' }] },
      '/o/tup/courses/c-1/market/auctions',
    );
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const dropdown = fixture.debugElement
      .query(By.directive(GenericDropdown))
      .injector.get(GenericDropdown);
    dropdown.itemSelect.emit({ id: 'c-2', label: 'Curso dos' });

    expect(navigate).toHaveBeenCalledWith(['/o/tup/courses', 'c-2', 'market', 'auctions']);
  });
});
