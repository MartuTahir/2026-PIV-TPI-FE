import { registerLocaleData } from '@angular/common';
import localeEsAr from '@angular/common/locales/es-AR';
import { beforeAll, beforeEach } from 'vitest';
import { SystemSettingsService } from '../../../../../core/config/system-settings';
import {
  SystemSettingsStub,
  provideSystemSettingsTesting,
} from '../../../../../core/config/system-settings/system-settings.testing';
import { RegionalFormatService } from '../../../../../core/format';
import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';
import { spanishI18n } from '../../../../../core/i18n/i18n-testing';
import { TestBed } from '@angular/core/testing';

import { BankSort, TheoryItemSummary } from '../../data-access/theory-bank.models';

import {
  BankRowAction,
  TheoryBankTableComponent,
  formatBankDate,
  formatUsage,
  formatVersion,
  toBankRows,
  typeTone,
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
const formatter = { dateTime: (value: string): string => `formatted:${value}` };

describe('TheoryBankTableComponent', () => {
  beforeAll(() => registerLocaleData(localeEsAr, 'es-AR'));

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideSpanishI18n(), provideSystemSettingsTesting()],
    });
  });

  it('turns each question into a row with a readable type and version', () => {
    const [row] = toBankRows(i18n, [item()], formatter);

    expect(row['itemId']).toBe(7);
    expect(row['statement']).toBe('¿Capital de Francia?');
    expect(row['typeLabel']).toBe('Opción múltiple');
    expect(row['versionLabel']).toBe('v2 de 3');
  });

  it('keeps the values the sortable cells order by apart from the text they show', () => {
    const [first, second] = toBankRows(
      i18n,
      [item({ versionNumber: 9 }), item({ versionNumber: 10, createdAt: '2026-09-25T08:00:00Z' })],
      formatter,
    );

    expect(first['type']).toBe('MULTIPLE_CHOICE');
    expect(String(first['version']).localeCompare(String(second['version']))).toBeLessThan(0);
    expect(first['createdAt']).toBe('2026-09-24T15:30:00Z');
    expect(first['createdAtLabel']).toBe('formatted:2026-09-24T15:30:00Z');
  });

  it('lists categories only: a subcategory shows as its category, once', () => {
    const parentNames = new Map([
      [3, 'Java'],
      [4, 'Java'],
    ]);
    const [row, onlySub, none] = toBankRows(
      i18n,
      [
        item({
          categories: [
            { id: 1, name: 'Java' },
            { id: 3, name: 'Teoría' },
            { id: 2, name: 'SQL' },
          ],
        }),
        item({ categories: [{ id: 4, name: 'Práctica' }] }),
        item({ categories: [] }),
      ],
      formatter,
      parentNames,
    );

    expect(row['categories']).toBe('Java, SQL');
    expect(onlySub['categories']).toBe('Java');
    expect(none['categories']).toBe('Sin categoría');
  });

  it('lists the text of a statement without the code that closes it', () => {
    const [row] = toBankRows(
      i18n,
      [item({ statement: '¿Qué imprime?\n\n```java\nprint(1);\n```' })],
      formatter,
    );

    expect(row['statement']).toBe('¿Qué imprime?');
  });

  it('never shows the correction key or the payload in the listing', () => {
    const [row] = toBankRows(i18n, [item()], formatter);

    expect(Object.keys(row)).toEqual([
      'itemId',
      'statement',
      'type',
      'typeLabel',
      'version',
      'versionLabel',
      'categories',
      'usage',
      'createdAt',
      'createdAtLabel',
    ]);
  });

  it('shows in how many quizzes each question was copied (HU50)', () => {
    const [used, unused] = toBankRows(
      i18n,
      [item(), item({ itemId: 8, usedInContents: 0 })],
      formatter,
    );

    expect(used['usage']).toBe('Usada en 2 cuestionarios');
    expect(unused['usage']).toBe('Sin usar');
  });

  it('names a single quiz in singular', () => {
    expect(formatUsage(i18n, 1)).toBe('Usada en 1 cuestionario');
    expect(formatUsage(i18n, 0)).toBe('Sin usar');
  });

  it('keeps an unparseable date as it came instead of showing "Invalid Date"', () => {
    expect(formatBankDate('not-a-date', formatter)).toBe('not-a-date');
    expect(formatBankDate('2026-09-24T15:30:00Z', formatter)).toBe(
      'formatted:2026-09-24T15:30:00Z',
    );
  });

  it('follows SYS-03: 24-hour clock by default, 12-hour when the pattern says so', () => {
    const afternoon = '2026-09-24T18:30:00Z';
    const midnight = '2026-09-24T03:05:00Z';
    const real = TestBed.inject(RegionalFormatService);
    const settings = TestBed.inject(SystemSettingsService) as unknown as SystemSettingsStub;
    settings.settings.update(current => ({ ...current, timeZone: 'America/Argentina/Cordoba' }));

    const pm = formatBankDate(afternoon, real);
    const am = formatBankDate(midnight, real);
    expect(pm).toBe('24/09/2026 15:30');
    expect(am).toBe('24/09/2026 00:05');
    expect(pm + am).not.toMatch(/\b[ap]\.?\s?m\b\.?/i);

    settings.settings.update(current => ({ ...current, dateTimeFormat: 'dd/MM/yyyy hh:mm a' }));
    expect(formatBankDate(afternoon, real)).toContain('03:30');
  });

  it('renders one row per question', () => {
    const fixture = TestBed.createComponent(TheoryBankTableComponent);
    fixture.componentRef.setInput('items', [item(), item({ itemId: 8, type: 'NUMERIC' })]);
    fixture.detectChanges();

    expect(fixture.componentInstance.rows().length).toBe(2);
    expect(fixture.componentInstance.rows()[1]['typeLabel']).toBe('Numérica');
  });

  it('lays out the page as it came, without searching nor paging on its own', () => {
    const fixture = TestBed.createComponent(TheoryBankTableComponent);
    const page = Array.from({ length: 12 }, (_, index) => item({ itemId: 100 - index }));
    fixture.componentRef.setInput('items', page);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;

    expect(host.querySelector('input[type="search"], .search input')).toBeNull();
    expect(host.querySelectorAll('tbody tr').length).toBe(12);
    expect(host.querySelector('nav.pager')).toBeNull();
  });

  it('sorts by the headers of statement, type, version and last edit only', () => {
    const fixture = TestBed.createComponent(TheoryBankTableComponent);
    fixture.componentRef.setInput('items', [item()]);
    fixture.detectChanges();
    const sortable = fixture.componentInstance
      .columns()
      .filter(column => column.sortable)
      .map(column => column.key);

    expect(sortable).toEqual(['statement', 'type', 'version', 'createdAt']);
  });

  it('asks the page for the order of a header, toggling asc and desc, and shows the order it has', () => {
    const fixture = TestBed.createComponent(TheoryBankTableComponent);
    fixture.componentRef.setInput('items', [item()]);
    fixture.detectChanges();
    const emitted: BankSort[] = [];
    fixture.componentInstance.sortChange.subscribe(sort => emitted.push(sort));
    const host = fixture.nativeElement as HTMLElement;
    const versionHeader = host.querySelectorAll<HTMLElement>('th.tpi-sortable-th')[2];

    versionHeader.querySelector('button')?.click();
    fixture.detectChanges();
    expect(versionHeader.getAttribute('aria-sort')).toBe('ascending');
    versionHeader.querySelector('button')?.click();
    fixture.detectChanges();
    expect(versionHeader.getAttribute('aria-sort')).toBe('descending');

    expect(emitted).toEqual([
      { field: 'version_number', direction: 'asc' },
      { field: 'version_number', direction: 'desc' },
    ]);

    fixture.componentRef.setInput('sort', { field: 'updated_at', direction: 'desc' });
    fixture.detectChanges();
    const editedHeader = host.querySelectorAll<HTMLElement>('th.tpi-sortable-th')[3];
    expect(editedHeader.getAttribute('aria-sort')).toBe('descending');
    expect(versionHeader.getAttribute('aria-sort')).toBeNull();
  });

  it('names only the number of the latest version, which is what the bank lists', () => {
    expect(formatVersion(i18n, item({ versionNumber: 3, totalVersions: 3 }))).toBe('v3');
    expect(formatVersion(i18n, item())).toBe('v2 de 3');
  });

  it('identifies each row by its question without a column for the id', () => {
    const fixture = TestBed.createComponent(TheoryBankTableComponent);
    fixture.componentRef.setInput('items', [item()]);
    fixture.detectChanges();

    expect(fixture.componentInstance.columns().map(column => column.key)).not.toContain('itemId');
    expect(fixture.componentInstance.rows()[0]['itemId']).toBe(7);
  });

  it('forwards the question of a clicked row', () => {
    const fixture = TestBed.createComponent(TheoryBankTableComponent);
    const question = item();
    fixture.componentRef.setInput('items', [question]);
    fixture.detectChanges();

    let clicked: TheoryItemSummary | undefined;
    fixture.componentInstance.rowClick.subscribe(value => (clicked = value));
    fixture.componentInstance.onRowClick(fixture.componentInstance.rows()[0]);

    expect(clicked).toBe(question);
  });

  it('forwards an action of the row menu with the question of its row', () => {
    const fixture = TestBed.createComponent(TheoryBankTableComponent);
    const question = item();
    fixture.componentRef.setInput('items', [question]);
    fixture.detectChanges();

    let chosen: BankRowAction | undefined;
    fixture.componentInstance.action.subscribe(value => (chosen = value));
    fixture.componentInstance.onAction({ id: 'edit', label: 'Editar' }, { itemId: 7 });

    expect(chosen).toEqual({ id: 'edit', item: question });
  });

  it('shows the type and the usage as badges, with their text', () => {
    const fixture = TestBed.createComponent(TheoryBankTableComponent);
    fixture.componentRef.setInput('items', [item(), item({ itemId: 8, usedInContents: 0 })]);
    fixture.detectChanges();
    const badges = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('tbody generic-badge'),
      badge => badge.textContent?.trim(),
    );

    expect(badges).toEqual([
      'Opción múltiple',
      'Usada en 2 cuestionarios',
      'Opción múltiple',
      'Sin usar',
    ]);
    expect(fixture.componentInstance.isUsed({ itemId: 7 })).toBe(true);
    expect(fixture.componentInstance.isUsed({ itemId: 8 })).toBe(false);
  });

  it('gives each family of question types its own badge tone', () => {
    expect(typeTone('TRUE_FALSE')).toBe('primary');
    // Not `secondary`: the arcade "electric" palette paints it the same blue as `primary`.
    expect(typeTone('ORDERING')).toBe('success');
    expect(typeTone('OPEN_ANSWER')).toBe('gold');
    expect(typeTone('CALCULATED')).toBe('neutral');
  });

  it('marks the selected question by its id', () => {
    const fixture = TestBed.createComponent(TheoryBankTableComponent);
    fixture.componentRef.setInput('items', [item()]);
    fixture.componentRef.setInput('selectedId', 7);
    fixture.detectChanges();

    expect(fixture.componentInstance.selectedKey()).toBe('7');
  });
});
