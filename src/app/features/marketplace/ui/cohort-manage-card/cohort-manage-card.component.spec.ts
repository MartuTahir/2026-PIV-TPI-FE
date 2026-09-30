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

  it('makes the blocked label reachable as accessible text, not a hidden node', async () => {
    await render(cohort({ status: 'ARCHIVED' }));

    const label = element().querySelector('.manage-block-label');
    expect(label?.getAttribute('aria-hidden')).toBeNull();
    expect(label?.textContent).toContain('Archivado');
  });
});
