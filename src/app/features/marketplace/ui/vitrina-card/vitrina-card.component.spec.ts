import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';

import { GenericBadge, GenericButton } from '@2026-p4-fe/ui';
import { vi } from 'vitest';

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
      .query(By.directive(GenericButton))
      ?.injector.get(GenericButton)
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
    await TestBed.configureTestingModule({
      imports: [VitrinaCardComponent],
      providers: [provideRouter([])],
    }).compileComponents();
    fixture = TestBed.createComponent(VitrinaCardComponent);
  });

  afterEach(() => vi.useRealTimers());

  it('links the name to the cohort catalog and shows an Activa badge', () => {
    const el = render(cohort());

    expect(el.querySelector('.vit-name a')?.getAttribute('href')).toBe('/marketplace/manage/c-1');
    expect(el.querySelector('generic-badge')?.textContent).toContain('Activa');
    expect(
      fixture.debugElement.query(By.directive(GenericBadge)).injector.get(GenericBadge).tone(),
    ).toBe('success');
  });

  it('shows the period and omits role and read-only hints', () => {
    const el = render(cohort({ professorRole: CohortRole.Professor }));

    expect(el.querySelector('.vit-period')?.textContent).toContain('01/03/2026');
    expect(el.textContent).not.toContain('Solo lectura');
    expect(el.querySelector('.vit-role')).toBeNull();
  });

  it('invites to publish when the vitrina has no offers', () => {
    const el = render(cohort(), {
      courseId: 'c-1',
      activeOffers: 0,
      inactiveOffers: 0,
      lastUpdatedAt: null,
    });

    expect(el.querySelector('.vit-stock')?.textContent).toContain('Todavía no publicaste ofertas');
    expect(el.querySelector('.vit-cta generic-button')?.textContent).toContain('Armar vitrina');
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
    expect(el.querySelector('.vit-cta generic-button')?.textContent).toContain('Gestionar vitrina');
    expect(buttonVariant()).toBe('secondary');
  });

  it('shows a dash when the summary is unavailable and nothing while it loads', () => {
    expect(render(cohort(), null).querySelector('.vit-stock')?.textContent).toContain('—');
    expect(render(cohort(), undefined).querySelector('.vit-stock')).toBeNull();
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

    it('says the course is over for an archived cohort', () => {
      expect(progressText(cohort({ status: 'ARCHIVED' }))).toBe('Cursada terminada');
    });
  });

  it('shows the block label instead of the CTA for a cohort that cannot be managed', () => {
    const el = render(cohort({ professorRole: CohortRole.ReadOnlyProfessor }));

    expect(el.querySelector('.vit-name a')).toBeNull();
    expect(el.querySelector('.vit-cta generic-button')).toBeNull();
    expect(el.querySelector('.vit-cta')?.textContent).toContain('Solo lectura');
  });

  it('marks the list layout', () => {
    fixture.componentRef.setInput('view', 'list');
    const el = render(cohort());

    expect(el.querySelector('.vit-card')?.classList).toContain('is-list');
  });
});
