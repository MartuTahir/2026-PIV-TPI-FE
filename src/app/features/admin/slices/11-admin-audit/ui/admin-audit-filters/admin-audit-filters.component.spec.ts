import { outputToObservable } from '@angular/core/rxjs-interop';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideSpanishI18n } from '../../../../../../core/i18n/i18n-testing';
import { AuditFilters, EMPTY_AUDIT_FILTERS } from '../../data-access/admin-audit.models';
import {
  AdminAuditFiltersComponent,
  FUTURE_DATE_KEY,
  INVERTED_RANGE_KEY,
  calculatePeriodBounds,
} from './admin-audit-filters.component';

describe('AdminAuditFiltersComponent', () => {
  let fixture: ComponentFixture<AdminAuditFiltersComponent>;
  let component: AdminAuditFiltersComponent;
  let emitted: AuditFilters[];

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AdminAuditFiltersComponent],
      providers: [provideSpanishI18n()],
    }).compileComponents();
    fixture = TestBed.createComponent(AdminAuditFiltersComponent);
    component = fixture.componentInstance;
    emitted = [];
    outputToObservable(component.filtersApplied).subscribe(filters => emitted.push(filters));
    fixture.detectChanges();
  });

  function buttons(): HTMLElement[] {
    return Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('generic-button'));
  }

  it('init_noValues_rendersToolbarControls', () => {
    // GIVEN / WHEN
    const element = fixture.nativeElement as HTMLElement;

    // THEN
    expect(element.querySelector('generic-search-field')).not.toBeNull();
    expect(element.querySelector('.dropdown-trigger')).not.toBeNull();
    expect(element.querySelectorAll('generic-select').length).toBe(2);
    expect(buttons().map(button => button.textContent?.trim())).toEqual(['Aplicar']);
  });

  it('apply_searchByResource_emitsResourceAndPeriodDates', () => {
    // GIVEN
    component.search.set('  PAR-13 ');
    component.selectedEvents.set(['PARAMETER_CHANGED']);
    component.period.set('any');

    // WHEN
    component.apply();

    // THEN
    expect(emitted).toEqual([
      {
        resource: 'PAR-13',
        actorId: '',
        eventType: 'PARAMETER_CHANGED',
        entity: '',
        from: '',
        to: '',
      },
    ]);
  });

  it('apply_searchByActor_detectsActorAndEmitsActorId', () => {
    // GIVEN
    component.search.set('usr-admin-1');
    component.selectedEvents.set(['ADMIN_ASSIGNED', 'ADMIN_REVOKED']);
    component.period.set('any');

    // WHEN
    component.apply();

    // THEN
    expect(emitted).toEqual([
      {
        resource: '',
        actorId: 'usr-admin-1',
        eventType: 'ADMIN_ASSIGNED,ADMIN_REVOKED',
        entity: '',
        from: '',
        to: '',
      },
    ]);
  });

  it('eventMenu_toggleAndSelection_updatesTriggerLabel', () => {
    // GIVEN
    expect(component.eventTriggerLabel()).toBe('Todos los eventos');

    // WHEN
    component.toggleEvent('PARAMETER_CHANGED');
    expect(component.eventTriggerLabel()).toBe('1 seleccionado');

    component.toggleEvent('ADMIN_ASSIGNED');
    expect(component.eventTriggerLabel()).toBe('2 seleccionados');

    component.clearSelectedEvents();
    expect(component.eventTriggerLabel()).toBe('Todos los eventos');
  });

  it('eventMenu_toggleAll_selectsAndDeselectsAll', () => {
    // GIVEN / WHEN
    component.toggleAllEvents();
    expect(component.isAllEventsSelected()).toBe(true);

    component.toggleAllEvents();
    expect(component.isAllEventsSelected()).toBe(false);
    expect(component.selectedEvents().length).toBe(0);
  });

  it('rangeError_customPeriodWithInvertedDates_blocksApply', () => {
    // GIVEN
    component.period.set('custom');
    component.customFrom.set('2026-09-28');
    component.customTo.set('2026-09-27');

    // WHEN
    component.apply();

    // THEN
    expect(component.rangeError()).toBe(INVERTED_RANGE_KEY);
    expect(emitted).toEqual([]);
  });

  it('rangeError_shown_isTiedToBothDateFields', () => {
    // GIVEN
    component.period.set('custom');
    component.customFrom.set('2026-09-28');
    component.customTo.set('2026-09-27');

    // WHEN
    fixture.detectChanges();

    // THEN: the message is read out with the fields it is about, not only seen next to them
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('#customRangeError')?.textContent?.trim()).toBe(
      'La fecha "desde" debe ser anterior a la fecha "hasta".',
    );
    for (const id of ['customFrom', 'customTo']) {
      const field = element.querySelector(`#${id}`);
      expect(field?.getAttribute('aria-invalid')).toBe('true');
      expect(field?.getAttribute('aria-describedby')).toBe('customRangeError');
    }
  });

  it('dateFields_validRange_areNotMarkedInvalid', () => {
    // GIVEN
    component.period.set('custom');
    component.customFrom.set('2026-09-20');
    component.customTo.set('2026-09-27');

    // WHEN
    fixture.detectChanges();

    // THEN
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('#customRangeError')).toBeNull();
    expect(element.querySelector('#customFrom')?.hasAttribute('aria-invalid')).toBe(false);
    expect(element.querySelector('#customTo')?.hasAttribute('aria-describedby')).toBe(false);
  });

  it('periodOptions_spanish_namesEveryPeriod', () => {
    // GIVEN / WHEN
    const labels = component.periodOptions().map(option => option.label);

    // THEN
    expect(labels).toEqual([
      'Últimos 7 días',
      'Hoy',
      'Últimas 24 horas',
      'Últimos 30 días',
      'Cualquier fecha',
      'Personalizado…',
    ]);
  });

  it('rangeError_customPeriodWithAFutureDate_blocksApply', () => {
    // GIVEN a range that ends far in the future
    component.period.set('custom');
    component.customFrom.set('2026-09-27');
    component.customTo.set('2999-01-01');

    // WHEN
    component.apply();

    // THEN
    expect(component.rangeError()).toBe(FUTURE_DATE_KEY);
    expect(emitted).toEqual([]);
  });

  it('clear_valuesTyped_resetsFieldsAndEmitsEmptyFilters', () => {
    // GIVEN
    component.search.set('PAR-13');
    component.selectedEvents.set(['PARAMETER_CHANGED']);
    component.period.set('30d');
    fixture.detectChanges();

    // WHEN
    component.clear();

    // THEN
    expect(component.search()).toBe('');
    expect(component.selectedEvents()).toEqual([]);
    expect(component.period()).toBe('');
    expect(emitted).toEqual([EMPTY_AUDIT_FILTERS]);
  });

  it('calculatePeriodBounds_variousOptions_returnsExpectedBounds', () => {
    const fixedNow = new Date('2026-10-09T12:00:00');
    expect(calculatePeriodBounds('any', '', '', fixedNow)).toEqual({ from: '', to: '' });
    expect(calculatePeriodBounds('', '', '', fixedNow)).toEqual({ from: '', to: '' });

    const today = calculatePeriodBounds('today', '', '', fixedNow);
    expect(today.from.startsWith('2026-10-09T00:00')).toBe(true);
    expect(today.to.startsWith('2026-10-09T23:59')).toBe(true);

    const custom = calculatePeriodBounds('custom', '2026-03-15', '2026-03-20', fixedNow);
    expect(custom).toEqual({ from: '2026-03-15T00:00', to: '2026-03-20T23:59' });
  });

  it('entityOptions_spanish_namesEveryEntityOption', () => {
    // GIVEN / WHEN
    const labels = component.entityOptions().map(option => option.label);

    // THEN
    expect(labels).toEqual([
      'Todos los temas',
      'Parámetros',
      'Seguridad y accesos',
      'Credenciales',
      'Sistema y DLT',
    ]);
  });

  it('entity_selectParameters_filtersVisibleCategoriesAndEmitsEntityAndEvents', () => {
    // GIVEN
    component.setEntity('parameters');

    // WHEN
    expect(component.visibleCategories().map(c => c.groupKey)).toEqual(['parameters']);
    component.period.set('any');
    component.apply();

    // THEN
    expect(emitted).toEqual([
      {
        resource: '',
        actorId: '',
        eventType: 'PARAMETER_CHANGED,PARAMETER_CONFIRMED',
        entity: 'parameters',
        from: '',
        to: '',
      },
    ]);
  });

  it('entity_selectCategory_clearsNonMatchingSelectedEvents', () => {
    // GIVEN
    component.selectedEvents.set(['PARAMETER_CHANGED', 'ADMIN_ASSIGNED']);

    // WHEN
    component.setEntity('parameters');

    // THEN: only parameter events remain selected
    expect(component.selectedEvents()).toEqual(['PARAMETER_CHANGED']);
  });

  it('entity_toggleAll_onlySelectsEventsOfVisibleEntity', () => {
    // GIVEN
    component.setEntity('credentials');

    // WHEN
    component.toggleAllEvents();

    // THEN
    expect(component.selectedEvents()).toEqual([
      'CREDENTIAL_CREATED',
      'CREDENTIAL_ENABLED',
      'CREDENTIAL_DISABLED',
    ]);
    expect(component.isAllEventsSelected()).toBe(true);

    component.toggleAllEvents();
    expect(component.selectedEvents()).toEqual([]);
    expect(component.isAllEventsSelected()).toBe(false);
  });

  it('hasFilters_whenOnlyEntityIsSelected_returnsTrue', () => {
    // GIVEN
    expect(component.hasFilters()).toBe(false);

    // WHEN
    component.setEntity('security');

    // THEN
    expect(component.hasFilters()).toBe(true);
  });

  it('clear_withEntitySelected_resetsEntityToAll', () => {
    // GIVEN
    component.setEntity('parameters');
    component.selectedEvents.set(['PARAMETER_CHANGED']);
    component.period.set('30d');

    // WHEN
    component.clear();

    // THEN
    expect(component.entity()).toBe('all');
    expect(component.selectedEvents()).toEqual([]);
    expect(component.visibleCategories().length).toBe(component.groupedCategories.length);
    expect(emitted).toEqual([EMPTY_AUDIT_FILTERS]);
  });
});
