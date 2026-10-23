import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { provideEnglishI18n, provideSpanishI18n } from '../../i18n/i18n-testing';
import { EconomyNavComponent } from './economy-nav.component';

describe('EconomyNavComponent', () => {
  let fixture: ComponentFixture<EconomyNavComponent>;
  let host: HTMLElement;

  const links = (): HTMLAnchorElement[] =>
    Array.from(host.querySelectorAll<HTMLAnchorElement>('nav a.tpi-tab'));
  const hrefOf = (label: string): string | null =>
    links()
      .find(link => link.textContent?.includes(label))
      ?.getAttribute('href') ?? null;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [EconomyNavComponent],
      providers: [provideRouter([]), provideSpanishI18n()],
    }).compileComponents();
    fixture = TestBed.createComponent(EconomyNavComponent);
    host = fixture.nativeElement as HTMLElement;
    fixture.componentRef.setInput('current', 'wallet');
    fixture.detectChanges();
  });

  it('links the wallet and the inventory of Economía in order, without a market tab', () => {
    expect(links().map(link => link.textContent?.trim())).toEqual(['Inventario', 'Equipamiento']);
    expect(hrefOf('Inventario')).toBe('/accounting');
    expect(hrefOf('Equipamiento')).toBe('/accounting/inventory');
  });

  it('marks only the current section with aria-current', () => {
    fixture.componentRef.setInput('current', 'inventory');
    fixture.detectChanges();

    const current = links().filter(link => link.getAttribute('aria-current') === 'page');
    expect(current.map(link => link.textContent?.trim())).toEqual(['Equipamiento']);
  });

  it('carries the course in the wallet and inventory links', () => {
    fixture.componentRef.setInput('course', 'course-node-api');
    fixture.detectChanges();

    expect(hrefOf('Inventario')).toBe('/accounting?course=course-node-api');
    expect(hrefOf('Equipamiento')).toBe('/accounting/inventory?course=course-node-api');
  });

  it('names the nav and its sections in the language the student picked', () => {
    expect(host.querySelector('nav')?.getAttribute('aria-label')).toBe('Secciones de Economía');

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      imports: [EconomyNavComponent],
      providers: [provideRouter([]), provideEnglishI18n()],
    });
    fixture = TestBed.createComponent(EconomyNavComponent);
    host = fixture.nativeElement as HTMLElement;
    fixture.componentRef.setInput('current', 'wallet');
    fixture.detectChanges();

    expect(host.querySelector('nav')?.getAttribute('aria-label')).toBe('Economy sections');
    expect(links().map(link => link.textContent?.trim())).toEqual(['Inventory', 'Equipment']);
  });
});
