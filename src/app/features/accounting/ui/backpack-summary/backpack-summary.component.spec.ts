import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { AccountingItem } from '../../data-access/accounting.models';
import { BackpackSummaryComponent } from './backpack-summary.component';

function slotsOf(equipped: Partial<AccountingItem>[]): string[][] {
  TestBed.configureTestingModule({
    imports: [BackpackSummaryComponent],
    providers: [provideSpanishI18n()],
  });
  const fixture = TestBed.createComponent(BackpackSummaryComponent);
  fixture.componentRef.setInput('course', {
    courseId: 'c-1',
    equippedItems: equipped,
  });
  fixture.detectChanges();
  const element = fixture.nativeElement as HTMLElement;
  return Array.from(element.querySelectorAll('.slots')).map(row =>
    Array.from(row.querySelectorAll('.slot')).map(slot => slot.textContent?.trim() ?? ''),
  );
}

describe('BackpackSummaryComponent', () => {
  it('draws the three rows with three free slots each when nothing is equipped', () => {
    expect(slotsOf([])).toEqual([
      ['Libre', 'Libre', 'Libre'],
      ['Libre', 'Libre', 'Libre'],
      ['Libre', 'Libre', 'Libre'],
    ]);
  });

  it('puts each equipped unit in the slot of the row Accounting keeps it in', () => {
    const slots = slotsOf([
      {
        id: 'shield',
        name: 'Escudo',
        scope: 'PRACTICAL_ONLY',
        quantity: 2,
        instanceIds: ['s1', 's2'],
        instanceRows: { s1: 'PRACTICAL', s2: 'PRACTICAL' },
      },
      {
        id: 'boost',
        name: 'Doble XP',
        scope: 'NO_EXAMS',
        quantity: 1,
        instanceIds: ['b1'],
        instanceRows: { b1: 'EXERCISES_ONLY' },
      },
    ]);

    expect(slots[0]).toEqual(['Escudo', 'Escudo', 'Libre']);
    expect(slots[1]).toEqual(['Libre', 'Libre', 'Libre']);
    expect(slots[2]).toEqual(['Doble XP', 'Libre', 'Libre']);
  });
});
