import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';

import { provideSpanishI18n } from '../../../../../../core/i18n/i18n-testing';
import { AuditDiffComponent } from './audit-diff.component';

describe('AuditDiffComponent (S3-15)', () => {
  let fixture: ComponentFixture<AuditDiffComponent>;

  const render = (oldValue: unknown, newValue: unknown, subject = ''): HTMLElement => {
    fixture.componentRef.setInput('oldValue', oldValue);
    fixture.componentRef.setInput('newValue', newValue);
    fixture.componentRef.setInput('subject', subject);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  };

  const headers = (element: HTMLElement): string[] =>
    [...element.querySelectorAll('th')].map(cell => cell.textContent?.trim() ?? '');

  const cells = (element: HTMLElement): string[][] =>
    [...element.querySelectorAll('tbody tr')].map(row =>
      [...row.querySelectorAll('td')].map(
        cell => cell.textContent?.replace(/\s+/g, ' ').trim() ?? '',
      ),
    );

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideSpanishI18n()] });
    fixture = TestBed.createComponent(AuditDiffComponent);
  });

  it('plainChange_namesBothColumnsInTextAndMarksTheChange', () => {
    // GIVEN a parameter that went from 3 to 5 (HU20, scenario 1)

    // WHEN
    const element = render(3, 5, 'Intentos por desafío');

    // THEN
    expect(headers(element)).toEqual(['Antes', 'Después']);
    expect(cells(element)).toEqual([['3', '5, Cambió']]);
    expect(element.querySelector('caption')?.textContent).toContain('Intentos por desafío');
  });

  it('objectChange_comparesKeyByKeyWithTheKeysAsStored', () => {
    // GIVEN
    const before = { initialLives: 3, maxLives: 3 };
    const after = { initialLives: 3, maxLives: 5 };

    // WHEN
    const element = render(before, after);

    // THEN
    expect(headers(element)).toEqual(['Campo', 'Antes', 'Después']);
    expect(cells(element)).toEqual([
      ['initialLives', '3', '3'],
      ['maxLives', '3', '5, Cambió'],
    ]);
  });

  it('creation_readsNewRecordBefore', () => {
    // GIVEN a parameter created in the catalogue (PARAMETER_DEFINITION_CREATED)

    // WHEN
    const element = render(null, 'dd/MM/yyyy');

    // THEN
    expect(cells(element)).toEqual([['— (nuevo registro)', 'dd/MM/yyyy, Cambió']]);
  });

  it('removedKey_readsRemovedAfter', () => {
    // GIVEN
    const before = { average: 5, legacy: 1 };
    const after = { average: 5 };

    // WHEN
    const element = render(before, after);

    // THEN
    expect(cells(element)[1]).toEqual(['legacy', '1', '— (quitado), Cambió']);
  });

  it('withoutSubject_usesTheGenericCaption', () => {
    // GIVEN no name for what changed

    // WHEN
    const element = render(1, 2);

    // THEN
    expect(element.querySelector('caption')?.textContent?.trim()).toBe(
      'Comparación antes y después',
    );
  });
});
