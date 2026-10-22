import { ComponentFixture, TestBed } from '@angular/core/testing';

import { expect, vi } from 'vitest';

import { provideSystemSettingsTesting } from '../../../../../../core/config/system-settings/system-settings.testing';
import { provideSpanishI18n } from '../../../../../../core/i18n/i18n-testing';
import { ManualAlert } from '../../data-access/alerts.models';
import { MANUAL_ALERTS_PAGE_SIZE, ManualAlertsListComponent } from './manual-alerts-list.component';

describe('ManualAlertsListComponent', () => {
  let fixture: ComponentFixture<ManualAlertsListComponent>;
  let component: ManualAlertsListComponent;
  const root = (): HTMLElement => fixture.nativeElement as HTMLElement;

  function alert(index: number, overrides: Partial<ManualAlert> = {}): ManualAlert {
    return {
      id: `ma-${index}`,
      courseId: 'c-1',
      title: `Aviso ${index}`,
      message: `Mensaje ${index}`,
      recipients: 'ALL_COURSE',
      noticesCount: 3,
      createdBy: 'usr-1',
      createdAt: '2026-10-21T18:00:00Z',
      replayed: false,
      ...overrides,
    };
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ManualAlertsListComponent],
      providers: [provideSpanishI18n(), provideSystemSettingsTesting()],
    }).compileComponents();

    fixture = TestBed.createComponent(ManualAlertsListComponent);
    component = fixture.componentInstance;
  });

  it('noAlerts_showsTheEmptyStateWithNewAlert', () => {
    // GIVEN
    const create = vi.fn();
    component.create.subscribe(create);
    fixture.detectChanges();

    // WHEN
    const button = Array.from(root().querySelectorAll('generic-button')).find(
      candidate => candidate.textContent?.trim() === 'Nueva alerta',
    );
    button?.querySelector('button')?.click();

    // THEN
    expect(root().textContent).toContain('Todavía no se enviaron alertas manuales');
    expect(create).toHaveBeenCalledTimes(1);
  });

  it('rows_nameTheCourseTheAuthorAndTheReachNeverByIds', () => {
    // GIVEN
    fixture.componentRef.setInput('alerts', [
      alert(1, { recipients: 'SELECTED', noticesCount: 2 }),
      alert(2, { courseId: 'c-unknown', createdBy: 'usr-unknown' }),
    ]);
    fixture.componentRef.setInput('courseNames', new Map([['c-1', 'Algoritmos 2W2']]));
    fixture.componentRef.setInput('authorNames', new Map([['usr-1', 'Ana Paz']]));

    // WHEN
    fixture.detectChanges();

    // THEN
    const [first, second] = component.rows();
    expect(first['course']).toBe('Algoritmos 2W2');
    expect(first['author']).toBe('Ana Paz');
    expect(first['recipients']).toBe('Alumnos elegidos');
    expect(first['notices']).toBe('2 avisos');
    expect(second['course']).toBe('Curso sin nombre');
    expect(second['author']).toBe('Usuario sin nombre');
    expect(second['recipients']).toBe('Todo el curso');
    expect(root().textContent).toContain('Mensaje 1');
    expect(root().textContent).not.toContain('usr-unknown');
    expect(root().textContent).not.toContain('c-unknown');
  });

  it('notices_reachingOneStudent_useTheSingular', () => {
    // GIVEN
    fixture.componentRef.setInput('alerts', [alert(1, { noticesCount: 1 })]);

    // WHEN
    fixture.detectChanges();

    // THEN
    expect(component.rows()[0]['notices']).toBe('1 aviso');
  });

  it('table_hasACaption', () => {
    // GIVEN / WHEN
    fixture.componentRef.setInput('alerts', [alert(1)]);
    fixture.detectChanges();

    // THEN
    expect(root().textContent).toContain('Alertas manuales enviadas');
  });

  it('moreThanAPage_paginatesTenRowsAndKeepsThePageWhileItExists', () => {
    // GIVEN
    const many = Array.from({ length: MANUAL_ALERTS_PAGE_SIZE + 3 }, (_, index) => alert(index));
    fixture.componentRef.setInput('alerts', many);
    fixture.detectChanges();
    expect(root().querySelector('generic-pagination')).not.toBeNull();
    expect(component.visible().length).toBe(MANUAL_ALERTS_PAGE_SIZE);

    // WHEN
    component.page.set(1);
    fixture.componentRef.setInput('alerts', [...many, alert(99)]);
    fixture.detectChanges();

    // THEN
    expect(component.page()).toBe(1);
    expect(component.visible().map(row => row.id)).toEqual(['ma-10', 'ma-11', 'ma-12', 'ma-99']);
  });

  it('listShrinksBelowThePage_fallsBackToTheLastPage', () => {
    // GIVEN
    fixture.componentRef.setInput(
      'alerts',
      Array.from({ length: MANUAL_ALERTS_PAGE_SIZE + 1 }, (_, index) => alert(index)),
    );
    fixture.detectChanges();
    component.page.set(1);

    // WHEN
    fixture.componentRef.setInput('alerts', [alert(1)]);
    fixture.detectChanges();

    // THEN
    expect(component.page()).toBe(0);
    expect(root().querySelector('generic-pagination')).toBeNull();
  });
});
