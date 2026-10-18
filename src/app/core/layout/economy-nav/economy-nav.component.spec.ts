import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import en from '../../../../assets/i18n/en.json';
import { I18nPort } from '../../i18n';
import { FakeI18nPort, provideSpanishI18n } from '../../i18n/i18n-testing';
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

  it('links the three sections of Economía in order', () => {
    expect(links().map(link => link.textContent?.trim())).toEqual([
      'Billetera',
      'Mercado',
      'Inventario',
    ]);
    expect(hrefOf('Billetera')).toBe('/accounting');
    expect(hrefOf('Mercado')).toBe('/marketplace');
    expect(hrefOf('Inventario')).toBe('/accounting/inventory');
  });

  it('marks only the current section with aria-current', () => {
    fixture.componentRef.setInput('current', 'inventory');
    fixture.detectChanges();

    const current = links().filter(link => link.getAttribute('aria-current') === 'page');
    expect(current.map(link => link.textContent?.trim())).toEqual(['Inventario']);
  });

  it('carries the course in the wallet and inventory links but not in the market one', () => {
    fixture.componentRef.setInput('course', 'course-node-api');
    fixture.detectChanges();

    expect(hrefOf('Billetera')).toBe('/accounting?course=course-node-api');
    expect(hrefOf('Inventario')).toBe('/accounting/inventory?course=course-node-api');
    expect(hrefOf('Mercado')).toBe('/marketplace');
  });

  it('names the nav and its sections in the language the student picked', () => {
    expect(host.querySelector('nav')?.getAttribute('aria-label')).toBe('Secciones de Economía');

    const english = new FakeI18nPort(flatten(en));
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      imports: [EconomyNavComponent],
      providers: [provideRouter([]), { provide: I18nPort, useValue: english }],
    });
    fixture = TestBed.createComponent(EconomyNavComponent);
    host = fixture.nativeElement as HTMLElement;
    fixture.componentRef.setInput('current', 'wallet');
    fixture.detectChanges();

    expect(host.querySelector('nav')?.getAttribute('aria-label')).toBe('Economy sections');
    expect(links().map(link => link.textContent?.trim())).toEqual([
      'Wallet',
      'Market',
      'Inventory',
    ]);
  });
});

/** Flattens a nested dictionary into dot-separated keys, e.g. `accounting.nav.wallet`. */
function flatten(node: unknown, prefix = ''): Record<string, string> {
  if (typeof node !== 'object' || node === null) return { [prefix]: String(node) };
  return Object.entries(node).reduce<Record<string, string>>(
    (flat, [key, value]) => ({ ...flat, ...flatten(value, prefix ? `${prefix}.${key}` : key) }),
    {},
  );
}
