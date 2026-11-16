import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';

import { describe, expect, it } from 'vitest';

import { GenericTable } from '@2026-p4-fe/ui';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { AuctionBidsTableComponent } from './auction-bids-table.component';

describe('AuctionBidsTableComponent pagination', () => {
  it('shows twenty bids per page and keeps the remaining eight available', () => {
    TestBed.configureTestingModule({
      imports: [AuctionBidsTableComponent],
      providers: [provideSpanishI18n()],
    });
    const fixture = TestBed.createComponent(AuctionBidsTableComponent);
    fixture.componentRef.setInput(
      'bids',
      Array.from({ length: 28 }, (_, index) => ({
        bidId: index + 1,
        studentId: `student-${index}`,
        displayName: `Student ${index}`,
        amount: 500 - index * 10,
        placedAt: '2026-11-05T12:00:00Z',
        status: 'REPLACED',
      })),
    );
    fixture.detectChanges();
    const table = fixture.debugElement.query(By.directive(GenericTable))
      .componentInstance as GenericTable;
    expect(table.pageSize()).toBe(20);
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelectorAll('tbody tr')).toHaveLength(20);
    table.page.set(1);
    fixture.detectChanges();
    expect(root.querySelectorAll('tbody tr')).toHaveLength(8);
    expect(root.textContent).toContain('Student 27');
  });
});
