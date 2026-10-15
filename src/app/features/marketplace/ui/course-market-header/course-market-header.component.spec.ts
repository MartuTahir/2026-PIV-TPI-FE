import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';

import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { Router, provideRouter } from '@angular/router';

import { GenericTooltip } from '@2026-p4-fe/ui';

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
    url = '/marketplace/course/c-1',
  ): Promise<void> {
    await TestBed.configureTestingModule({
      imports: [CourseMarketHeaderComponent],
      providers: [
        provideSpanishI18n(),
        provideRouter([{ path: '**', component: BlankPageComponent }]),
      ],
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

  it('shows the course in the breadcrumb and what the coins are for', async () => {
    await render('Programación IV');

    expect(element().querySelector('h1')?.textContent?.trim()).toBe('Programación IV');
    const crumbs = element().querySelector('nav.tpi-campus-breadcrumb');
    expect(crumbs?.textContent).toContain('Mercado');
    expect(crumbs?.querySelector('[aria-current="page"]')?.textContent?.trim()).toBe(
      'Programación IV',
    );
    expect(element().querySelector('a.back')).toBeNull();
    expect(element().textContent).toContain('Lo que compres acá se usa solo en este curso.');
  });

  it('no longer carries the kicker nor the "Cambiar curso" button', async () => {
    await render('Programación IV');

    expect(element().textContent).not.toContain('Mercado del curso');
    expect(element().textContent).not.toContain('Cambiar curso');
    expect(element().querySelector('generic-button')).toBeNull();
  });

  it('falls back to a generic name while the course is unknown', async () => {
    await render(null);

    expect(element().querySelector('h1')?.textContent).toContain('Curso');
  });

  describe('wallet chip', () => {
    it('shows the coins of the course and links to the bank', async () => {
      await render('Programación IV', { balance: 1240 });

      const wallet = element().querySelector<HTMLAnchorElement>('a.wallet');
      expect(wallet?.textContent?.replace(/\s+/g, ' ').trim()).toBe('1.240 monedas');
      expect(wallet?.getAttribute('href')).toBe('/accounting');
      expect(
        fixture.debugElement
          .query(By.directive(GenericTooltip))
          ?.injector.get(GenericTooltip)
          .text(),
      ).toBe('Ver movimientos en el Banco');
      expect(wallet?.querySelector('generic-item-icon')).not.toBeNull();
    });

    it('says "moneda" for a single coin and shows an empty wallet', async () => {
      await render('Programación IV', { balance: 1 });
      expect(walletText()).toBe('1 moneda');

      fixture.componentRef.setInput('balance', 0);
      fixture.detectChanges();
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

  describe('section tabs', () => {
    it('links every market section of the course inside a labelled nav', async () => {
      await render('Programación IV');

      expect(tabs().map(a => a.textContent?.trim())).toEqual([
        'Vitrina',
        'Subastas',
        'Metas colaborativas',
        'Mi inventario',
        'Mis compras',
      ]);
      expect(tabs().map(a => a.getAttribute('href'))).toEqual([
        '/marketplace/course/c-1',
        '/marketplace/course/c-1/auctions',
        '/marketplace/course/c-1/goals',
        '/marketplace/course/c-1/inventory',
        '/marketplace/course/c-1/orders',
      ]);
      expect(tabs().every(a => a.classList.contains('tpi-tab'))).toBe(true);
      expect(nav()?.classList.contains('tpi-tabs')).toBe(true);
    });

    it('marks only the current section with aria-current', async () => {
      await render('Programación IV', {}, '/marketplace/course/c-1/auctions');

      expect(tabs().map(a => a.getAttribute('aria-current'))).toEqual([
        null,
        'page',
        null,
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

    it('hides the inventory section when showInventory is false', async () => {
      await render('Programación IV');
      fixture.componentRef.setInput('showInventory', false);
      fixture.detectChanges();

      expect(tabs().map(a => a.textContent?.trim())).toEqual([
        'Vitrina',
        'Subastas',
        'Metas colaborativas',
      ]);
    });
  });
});
