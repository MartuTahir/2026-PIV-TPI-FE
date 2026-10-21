import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { RouterLink, provideRouter } from '@angular/router';

import { GenericBadge, GenericButtonStyle, GenericProgress, GenericTooltip } from '@2026-p4-fe/ui';
import { vi } from 'vitest';

import { FakeResizeObserver } from '../../../../core/testing/fake-resize-observer';

import { CohortRole, CourseCohortItem } from '../../../courses/data-access/course-cohort.models';
import { CohortCatalogSummaryState } from '../../data-access/catalog-summary.models';
import { VitrinaCardComponent } from './vitrina-card.component';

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

describe('VitrinaCardComponent', () => {
  function buttonVariant(): string | undefined {
    return fixture.debugElement
      .query(By.directive(GenericButtonStyle))
      ?.injector.get(GenericButtonStyle)
      .variant();
  }

  let fixture: ComponentFixture<VitrinaCardComponent>;

  function render(item: CourseCohortItem, summary?: CohortCatalogSummaryState): HTMLElement {
    fixture.componentRef.setInput('cohort', item);
    fixture.componentRef.setInput('summary', summary);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 4, 1));
    FakeResizeObserver.latest = undefined;
    vi.stubGlobal('ResizeObserver', FakeResizeObserver);
    await TestBed.configureTestingModule({
      imports: [VitrinaCardComponent],
      providers: [provideSpanishI18n(), provideRouter([])],
    }).compileComponents();
    fixture = TestBed.createComponent(VitrinaCardComponent);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('links the name to the cohort catalog and shows an Activa badge', () => {
    const el = render(cohort());

    expect(el.querySelector('.vit-name a')?.getAttribute('href')).toBe('/marketplace/manage/c-1');
    expect(el.querySelector('generic-badge')?.textContent).toContain('Activa');
    expect(
      fixture.debugElement.query(By.directive(GenericBadge)).injector.get(GenericBadge).tone(),
    ).toBe('success');
  });

  it('offers the full name in a tooltip only once the title is clamped', () => {
    const el = render(cohort({ courseBaseName: 'Programación IV con un nombre muy largo' }));
    const tooltip = fixture.debugElement
      .query(By.directive(GenericTooltip))
      .injector.get(GenericTooltip);
    const link = el.querySelector<HTMLElement>('.vit-name a')!;

    expect(link.closest('generic-tooltip')).not.toBeNull();
    expect(tooltip.text()).toBe('Programación IV con un nombre muy largo');
    expect(tooltip.disabled()).toBe(true);

    Object.defineProperty(link, 'scrollHeight', { configurable: true, value: 63 });
    Object.defineProperty(link, 'clientHeight', { configurable: true, value: 42 });
    FakeResizeObserver.latest?.report();
    fixture.detectChanges();

    expect(tooltip.disabled()).toBe(false);
  });

  it('keeps the blocks in the same order on every card', () => {
    const el = render(cohort(), {
      courseId: 'c-1',
      activeOffers: 2,
      inactiveOffers: 0,
      lastUpdatedAt: null,
    });

    expect(
      Array.from(el.querySelector('.vit-card')!.children).map(child => child.className),
    ).toEqual(['vit-head', 'vit-stock', 'vit-period', 'vit-progress', 'vit-cta']);
  });

  it('shows the period with an en dash and the professor role', () => {
    const el = render(cohort({ professorRole: CohortRole.Manager }));

    expect(el.querySelector('.vit-period')?.textContent).toContain('01/03/2026 – 31/07/2026');
    expect(el.querySelector('.vit-role')?.textContent?.trim()).toBe('Gestor');
    expect(el.textContent).not.toContain('Solo lectura');
  });

  it('has the kit studs frame and a gold, label-less progress bar', () => {
    const el = render(cohort());
    const bar = fixture.debugElement
      .query(By.directive(GenericProgress))
      .injector.get(GenericProgress);

    expect(el.querySelector('.vit-card')?.classList).toContain('tpi-studs');
    expect(bar.tone()).toBe('gold');
    expect(el.querySelector('generic-progress')?.textContent).not.toContain('Avance de la cursada');
  });

  it('bolds only the numbers of the offers summary', () => {
    const el = render(cohort(), {
      courseId: 'c-1',
      activeOffers: 6,
      inactiveOffers: 1,
      lastUpdatedAt: null,
    });

    expect(Array.from(el.querySelectorAll('.vit-stock b')).map(b => b.textContent)).toEqual([
      '6',
      '1',
    ]);
    expect(el.querySelector('.vit-stock')?.textContent).toContain('1 pausada o vencida');
  });

  it('invites to publish when the vitrina has no offers', () => {
    const el = render(cohort(), {
      courseId: 'c-1',
      activeOffers: 0,
      inactiveOffers: 0,
      lastUpdatedAt: null,
    });

    expect(el.querySelector('.vit-stock')?.textContent).toContain('Todavía no publicaste ofertas');
    expect(el.querySelector('.vit-cta a')?.textContent).toContain('Armar vitrina');
    expect(buttonVariant()).toBe('primary');
  });

  it('summarizes active and paused offers and when it was updated', () => {
    const today = new Date();
    const iso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    const el = render(cohort(), {
      courseId: 'c-1',
      activeOffers: 3,
      inactiveOffers: 2,
      lastUpdatedAt: iso,
    });

    expect(el.querySelector('.vit-stock')?.textContent).toContain('3 ofertas activas');
    expect(el.querySelector('.vit-stock')?.textContent).toContain('2 pausadas');
    expect(el.querySelector('.vit-stock')?.textContent).toContain('Actualizada hoy');
    expect(el.querySelector('.vit-cta a')?.textContent).toContain('Gestionar vitrina');
    expect(buttonVariant()).toBe('secondary');
  });

  it('shows a dash when the summary is unavailable and keeps an empty block while it loads', () => {
    expect(render(cohort(), null).querySelector('.vit-stock')?.textContent).toContain('—');
    expect(render(cohort(), undefined).querySelector('.vit-stock')?.textContent?.trim()).toBe('');
  });

  describe('course progress', () => {
    function progressText(item: CourseCohortItem): string {
      return render(item).querySelector('.vit-progress-text')?.textContent?.trim() ?? '';
    }

    it('counts the days left of an ongoing cohort', () => {
      const el = render(cohort());

      expect(el.querySelector('.vit-progress-text')?.textContent).toContain(
        'En curso · faltan 91 días',
      );
      expect(el.querySelector('generic-progress')).not.toBeNull();
    });

    it('announces the start date of a draft cohort', () => {
      expect(
        progressText(cohort({ status: 'DRAFT', startDate: '2027-03-01', endDate: '2027-07-31' })),
      ).toBe('Arranca el 01/03/2027');
    });

    it('formats the start date when the backend sends a datetime', () => {
      expect(
        progressText(
          cohort({
            status: 'DRAFT',
            startDate: '2027-03-01T00:00:00',
            endDate: '2027-07-31T00:00:00',
          }),
        ),
      ).toBe('Arranca el 01/03/2027');
    });

    it('says the course is over for an archived cohort', () => {
      expect(progressText(cohort({ status: 'ARCHIVED' }))).toBe('Cursada terminada');
    });
  });

  it('marks a cohort that cannot be managed as read-only and offers to view its vitrina', () => {
    for (const item of [
      cohort({ professorRole: CohortRole.ReadOnlyProfessor }),
      cohort({ status: 'ARCHIVED' }),
    ]) {
      const el = render(item);
      const cta = el.querySelector('.vit-cta a');

      expect(el.querySelector('.vit-tags')?.textContent).toContain('Solo lectura');
      expect(cta?.textContent).toContain('Ver vitrina');
      expect(cta?.textContent).not.toContain('Gestionar');
      expect(buttonVariant()).toBe('ghost');
      expect(cta?.querySelector('generic-icon')).not.toBeNull();
      const link = fixture.debugElement.query(By.css('.vit-cta a')).injector.get(RouterLink);
      expect(link.urlTree?.toString()).toBe('/marketplace/manage/c-1');
      expect(el.querySelector('.vit-name a')?.getAttribute('href')).toBe('/marketplace/manage/c-1');
    }
  });

  it('marks the list layout', () => {
    fixture.componentRef.setInput('view', 'list');
    const el = render(cohort());

    expect(el.querySelector('.vit-card')?.classList).toContain('is-list');
  });
});
