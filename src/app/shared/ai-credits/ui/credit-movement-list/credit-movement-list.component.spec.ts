import { TestBed } from '@angular/core/testing';

import { afterEach, describe, expect, it, vi } from 'vitest';

import { provideSystemSettingsTesting } from '../../../../core/config/system-settings/system-settings.testing';
import { RegionalFormatService } from '../../../../core/format';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import {
  CreditMovementListComponent,
  type CreditMovementEntry,
} from './credit-movement-list.component';

describe('CreditMovementListComponent', () => {
  afterEach(() => vi.useRealTimers());

  it('groups movements in server order and rolls the day labels over at local midnight', () => {
    vi.useFakeTimers();
    TestBed.configureTestingModule({
      imports: [CreditMovementListComponent],
      providers: [
        provideSpanishI18n(),
        provideSystemSettingsTesting({ timeZone: 'America/Argentina/Buenos_Aires' }),
      ],
    });
    const format = TestBed.inject(RegionalFormatService);
    const midnight = Date.parse('2026-11-21T03:00:00Z');
    vi.setSystemTime(midnight - 60_000);
    const fixture = TestBed.createComponent(CreditMovementListComponent);
    const entry = (id: string, minutesBeforeMidnight: number): CreditMovementEntry => ({
      id,
      occurredAt: new Date(midnight - minutesBeforeMidnight * 60_000).toISOString(),
      postedDelta: null,
      direction: 'DEBIT',
      domain: 'tutor',
    });
    const yesterday = entry('3', 1_450);
    fixture.componentRef.setInput('movements', [entry('1', 1), entry('2', 2), yesterday]);
    fixture.detectChanges();

    const days = fixture.componentInstance.days;
    expect(days().map(day => day.label)).toEqual(['Hoy', 'Ayer']);
    expect(days()[0].items.map(item => item.id)).toEqual(['1', '2']);
    vi.advanceTimersByTime(60_000);
    fixture.detectChanges();
    expect(days().map(day => day.label)).toEqual(['Ayer', format.date(yesterday.occurredAt)]);

    fixture.destroy();
    expect(vi.getTimerCount()).toBe(0);
  });
});
