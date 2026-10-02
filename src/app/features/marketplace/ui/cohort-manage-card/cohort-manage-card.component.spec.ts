import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { vi } from 'vitest';

import { CohortRole, CourseCohortItem } from '../../../courses/data-access/course-cohort.models';
import { CohortManageCardComponent } from './cohort-manage-card.component';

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

describe('CohortManageCardComponent', () => {
  let fixture: ComponentFixture<CohortManageCardComponent>;

  function element(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  async function render(item: CourseCohortItem): Promise<void> {
    await TestBed.configureTestingModule({
      imports: [CohortManageCardComponent],
      providers: [provideRouter([])],
    }).compileComponents();

    fixture = TestBed.createComponent(CohortManageCardComponent);
    fixture.componentRef.setInput('cohort', item);
    fixture.detectChanges();
  }

  it('renders courseBaseName, status badge and the formatted period', async () => {
    await render(cohort());

    expect(element().textContent).toContain('Programación IV');
    expect(element().querySelector('generic-badge')?.textContent).toContain('Activa');
    expect(element().textContent).toContain('01/03/2026 — 31/07/2026');
  });

  it('links an eligible cohort to its manage page', async () => {
    await render(cohort());
    const router = TestBed.inject(Router);
    const navigateSpy = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);

    const button = element().querySelector<HTMLButtonElement>('generic-button button');
    expect(button).not.toBeNull();
    button?.click();

    expect(navigateSpy).toHaveBeenCalledTimes(1);
    expect(navigateSpy.mock.calls[0]?.[0].toString()).toBe('/marketplace/manage/c-1');
  });

  it('shows "Archivado" and no action for an archived cohort', async () => {
    await render(cohort({ status: 'ARCHIVED' }));

    expect(element().querySelector('generic-button')).toBeNull();
    expect(element().textContent).toContain('Archivado');
  });

  it('shows "Solo lectura" and no action for a read-only professor', async () => {
    await render(cohort({ professorRole: CohortRole.ReadOnlyProfessor }));

    expect(element().querySelector('generic-button')).toBeNull();
    expect(element().textContent).toContain('Solo lectura');
  });

  it('makes the eligible action keyboard-reachable with an accessible name', async () => {
    await render(cohort());

    // GenericButton has no attribute passthrough to its inner <button>, so the
    // accessible name is the visible label rendered inside it.
    const button = element().querySelector<HTMLButtonElement>('generic-button button');
    expect(button?.textContent?.trim()).toBe('Gestionar vitrina');
    expect(button?.tabIndex).not.toBe(-1);
  });

  it('shows the user role in the cohort as a secondary badge', async () => {
    await render(cohort({ professorRole: CohortRole.Manager }));

    const badges = element().querySelectorAll('generic-badge');
    expect(badges.length).toBe(2);
    expect(badges[1]?.textContent).toContain('Gestor');
  });

  it('uses the configured display name and keeps the course base name as subtitle', async () => {
    await render(cohort({ settings: { displayName: 'Comisión 3K1', color: '#3A86FF' } }));

    expect(element().querySelector('.course-name')?.textContent).toContain('Comisión 3K1');
    expect(element().querySelector('.course-base-name')?.textContent).toContain('Programación IV');
    const card = element().querySelector<HTMLElement>('.cohort-manage-card');
    expect(card?.classList).toContain('has-color');
    expect(card?.style.getPropertyValue('--cohort-color')).toBe('#3A86FF');
  });

  it('shows the modality only when it is configured', async () => {
    await render(cohort({ settings: { modality: 'HYBRID' } }));
    expect(element().textContent).toContain('Modalidad');
    expect(element().textContent).toContain('Híbrida');

    TestBed.resetTestingModule();
    await render(cohort());
    expect(element().textContent).not.toContain('Modalidad');
  });

  it('keeps every dt and dd as direct children of their group inside the <dl>', async () => {
    await render(cohort({ settings: { modality: 'VIRTUAL' } }));

    const groups = Array.from(element().querySelectorAll('dl.card-body > div'));
    expect(groups.length).toBeGreaterThan(0);
    for (const group of groups) {
      const tags = Array.from(group.children).map(child => child.tagName);
      expect(tags.every(tag => tag === 'DT' || tag === 'DD')).toBe(true);
    }
  });

  describe('title link', () => {
    it('takes a professor to the manage page of an eligible cohort', async () => {
      await render(cohort());

      const link = element().querySelector<HTMLAnchorElement>('.course-name a.title-link');
      expect(link?.getAttribute('href')).toBe('/marketplace/manage/c-1');
    });

    it('is not a link for a cohort the professor cannot manage', async () => {
      await render(cohort({ status: 'ARCHIVED' }));

      expect(element().querySelector('.course-name a')).toBeNull();
      expect(element().querySelector('.course-name')?.textContent).toContain('Programación IV');
    });
  });

  describe('enter mode', () => {
    async function renderEnter(item: CourseCohortItem): Promise<void> {
      await render(item);
      fixture.componentRef.setInput('mode', 'enter');
      fixture.componentRef.setInput('summary', null);
      fixture.detectChanges();
    }

    it('offers "Entrar al mercado" to the course market, from the button and the title', async () => {
      await renderEnter(cohort({ professorRole: CohortRole.ReadOnlyProfessor }));

      const button = element().querySelector<HTMLButtonElement>('generic-button button');
      expect(button?.textContent?.trim()).toBe('Entrar al mercado');
      const link = element().querySelector<HTMLAnchorElement>('.course-name a.title-link');
      expect(link?.getAttribute('href')).toBe('/marketplace/course/c-1');
      expect(element().textContent).not.toContain('Gestionar vitrina');
      expect(element().textContent).not.toContain('Solo lectura');
    });

    it('hides the role badge and the vitrina summary meant for professors', async () => {
      await renderEnter(cohort({ professorRole: CohortRole.Manager }));

      expect(element().querySelectorAll('generic-badge').length).toBe(1);
      expect(element().querySelector('.summary-chip')).toBeNull();
    });

    it('shows the marketplace hero chip in enter mode', async () => {
      await renderEnter(cohort());

      const heroChip = element().querySelector('.market-hero-chip');
      expect(heroChip).not.toBeNull();
      expect(heroChip?.textContent).toContain('Vitrina del curso');
      expect(heroChip?.textContent).toContain('Canjeá tus monedas');
    });
  });

  it('labels the card region with its title', async () => {
    await render(cohort());

    const card = element().querySelector('article');
    const titleId = card?.getAttribute('aria-labelledby');
    expect(titleId).toBe('cohort-manage-title-c-1');
    expect(element().querySelector(`#${titleId}`)?.textContent).toContain('Programación IV');
  });

  describe('course progress', () => {
    beforeEach(() => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date(2026, 9, 1, 12, 0));
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    it('shows an ongoing cohort with its percent and the days left', async () => {
      await render(cohort({ startDate: '2026-09-01', endDate: '2026-10-31' }));

      const bar = element().querySelector('generic-progress [role="progressbar"]');
      expect(bar?.getAttribute('aria-valuenow')).toBe('50');
      expect(element().textContent).toContain('En curso · faltan 30 días');
    });

    it('shows when an upcoming cohort starts', async () => {
      await render(cohort({ startDate: '2026-10-11', endDate: '2026-12-01' }));

      expect(element().textContent).toContain('Empieza en 10 días');
    });

    it('shows a finished cohort as "Finalizada"', async () => {
      await render(cohort({ startDate: '2026-03-01', endDate: '2026-07-31' }));

      expect(element().textContent).toContain('Finalizada');
    });

    for (const status of ['ARCHIVED', 'DRAFT'] as const) {
      it(`hides the progress of a ${status} cohort even if its period is still running`, async () => {
        await render(cohort({ status, startDate: '2026-09-01', endDate: '2026-10-31' }));

        expect(element().querySelector('generic-progress')).toBeNull();
        expect(element().textContent).not.toContain('En curso');
      });
    }

    it('omits the progress when the period is malformed', async () => {
      await render(cohort({ startDate: '', endDate: '' }));

      expect(element().querySelector('generic-progress')).toBeNull();
    });
  });

  describe('vitrina summary', () => {
    async function renderWithSummary(summary: unknown): Promise<void> {
      await render(cohort());
      fixture.componentRef.setInput('summary', summary);
      fixture.detectChanges();
    }

    it('is hidden when no summary was given (loading)', async () => {
      await render(cohort());

      expect(element().querySelector('.summary-chip')).toBeNull();
    });

    it('shows active offers, paused or expired ones and the last update', async () => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date(2026, 9, 1, 12, 0));
      try {
        await renderWithSummary({
          courseId: 'c-1',
          activeOffers: 4,
          inactiveOffers: 2,
          lastUpdatedAt: '2026-09-30T10:00:00',
        });
      } finally {
        vi.useRealTimers();
      }

      const chip = element().querySelector('.summary-chip')?.textContent ?? '';
      expect(chip).toContain('Vitrina');
      expect(chip).toContain('4 ofertas activas');
      expect(chip).toContain('2 pausadas o vencidas');
      expect(chip).toContain('Actualizada ayer');
    });

    it('says the vitrina is empty when nothing is published', async () => {
      await renderWithSummary({
        courseId: 'c-1',
        activeOffers: 0,
        inactiveOffers: 0,
        lastUpdatedAt: null,
      });

      const chip = element().querySelector('.summary-chip')?.textContent ?? '';
      expect(chip).toContain('Sin ofertas publicadas');
      expect(chip).not.toContain('pausadas');
    });

    it('shows a dash when the summary is unavailable', async () => {
      await renderWithSummary(null);

      expect(element().querySelector('.summary-chip')?.textContent).toContain('—');
    });
  });

  it('makes the blocked label reachable as accessible text, not a hidden node', async () => {
    await render(cohort({ status: 'ARCHIVED' }));

    const label = element().querySelector('.manage-block-label');
    expect(label?.getAttribute('aria-hidden')).toBeNull();
    expect(label?.textContent).toContain('Archivado');
  });
});
