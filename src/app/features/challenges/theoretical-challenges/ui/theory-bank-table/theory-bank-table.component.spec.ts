import { beforeEach } from 'vitest';
import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';
import { spanishI18n } from '../../../../../core/i18n/i18n-testing';
import { TestBed } from '@angular/core/testing';

import { TheoryItemSummary } from '../../data-access/theory-bank.models';

import {
  TheoryBankTableComponent,
  formatBankDate,
  formatUsage,
  toBankRows,
} from './theory-bank-table.component';

const item = (overrides: Partial<TheoryItemSummary> = {}): TheoryItemSummary => ({
  itemId: 7,
  itemVersionId: 12,
  versionNumber: 2,
  statement: '¿Capital de Francia?',
  type: 'MULTIPLE_CHOICE',
  authorId: 'dev-professor-1',
  totalVersions: 3,
  createdAt: '2026-09-24T15:30:00Z',
  usedInContents: 2,
  ...overrides,
});

const i18n = spanishI18n();

describe('TheoryBankTableComponent', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideSpanishI18n()] });
  });

  it('turns each question into a row with a readable type and version', () => {
    const [row] = toBankRows(i18n, [item()]);

    expect(row['itemId']).toBe(7);
    expect(row['statement']).toBe('¿Capital de Francia?');
    expect(row['type']).toBe('Opción múltiple');
    expect(row['version']).toBe('v2 de 3');
  });

  it('lists the text of a statement without the code that closes it', () => {
    const [row] = toBankRows(i18n, [
      item({ statement: '¿Qué imprime?\n\n```java\nprint(1);\n```' }),
    ]);

    expect(row['statement']).toBe('¿Qué imprime?');
  });

  it('never shows the correction key or the payload in the listing', () => {
    const [row] = toBankRows(i18n, [item()]);

    expect(Object.keys(row)).toEqual([
      'itemId',
      'statement',
      'type',
      'version',
      'categories',
      'usage',
      'createdAt',
    ]);
  });

  it('shows in how many quizzes each question was copied (HU50)', () => {
    const [used, unused] = toBankRows(i18n, [item(), item({ itemId: 8, usedInContents: 0 })]);

    expect(used['usage']).toBe('Usada en 2 cuestionarios');
    expect(unused['usage']).toBe('Sin usar');
  });

  it('names a single quiz in singular', () => {
    expect(formatUsage(i18n, 1)).toBe('Usada en 1 cuestionario');
    expect(formatUsage(i18n, 0)).toBe('Sin usar');
  });

  it('keeps an unparseable date as it came instead of showing "Invalid Date"', () => {
    expect(formatBankDate('not-a-date')).toBe('not-a-date');
    expect(formatBankDate('2026-09-24T15:30:00Z')).not.toBe('Invalid Date');
  });

  it('renders one row per question', () => {
    const fixture = TestBed.createComponent(TheoryBankTableComponent);
    fixture.componentRef.setInput('items', [item(), item({ itemId: 8, type: 'NUMERIC' })]);
    fixture.detectChanges();

    expect(fixture.componentInstance.rows().length).toBe(2);
    expect(fixture.componentInstance.rows()[1]['type']).toBe('Numérica');
  });

  it('lays out the page as it came, without searching, sorting nor paging on its own', () => {
    const fixture = TestBed.createComponent(TheoryBankTableComponent);
    const page = Array.from({ length: 12 }, (_, index) => item({ itemId: 100 - index }));
    fixture.componentRef.setInput('items', page);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;

    expect(host.querySelector('input[type="search"], .search input')).toBeNull();
    expect(fixture.componentInstance.columns().some(column => column.sortable)).toBe(false);
    expect(host.querySelectorAll('tbody tr').length).toBe(12);
    expect(host.querySelector('nav.pager')).toBeNull();
  });

  it('forwards rowClick event when onRowClick is triggered', () => {
    const fixture = TestBed.createComponent(TheoryBankTableComponent);
    fixture.componentRef.setInput('items', [item()]);
    fixture.detectChanges();

    let clickedRow: Record<string, unknown> | undefined;
    fixture.componentInstance.rowClick.subscribe((row: Record<string, unknown>) => {
      clickedRow = row;
    });

    const targetRow = fixture.componentInstance.rows()[0];
    fixture.componentInstance.onRowClick(targetRow);

    expect(clickedRow).toEqual(targetRow);
  });
});
