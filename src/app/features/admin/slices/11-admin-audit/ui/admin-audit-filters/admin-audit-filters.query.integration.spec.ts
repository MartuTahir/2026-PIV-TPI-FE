import { outputToObservable } from '@angular/core/rxjs-interop';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideSpanishI18n } from '../../../../../../core/i18n/i18n-testing';
import { todayIsoDate } from '../../../../utils/date-range.util';
import { AuditFilters, EMPTY_AUDIT_FILTERS } from '../../data-access/admin-audit.models';
import { AdminAuditFiltersComponent, calculatePeriodBounds } from './admin-audit-filters.component';

/**
 * Cross-testing of S3-15 (Maximo): the query the ADMIN builds end to end. The existing unit
 * spec sets the signals directly, so the dismissal of the event menu, the today cap refresh
 * and the period presets never meet a real DOM event. This spec drives the rendered toolbar
 * and checks the `AuditFilters` contract the page sends to the backend.
 */
describe('AdminAuditFiltersComponent query building', () => {
  let fixture: ComponentFixture<AdminAuditFiltersComponent>;
  let component: AdminAuditFiltersComponent;
  let emitted: AuditFilters[];
  let page: HTMLElement;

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
    page = fixture.nativeElement as HTMLElement;
  });

  function trigger(): HTMLButtonElement {
    const button = page.querySelector<HTMLButtonElement>('.dropdown-trigger');
    if (!button) {
      throw new Error('the event menu trigger is not rendered');
    }
    return button;
  }

  /** Clicks a toolbar action by its visible text, the way the ADMIN does. */
  function clickAction(label: string): void {
    const button = Array.from(page.querySelectorAll<HTMLElement>('generic-button')).find(
      candidate => candidate.textContent?.trim() === label,
    );
    if (!button) {
      throw new Error(`the "${label}" button is not rendered`);
    }
    button.click();
    fixture.detectChanges();
  }

  it('eventMenu_triggerClick_opensTheListboxUntilEscapeClosesIt', () => {
    // GIVEN
    const button = trigger();
    expect(button.getAttribute('aria-expanded')).toBe('false');

    // WHEN
    button.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    fixture.detectChanges();

    // THEN the click that opens the menu must not reach the document handler
    expect(component.isEventMenuOpen()).toBe(true);
    expect(button.getAttribute('aria-expanded')).toBe('true');
    expect(page.querySelector('[role="listbox"]')).not.toBeNull();

    // WHEN
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    fixture.detectChanges();

    // THEN
    expect(component.isEventMenuOpen()).toBe(false);
    expect(page.querySelector('[role="listbox"]')).toBeNull();
  });

  it('eventMenu_clickOutsideTheToolbar_closesIt', () => {
    // GIVEN
    component.toggleEventMenu();
    fixture.detectChanges();
    expect(component.isEventMenuOpen()).toBe(true);

    // WHEN the ADMIN clicks anywhere outside the toolbar
    document.body.dispatchEvent(new MouseEvent('click', { bubbles: true }));

    // THEN
    expect(component.isEventMenuOpen()).toBe(false);
  });

  it('customRange_focus_refreshesTheTodayCapSoAScreenLeftOpenKeepsWorking', () => {
    // GIVEN a screen opened before midnight
    component.period.set('custom');
    component.today.set('2000-01-01');
    fixture.detectChanges();
    const from = page.querySelector<HTMLInputElement>('#customFrom');
    expect(from?.getAttribute('max')).toBe('2000-01-01');

    // WHEN a date field takes focus
    from?.dispatchEvent(new Event('focus'));
    fixture.detectChanges();

    // THEN the cap is today again
    expect(component.today()).toBe(todayIsoDate());
    expect(page.querySelector('#customTo')?.getAttribute('max')).toBe(todayIsoDate());
  });

  it('periodSelect_changingToAPreset_clearsTheCustomDates', () => {
    // GIVEN a custom range already typed
    component.period.set('custom');
    component.customFrom.set('2026-03-15');
    component.customTo.set('2026-03-20');

    // WHEN the ADMIN switches to a preset
    component.setPeriod('30d');

    // THEN the stale range can no longer be sent
    expect(component.period()).toBe('30d');
    expect(component.customFrom()).toBe('');
    expect(component.customTo()).toBe('');
    expect(emitted).toEqual([]);
  });

  it('eventMenu_selectAllAndClearSelection_workFromTheMenuItself', () => {
    // GIVEN the menu open with every category visible
    trigger().click();
    fixture.detectChanges();

    // WHEN the ADMIN ticks the "select all" checkbox
    page.querySelector<HTMLInputElement>('.select-all-label input')?.click();
    fixture.detectChanges();

    // THEN every visible event is selected
    expect(component.selectedEvents().length).toBeGreaterThan(0);
    expect(component.isAllEventsSelected()).toBe(true);

    // WHEN the ADMIN clicks "clear selection"
    page.querySelector<HTMLButtonElement>('.popover-header button')?.click();
    fixture.detectChanges();

    // THEN the selection is empty and the menu stays open for another pick
    expect(component.selectedEvents()).toEqual([]);
    expect(component.isEventMenuOpen()).toBe(true);
  });

  it('eventMenu_tickingTheSameEventTwice_leavesTheSelectionEmpty', () => {
    // GIVEN the menu open with no event selected
    trigger().click();
    fixture.detectChanges();
    expect(component.selectedEvents()).toEqual([]);

    // WHEN the ADMIN ticks an event and ticks it again
    page.querySelector<HTMLInputElement>('.popover-body .checkbox-option input')?.click();
    fixture.detectChanges();
    expect(component.selectedEvents().length).toBe(1);

    page.querySelector<HTMLInputElement>('.popover-body .checkbox-option input')?.click();
    fixture.detectChanges();

    // THEN the event is unselected again
    expect(component.selectedEvents()).toEqual([]);
  });

  it('applyAndClearButtons_click_sendTheQueryAndThenResetIt', () => {
    // GIVEN a query typed by the ADMIN
    component.period.set('any');
    component.search.set('usr-admin-1');
    fixture.detectChanges();

    // WHEN the ADMIN clicks "Aplicar"
    clickAction('Aplicar');

    // THEN the page receives it as an actor search
    expect(emitted.length).toBe(1);
    expect(emitted[0].actorId).toBe('usr-admin-1');
    expect(emitted[0].resource).toBe('');

    // WHEN the ADMIN clicks "Limpiar filtros"
    clickAction('Limpiar filtros');

    // THEN every field goes back to its default and an empty query is sent
    expect(emitted.length).toBe(2);
    expect(emitted[1]).toEqual(EMPTY_AUDIT_FILTERS);
    expect(component.search()).toBe('');
    expect(component.period()).toBe('');
  });

  it('calculatePeriodBounds_relativePresets_returnTheWindowTheBackendExpects', () => {
    // GIVEN
    const fixedNow = new Date('2026-10-09T12:00:00');

    // WHEN
    const last24h = calculatePeriodBounds('24h', '', '', fixedNow);
    const last7d = calculatePeriodBounds('7d', '', '', fixedNow);
    const last30d = calculatePeriodBounds('30d', '', '', fixedNow);

    // THEN: minute precision, day-aligned presets and the same end of day
    expect(last24h).toEqual({ from: '2026-10-08T12:00', to: '2026-10-09T12:00' });
    expect(last7d).toEqual({ from: '2026-10-02T00:00', to: '2026-10-09T23:59' });
    expect(last30d).toEqual({ from: '2026-09-09T00:00', to: '2026-10-09T23:59' });
  });

  it('apply_presetPeriod_emitsMinuteBoundsWithoutLeftoversFromACustomRange', () => {
    // GIVEN
    component.setPeriod('custom');
    component.customFrom.set('2026-03-15');
    component.customTo.set('2026-03-20');
    component.setPeriod('7d');
    component.search.set(' PAR-13 ');

    // WHEN
    component.apply();

    // THEN
    expect(emitted.length).toBe(1);
    const [filters] = emitted;
    expect(filters.resource).toBe('PAR-13');
    expect(filters.from).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);
    expect(filters.to).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);
    expect(filters.from < filters.to).toBe(true);
  });
});
