import { DebugElement } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';

import { GenericFilterChips, GenericInput, GenericSegmented } from '@2026-p4-fe/ui';

import { provideFakeI18n } from '../../../../core/i18n/i18n-testing';
import { StaffFiltersPanelComponent } from './staff-filters-panel.component';

describe('StaffFiltersPanelComponent', () => {
  let fixture: ComponentFixture<StaffFiltersPanelComponent>;

  const host = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const chips = (): DebugElement[] =>
    fixture.debugElement.queryAll(By.directive(GenericFilterChips));
  const inputs = (): DebugElement[] => fixture.debugElement.queryAll(By.directive(GenericInput));
  const segmented = (): DebugElement => fixture.debugElement.query(By.directive(GenericSegmented));

  async function render(inputs: Record<string, unknown> = {}): Promise<void> {
    await TestBed.configureTestingModule({
      imports: [StaffFiltersPanelComponent],
      providers: [provideFakeI18n()],
    }).compileComponents();
    fixture = TestBed.createComponent(StaffFiltersPanelComponent);
    const values: Record<string, unknown> = {
      period: 'course',
      fromDay: '',
      toDay: '2026-11-07',
      filter: 'all',
      direction: 'all',
      minAmount: '',
      maxAmount: '',
      ...inputs,
    };
    for (const [name, value] of Object.entries(values)) {
      fixture.componentRef.setInput(name, value);
    }
    await fixture.whenStable();
  }

  it('puts each group in a fieldset with its legend', async () => {
    await render();
    expect(
      Array.from(host().querySelectorAll('fieldset > legend')).map(l => l.textContent?.trim()),
    ).toEqual([
      'accounting.staffEconomy.filters.group.period',
      'accounting.staffEconomy.filters.group.type',
      'accounting.staffEconomy.filters.group.direction',
      'accounting.staffEconomy.filters.group.amount',
    ]);
    expect(host().querySelector('table')).toBeNull();
  });

  it('offers today, the last days, the week and the month as period chips', async () => {
    await render({ period: 'days7' });
    const period = chips()[0].componentInstance as GenericFilterChips;
    expect(period.options().map(option => option.value)).toEqual([
      'today',
      'days7',
      'days30',
      'week',
      'month',
    ]);
    expect(period.value()).toEqual(['days7']);
  });

  it('turns no period chip on for the whole course or a custom window', async () => {
    await render({ period: 'custom' });
    expect((chips()[0].componentInstance as GenericFilterChips).value()).toEqual([]);
  });

  it('tells the period, the days and the type picked', async () => {
    await render();
    const periods: string[] = [];
    const days: { bound: string; day: string }[] = [];
    const filters: string[] = [];
    fixture.componentInstance.periodPick.subscribe(value => periods.push(value));
    fixture.componentInstance.dayPick.subscribe(value => days.push(value));
    fixture.componentInstance.filterPick.subscribe(value => filters.push(value));

    chips()[0].triggerEventHandler('valueChange', ['days30']);
    chips()[0].triggerEventHandler('valueChange', []);
    inputs()[0].triggerEventHandler('valueChange', '2026-11-01');
    inputs()[1].triggerEventHandler('valueChange', '2026-11-05');
    chips()[1].triggerEventHandler('valueChange', ['lives']);

    expect(periods).toEqual(['days30']);
    expect(days).toEqual([
      { bound: 'from', day: '2026-11-01' },
      { bound: 'to', day: '2026-11-05' },
    ]);
    expect(filters).toEqual(['lives']);
  });

  it('tells the direction and the amounts typed', async () => {
    await render();
    const directions: string[] = [];
    const amounts: { bound: string; text: string }[] = [];
    fixture.componentInstance.directionPick.subscribe(value => directions.push(value));
    fixture.componentInstance.amountChange.subscribe(value => amounts.push(value));

    expect((segmented().componentInstance as GenericSegmented).options().map(o => o.value)).toEqual(
      ['all', 'credit', 'debit'],
    );
    segmented().triggerEventHandler('valueChange', 'debit');
    segmented().triggerEventHandler('valueChange', 'sideways');
    inputs()[2].triggerEventHandler('valueChange', '10');
    inputs()[3].triggerEventHandler('valueChange', '50,5');

    expect(directions).toEqual(['debit']);
    expect(amounts).toEqual([
      { bound: 'min', text: '10' },
      { bound: 'max', text: '50,5' },
    ]);
  });

  it('clears every filter from its foot', async () => {
    await render();
    let clears = 0;
    fixture.componentInstance.clear.subscribe(() => clears++);
    host().querySelector<HTMLButtonElement>('.foot button')!.click();
    expect(clears).toBe(1);
  });

  it('shows the error of the dates on the "to" field', async () => {
    await render({ rangeError: 'Fechas al revés' });
    const [from, to] = inputs().map(input => input.componentInstance as GenericInput);
    expect(from.error()).toBe('');
    expect(to.error()).toBe('Fechas al revés');
  });

  it('shows an invalid amount on the field that has it', async () => {
    await render({ minAmount: 'abc', maxAmount: '10', amountProblem: 'invalid' });
    const [min, max] = inputs()
      .slice(2)
      .map(input => input.componentInstance as GenericInput);
    expect(min.error()).toBe('accounting.staffEconomy.filters.amountInvalid');
    expect(max.error()).toBe('');
    expect(min.inputmode()).toBe('decimal');
  });

  it('shows a minimum over the maximum on the "to" field', async () => {
    await render({ minAmount: '50', maxAmount: '10', amountProblem: 'order' });
    const [min, max] = inputs()
      .slice(2)
      .map(input => input.componentInstance as GenericInput);
    expect(min.error()).toBe('');
    expect(max.error()).toBe('accounting.staffEconomy.filters.amountOrder');
  });
});
