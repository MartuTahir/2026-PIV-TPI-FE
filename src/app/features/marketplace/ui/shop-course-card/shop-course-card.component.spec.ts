import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';

import { GenericButton } from '@2026-p4-fe/ui';

import { CohortRole, CourseCohortItem } from '../../../courses/data-access/course-cohort.models';
import { ShopReach } from '../../data-access/shop-reach';
import { ShopCourseCardComponent } from './shop-course-card.component';

function cohort(overrides: Partial<CourseCohortItem> = {}): CourseCohortItem {
  return {
    id: 'c-1',
    courseBaseName: 'Programación IV',
    status: 'ACTIVE',
    startDate: '2026-03-01',
    endDate: '2026-07-31',
    professorRole: CohortRole.Professor,
    ...overrides,
  };
}

function flat(node: Element | null | undefined): string {
  return node?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
}

describe('ShopCourseCardComponent', () => {
  let fixture: ComponentFixture<ShopCourseCardComponent>;

  function render(
    reach: ShopReach,
    balance: number | null | undefined,
    view: 'cards' | 'list' = 'cards',
  ): HTMLElement {
    fixture.componentRef.setInput('cohort', cohort());
    fixture.componentRef.setInput('reach', reach);
    fixture.componentRef.setInput('balance', balance);
    fixture.componentRef.setInput('view', view);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  function cta(): { text: string; variant: string | undefined } {
    const debug = fixture.debugElement.query(By.directive(GenericButton));
    return {
      text: flat(debug.nativeElement as HTMLElement),
      variant: debug.injector.get(GenericButton).variant(),
    };
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ShopCourseCardComponent],
      providers: [provideRouter([])],
    }).compileComponents();
    fixture = TestBed.createComponent(ShopCourseCardComponent);
  });

  it('frames the course as a kit card whose name links to its market', () => {
    const el = render({ kind: 'empty' }, 0);

    expect(el.querySelector('article')?.classList).toContain('tpi-card');
    expect(el.querySelector('article')?.classList).toContain('tpi-studs');
    const link = el.querySelector('h2 a');
    expect(link?.textContent?.trim()).toBe('Programación IV');
    expect(link?.getAttribute('href')).toBe('/marketplace/course/c-1');
  });

  it('says how many offers the balance reaches', () => {
    const el = render({ kind: 'affordable', affordable: 2, total: 5 }, 120);

    expect(flat(el.querySelector('.vit-stock'))).toBe('Te alcanza para 2 de 5');
  });

  it('gives the cheapest price when none is affordable', () => {
    const el = render({ kind: 'cheapest', price: 60 }, 10);

    expect(flat(el.querySelector('.vit-stock'))).toBe('La más barata cuesta 60');
  });

  it('says there are no rewards, muted, when the vitrina is empty', () => {
    const stock = render({ kind: 'empty' }, 10).querySelector('.vit-stock');

    expect(flat(stock)).toBe('Sin recompensas publicadas');
    expect(stock?.querySelector('.muted')).not.toBeNull();
  });

  it('hides the reach line while it is pending', () => {
    expect(render({ kind: 'pending' }, 10).querySelector('.vit-stock')).toBeNull();
  });

  it('shows a dash with hidden text when the reach is unavailable', () => {
    const stock = render({ kind: 'unavailable' }, 10).querySelector('.vit-stock');

    expect(stock?.querySelector('span[aria-hidden="true"]')?.textContent).toBe('—');
    expect(stock?.querySelector('.visually-hidden')?.textContent).toContain('no disponibles');
  });

  it('shows the balance with the coin art, plural and singular', () => {
    const el = render({ kind: 'empty' }, 1250);

    expect(el.querySelector('.wallet-line generic-item-icon')).not.toBeNull();
    expect(flat(el.querySelector('.wallet-line'))).toBe('1.250 monedas');

    expect(flat(render({ kind: 'empty' }, 1).querySelector('.wallet-line'))).toBe('1 moneda');
  });

  it('hides the balance while loading and dashes it when unavailable', () => {
    expect(render({ kind: 'empty' }, undefined).querySelector('.wallet-line')).toBeNull();

    const line = render({ kind: 'empty' }, null).querySelector('.wallet-line');
    expect(line?.querySelector('span[aria-hidden="true"]')?.textContent).toBe('—');
    expect(line?.querySelector('.visually-hidden')?.textContent).toContain('Saldo no disponible');
  });

  it('enters the market with a secondary action when it has offers', () => {
    render({ kind: 'affordable', affordable: 1, total: 2 }, 100);

    expect(cta()).toEqual({ text: 'Entrar al mercado de Programación IV', variant: 'secondary' });
  });

  it('only views the market, with a ghost action, when it has no offers', () => {
    render({ kind: 'empty' }, 100);

    expect(cta()).toEqual({ text: 'Ver mercado de Programación IV', variant: 'ghost' });
  });

  it('keeps the entering action when the reach is unknown', () => {
    render({ kind: 'unavailable' }, null);

    expect(cta()).toEqual({ text: 'Entrar al mercado de Programación IV', variant: 'secondary' });
  });

  it('lays out as a compact row in list view', () => {
    expect(render({ kind: 'empty' }, 1, 'list').querySelector('article')?.classList).toContain(
      'is-list',
    );
    expect(render({ kind: 'empty' }, 1).querySelector('article')?.classList).not.toContain(
      'is-list',
    );
  });
});
