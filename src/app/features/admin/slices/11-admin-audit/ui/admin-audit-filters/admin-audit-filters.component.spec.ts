import { outputToObservable } from '@angular/core/rxjs-interop';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';

import { expect, vi } from 'vitest';

import { GenericButton, GenericSearchField } from '@2026-p4-fe/ui';

import { provideSpanishI18n } from '../../../../../../core/i18n/i18n-testing';
import { AuditFilters } from '../../data-access/admin-audit.models';
import {
  AdminAuditFiltersComponent,
  DEFAULT_PERIOD,
  FUTURE_DATE_KEY,
  INVERTED_RANGE_KEY,
  SEARCH_DEBOUNCE_MS,
  calculatePeriodBounds,
} from './admin-audit-filters.component';

describe('AdminAuditFiltersComponent', () => {
  let fixture: ComponentFixture<AdminAuditFiltersComponent>;
  let component: AdminAuditFiltersComponent;
  let emitted: AuditFilters[];
  /** What the bar emitted on start, before any test touched it. */
  let initial: AuditFilters[];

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
    initial = emitted;
    emitted = [];
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  /** Runs the change detection that flushes the effect which emits the filters. */
  function settle(): void {
    fixture.detectChanges();
  }

  /** The bounds of the default period, as the bar computes them now. */
  function defaultBounds(): { from: string; to: string } {
    return calculatePeriodBounds(DEFAULT_PERIOD, '', '');
  }

  function buttons(): HTMLElement[] {
    return Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('generic-button'));
  }

  it('init_noValues_rendersToolbarControls', () => {
    // GIVEN
    const element = fixture.nativeElement as HTMLElement;

    // WHEN
    fixture.detectChanges();

    // THEN
    expect(element.querySelector('generic-search-field')).not.toBeNull();
    expect(element.querySelector('.dropdown-trigger')).not.toBeNull();
    // Only the period: with a single theme, a theme select would offer no real choice
    expect(element.querySelectorAll('generic-select').length).toBe(1);
    // No "Aplicar": the filters apply as they change, and "Limpiar filtros" waits for a filter;
    // "Actualizar" is always there to ask again for what is on screen
    expect(buttons().map(button => button.textContent?.trim())).toEqual(['Actualizar']);
  });

  it('init_emitsOnceTheLast7DaysTheBarShows', () => {
    // GIVEN / WHEN the bar was just created (beforeEach)

    // THEN the first query is the period on screen, with nothing else
    expect(component.period()).toBe('7d');
    expect(initial).toEqual([
      { resource: '', actorId: '', eventType: '', entity: '', ...defaultBounds() },
    ]);
  });

  it('init_moreChangeDetection_doesNotEmitTheSameFiltersAgain', () => {
    // GIVEN the start was emitted

    // WHEN
    settle();
    settle();

    // THEN
    expect(emitted).toEqual([]);
  });

  it('layout_everyControlAndButtonSharesTheKitSize', () => {
    const element = fixture.nativeElement as HTMLElement;
    component.period.set('custom');
    fixture.detectChanges();

    expect(element.querySelector('.event-field')?.classList.contains('tpi-field')).toBe(true);
    expect(element.querySelector('.dropdown-trigger')?.classList.contains('tpi-control')).toBe(
      true,
    );
    const dates = Array.from(element.querySelectorAll('input[type="date"]'));
    expect(dates.length).toBe(2);
    expect(dates.every(date => date.classList.contains('tpi-control'))).toBe(true);
    expect(
      Array.from(element.querySelectorAll('.date-field')).every(field =>
        field.classList.contains('tpi-field'),
      ),
    ).toBe(true);
    const sizes = fixture.debugElement
      .queryAll(By.directive(GenericButton))
      .map(button => (button.componentInstance as GenericButton).size());
    expect(sizes.length).toBeGreaterThan(0);
    expect(sizes.every(size => size === 'md')).toBe(true);
  });

  it('search_byResource_emitsTheTrimmedResourceOnceTheTypingStops', () => {
    // GIVEN
    vi.useFakeTimers();
    component.selectedEvents.set(['PARAMETER_CHANGED']);
    component.period.set('any');
    settle();
    emitted = [];

    // WHEN
    component.search.set('  PAR-13 ');
    settle();
    vi.advanceTimersByTime(SEARCH_DEBOUNCE_MS);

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

  it('search_textThatLooksLikeAPerson_isStillSearchedAsAParameterKey', () => {
    // GIVEN the backend matches actor_id only by account id and resource only by exact key: an
    // email or a name sent as the actor never matched anything
    vi.useFakeTimers();
    component.period.set('any');
    settle();
    emitted = [];

    // WHEN
    component.search.set('ana@utn.edu.ar');
    settle();
    vi.advanceTimersByTime(SEARCH_DEBOUNCE_MS);

    // THEN
    expect(emitted).toEqual([
      {
        resource: 'ana@utn.edu.ar',
        actorId: '',
        eventType: '',
        entity: '',
        from: '',
        to: '',
      },
    ]);
  });

  it('search_copy_saysItLooksForTheExactParameterKey', () => {
    // GIVEN / WHEN
    const field = fixture.debugElement.query(By.directive(GenericSearchField))
      .componentInstance as GenericSearchField;

    // THEN: it promises no search by person or email, which the backend cannot do
    expect(field.label()).toBe('Buscar por clave de parámetro');
    expect(field.placeholder()).toBe('Clave exacta, p. ej. PAR-13');
  });

  it('search_typing_waitsForTheLastKeyAndQueriesOnce', () => {
    // GIVEN
    vi.useFakeTimers();

    // WHEN the text is typed a key at a time, faster than the wait
    for (const text of ['P', 'PA', 'PAR', 'PAR-1', 'PAR-13']) {
      component.search.set(text);
      settle();
      vi.advanceTimersByTime(SEARCH_DEBOUNCE_MS - 1);
    }

    // THEN nothing left yet; once the wait is over, one query with the whole text
    expect(emitted).toEqual([]);
    vi.advanceTimersByTime(1);
    expect(emitted.map(filters => filters.resource)).toEqual(['PAR-13']);
  });

  it('search_erased_appliesAtOnce', () => {
    // GIVEN a text already applied
    vi.useFakeTimers();
    component.search.set('PAR-13');
    settle();
    vi.advanceTimersByTime(SEARCH_DEBOUNCE_MS);
    emitted = [];

    // WHEN
    component.search.set('');
    settle();

    // THEN with no wait
    expect(emitted.map(filters => filters.resource)).toEqual(['']);
  });

  it('search_typedBackToTheAppliedText_doesNotQueryAgain', () => {
    // GIVEN a text already applied
    vi.useFakeTimers();
    component.search.set('PAR-13');
    settle();
    vi.advanceTimersByTime(SEARCH_DEBOUNCE_MS);
    emitted = [];

    // WHEN a key is added and erased before the wait is over
    component.search.set('PAR-134');
    settle();
    component.search.set('PAR-13');
    settle();
    vi.advanceTimersByTime(SEARCH_DEBOUNCE_MS);

    // THEN
    expect(emitted).toEqual([]);
  });

  it('period_changed_appliesAtOnce', () => {
    // GIVEN / WHEN
    component.setPeriod('any');
    settle();

    // THEN no timer to wait for
    expect(emitted).toEqual([
      { resource: '', actorId: '', eventType: '', entity: '', from: '', to: '' },
    ]);
  });

  it('events_toggled_applyAtOnceWithEveryChoice', () => {
    // GIVEN / WHEN
    component.toggleEvent('PARAMETER_CHANGED');
    settle();
    component.toggleEvent('PARAMETER_DEFINITION_CREATED');
    settle();

    // THEN
    expect(emitted.map(filters => filters.eventType)).toEqual([
      'PARAMETER_CHANGED',
      'PARAMETER_CHANGED,PARAMETER_DEFINITION_CREATED',
    ]);
  });

  it('customRange_validDates_appliesTheDayBounds', () => {
    // GIVEN
    component.setPeriod('custom');
    component.customFrom.set('2026-09-20');
    component.customTo.set('2026-09-27');

    // WHEN
    settle();

    // THEN
    expect(emitted.at(-1)).toEqual(
      expect.objectContaining({ from: '2026-09-20T00:00', to: '2026-09-27T23:59' }),
    );
  });

  it('eventMenu_toggleSingleEvent_updatesTriggerLabelToOneSelected', () => {
    // GIVEN
    component.selectedEvents.set([]);

    // WHEN
    component.toggleEvent('PARAMETER_CHANGED');

    // THEN
    expect(component.eventTriggerLabel()).toBe('1 seleccionado');
  });

  it('eventMenu_toggleMultipleEvents_updatesTriggerLabelToCountSelected', () => {
    // GIVEN
    component.selectedEvents.set(['PARAMETER_CHANGED']);

    // WHEN
    component.toggleEvent('PARAMETER_DEFINITION_CREATED');

    // THEN
    expect(component.eventTriggerLabel()).toBe('2 seleccionados');
  });

  it('eventMenu_clearSelectedEvents_resetsTriggerLabelToAllEvents', () => {
    // GIVEN
    component.selectedEvents.set(['PARAMETER_CHANGED', 'PARAMETER_DEFINITION_CREATED']);

    // WHEN
    component.clearSelectedEvents();

    // THEN
    expect(component.eventTriggerLabel()).toBe('Todos los eventos');
  });

  it('eventMenu_toggleAll_whenNoneSelected_selectsAllVisibleEvents', () => {
    // GIVEN
    component.selectedEvents.set([]);

    // WHEN
    component.toggleAllEvents();

    // THEN
    expect(component.isAllEventsSelected()).toBe(true);
  });

  it('eventMenu_toggleAll_whenAllSelected_deselectsAllVisibleEvents', () => {
    // GIVEN
    component.toggleAllEvents();

    // WHEN
    component.toggleAllEvents();

    // THEN
    expect(component.isAllEventsSelected()).toBe(false);
    expect(component.selectedEvents().length).toBe(0);
  });

  it('rangeError_customPeriodWithInvertedDates_queriesNothing', () => {
    // GIVEN
    component.period.set('custom');
    component.customFrom.set('2026-09-28');
    component.customTo.set('2026-09-27');

    // WHEN
    settle();

    // THEN
    expect(component.rangeError()).toBe(INVERTED_RANGE_KEY);
    expect(component.currentFilters()).toBeNull();
    expect(emitted).toEqual([]);
  });

  it('rangeError_fixed_queriesTheFixedRange', () => {
    // GIVEN an inverted range, which queried nothing
    component.period.set('custom');
    component.customFrom.set('2026-09-28');
    component.customTo.set('2026-09-27');
    settle();

    // WHEN the end date is fixed
    component.customTo.set('2026-09-30');
    settle();

    // THEN
    expect(emitted).toEqual([
      expect.objectContaining({ from: '2026-09-28T00:00', to: '2026-09-30T23:59' }),
    ]);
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
    // GIVEN
    const comp = component;

    // WHEN
    const labels = comp.periodOptions().map(option => option.label);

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

  it('rangeError_customPeriodWithAFutureDate_queriesNothing', () => {
    // GIVEN
    component.period.set('custom');
    component.customFrom.set('2026-09-27');
    component.customTo.set('2999-01-01');

    // WHEN
    settle();

    // THEN
    expect(component.rangeError()).toBe(FUTURE_DATE_KEY);
    expect(emitted).toEqual([]);
  });

  it('clear_filtersApplied_goesBackToTheLast7DaysAtOnce', () => {
    // GIVEN
    component.selectedEvents.set(['PARAMETER_CHANGED']);
    component.period.set('30d');
    settle();
    emitted = [];

    // WHEN
    component.clear();
    settle();

    // THEN the bar and the query are the ones of the start
    expect(component.search()).toBe('');
    expect(component.selectedEvents()).toEqual([]);
    expect(component.period()).toBe('7d');
    expect(component.hasFilters()).toBe(false);
    expect(emitted).toEqual([
      { resource: '', actorId: '', eventType: '', entity: '', ...defaultBounds() },
    ]);
  });

  it('refresh_relativePeriodLeftOpen_asksAgainCountedUpToNow', () => {
    // GIVEN "Últimas 24 horas" applied and the screen left open for an hour
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 9, 23, 10, 0));
    component.setPeriod('24h');
    settle();
    emitted = [];
    vi.setSystemTime(new Date(2026, 9, 23, 11, 0));
    settle();
    expect(emitted).toEqual([]);

    // WHEN
    component.refresh();
    settle();

    // THEN one query, counted back from the new now
    expect(emitted).toEqual([
      expect.objectContaining({ from: '2026-10-22T11:00', to: '2026-10-23T11:00' }),
    ]);
  });

  it('refresh_sameFiltersOnScreen_asksAgainOnce', () => {
    // GIVEN a period without dates, which a new now does not change
    component.setPeriod('any');
    settle();
    emitted = [];

    // WHEN the button is pressed
    const refresh = buttons().find(button => button.textContent?.trim() === 'Actualizar');
    expect(refresh).toBeDefined();
    refresh?.click();
    settle();

    // THEN the same query goes again, once
    expect(emitted).toEqual([
      { resource: '', actorId: '', eventType: '', entity: '', from: '', to: '' },
    ]);
  });

  it('refresh_whileTyping_appliesThePendingSearchAtOnce', () => {
    // GIVEN a text still waiting for the typing to stop
    vi.useFakeTimers();
    component.search.set('PAR-13');
    settle();

    // WHEN
    component.refresh();
    settle();
    vi.advanceTimersByTime(SEARCH_DEBOUNCE_MS);

    // THEN it went at once and only once
    expect(emitted.map(filters => filters.resource)).toEqual(['PAR-13']);
  });

  it('refresh_invalidCustomRange_queriesNothing', () => {
    // GIVEN
    component.setPeriod('custom');
    component.customFrom.set('2026-10-10');
    component.customTo.set('2026-10-01');
    settle();
    emitted = [];

    // WHEN
    component.refresh();
    settle();

    // THEN
    expect(emitted).toEqual([]);
  });

  it('clear_whileTyping_dropsThePendingSearch', () => {
    // GIVEN a text still waiting for the typing to stop
    vi.useFakeTimers();
    component.search.set('PAR-13');
    settle();

    // WHEN
    component.clear();
    settle();
    vi.advanceTimersByTime(SEARCH_DEBOUNCE_MS);

    // THEN the bar is back at the start, which was already applied: nothing is sent
    expect(emitted).toEqual([]);
  });

  it('calculatePeriodBounds_variousOptions_returnsExpectedBounds', () => {
    // GIVEN
    const fixedNow = new Date('2026-10-09T12:00:00');

    // WHEN
    const anyBounds = calculatePeriodBounds('any', '', '', fixedNow);
    const emptyBounds = calculatePeriodBounds('', '', '', fixedNow);
    const today = calculatePeriodBounds('today', '', '', fixedNow);
    const custom = calculatePeriodBounds('custom', '2026-03-15', '2026-03-20', fixedNow);

    // THEN
    expect(anyBounds).toEqual({ from: '', to: '' });
    expect(emptyBounds).toEqual({ from: '', to: '' });
    expect(today.from.startsWith('2026-10-09T00:00')).toBe(true);
    expect(today.to.startsWith('2026-10-09T23:59')).toBe(true);
    expect(custom).toEqual({ from: '2026-03-15T00:00', to: '2026-03-20T23:59' });
  });

  it('entityOptions_spanish_namesEveryEntityOption', () => {
    // GIVEN
    const comp = component;

    // WHEN
    const labels = comp.entityOptions().map(option => option.label);

    // THEN
    expect(labels).toEqual(['Todos los temas', 'Parámetros']);
  });

  it('entity_selectParameters_filtersVisibleCategoriesAndEmitsEntityAndEvents', () => {
    // GIVEN
    component.period.set('any');

    // WHEN
    component.setEntity('parameters');
    settle();

    // THEN
    expect(component.visibleCategories().map(c => c.groupKey)).toEqual(['parameters']);
    expect(emitted).toEqual([
      {
        resource: '',
        actorId: '',
        eventType: 'PARAMETER_CHANGED,PARAMETER_DEFINITION_CREATED',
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

    // THEN
    expect(component.selectedEvents()).toEqual(['PARAMETER_CHANGED']);
  });

  it('entity_toggleAll_onlySelectsEventsOfVisibleEntity', () => {
    // GIVEN
    component.setEntity('parameters');

    // WHEN
    component.toggleAllEvents();

    // THEN
    expect(component.selectedEvents()).toEqual([
      'PARAMETER_CHANGED',
      'PARAMETER_DEFINITION_CREATED',
    ]);
    expect(component.isAllEventsSelected()).toBe(true);
  });

  it('entity_toggleAll_whenAlreadyAllSelected_deselectsAllEvents', () => {
    // GIVEN
    component.setEntity('parameters');
    component.toggleAllEvents();

    // WHEN
    component.toggleAllEvents();

    // THEN
    expect(component.selectedEvents()).toEqual([]);
    expect(component.isAllEventsSelected()).toBe(false);
  });

  it('hasFilters_whenOnlyEntityIsSelected_returnsTrue', () => {
    // GIVEN
    component.entity.set('all');

    // WHEN
    component.setEntity('parameters');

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
  });

  it('setEntity_nonExistentKey_ignoresValueAndPreservesState', () => {
    // GIVEN
    component.setEntity('parameters');
    component.selectedEvents.set(['PARAMETER_CHANGED']);

    // WHEN
    component.setEntity('nonExistentKey');

    // THEN
    expect(component.entity()).toBe('parameters');
    expect(component.selectedEvents()).toEqual(['PARAMETER_CHANGED']);
  });
});
