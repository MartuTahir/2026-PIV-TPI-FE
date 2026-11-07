import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';

import { GenericTable } from '@2026-p4-fe/ui';

import { expect, vi } from 'vitest';

import { provideSystemSettingsTesting } from '../../../../../../core/config/system-settings/system-settings.testing';
import { provideSpanishI18n } from '../../../../../../core/i18n/i18n-testing';
import { ManualAlert } from '../../data-access/alerts.models';
import { ManualAlertsListComponent } from './manual-alerts-list.component';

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

  it('loadingWithNothingToShow_showsTheLoadingNotTheEmptyState', () => {
    // GIVEN the page is read again after a failure, so no rows are held
    fixture.componentRef.setInput('alerts', []);
    fixture.componentRef.setInput('loading', true);

    // WHEN
    fixture.detectChanges();

    // THEN a loading status, never "there are no manual alerts" while the list is on its way
    expect(root().querySelector('[role="status"]')).not.toBeNull();
    expect(root().textContent).not.toContain('Todavía no se enviaron alertas manuales');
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
    expect(first['noticesText']).toBe('2 avisos');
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
    expect(component.rows()[0]['noticesText']).toBe('1 aviso');
  });

  it('columns_onlyTheColumnsTheBackendOrders_areSortable', () => {
    // GIVEN / WHEN
    fixture.componentRef.setInput('alerts', [alert(1)]);
    fixture.detectChanges();

    // THEN: the course and the author are names of other services; the recipients a label
    expect(
      component
        .columns()
        .filter(column => column.sortable)
        .map(column => column.key),
    ).toEqual(['title', 'notices', 'sentAt']);
  });

  it('rows_sortableCells_holdWhatTheBackendSortsByAndTheTemplateShowsTheWords', () => {
    // GIVEN
    fixture.componentRef.setInput('alerts', [alert(1, { noticesCount: 2 })]);

    // WHEN
    fixture.detectChanges();

    // THEN
    const [row] = component.rows();
    expect(row['title']).toBe('Aviso 1');
    expect(row['notices']).toBe(2);
    expect(row['sentAt']).toBe('2026-10-21T18:00:00Z');
    const text = root().querySelector('generic-table')?.textContent ?? '';
    expect(text).toContain('2 avisos');
    expect(text).not.toContain('2026-10-21T18:00:00Z');
  });

  it('sortChange_everyMappedColumn_emitsItsWireFieldAndTheOthersNothing', () => {
    // GIVEN
    fixture.componentRef.setInput('alerts', [alert(1)]);
    fixture.detectChanges();
    const sent: string[] = [];
    component.sortChange.subscribe((sort: string) => sent.push(sort));
    const table = fixture.debugElement.query(By.directive(GenericTable));

    // WHEN
    table.triggerEventHandler('sortChange', { key: 'title', direction: 'asc' });
    table.triggerEventHandler('sortChange', { key: 'notices', direction: 'desc' });
    table.triggerEventHandler('sortChange', { key: 'sentAt', direction: 'desc' });
    table.triggerEventHandler('sortChange', { key: 'course', direction: 'asc' });
    table.triggerEventHandler('sortChange', { key: 'author', direction: 'asc' });

    // THEN
    expect(sent).toEqual(['title,asc', 'notices_count,desc', 'created_at,desc']);
  });

  it('sortChange_everyMappedColumnInTheOtherDirection_emitsItsWireField', () => {
    // GIVEN
    fixture.componentRef.setInput('alerts', [alert(1)]);
    fixture.detectChanges();
    const sent: string[] = [];
    component.sortChange.subscribe((sort: string) => sent.push(sort));
    const table = fixture.debugElement.query(By.directive(GenericTable));

    // WHEN
    table.triggerEventHandler('sortChange', { key: 'title', direction: 'desc' });
    table.triggerEventHandler('sortChange', { key: 'notices', direction: 'asc' });
    table.triggerEventHandler('sortChange', { key: 'sentAt', direction: 'asc' });

    // THEN
    expect(sent).toEqual(['title,desc', 'notices_count,asc', 'created_at,asc']);
  });

  it('table_hasACaption', () => {
    // GIVEN / WHEN
    fixture.componentRef.setInput('alerts', [alert(1)]);
    fixture.detectChanges();

    // THEN
    expect(root().textContent).toContain('Alertas manuales enviadas');
  });

  it('renders the server window without slicing it again', () => {
    fixture.componentRef.setInput('alerts', [alert(10), alert(11)]);
    fixture.componentRef.setInput('total', 12);
    fixture.componentRef.setInput('page', 1);
    fixture.detectChanges();
    expect(component.visible().map(row => row.id)).toEqual(['ma-10', 'ma-11']);
    expect(root().querySelector('generic-pagination')).not.toBeNull();
    expect(component.page()).toBe(1);
  });
});
