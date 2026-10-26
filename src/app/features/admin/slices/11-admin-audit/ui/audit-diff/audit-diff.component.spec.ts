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

  it('objectChange_comparesKeyByKeyWithTheReadableNameOfEachKey', () => {
    // GIVEN
    const before = { initialLives: 3, maxLives: 3 };
    const after = { initialLives: 3, maxLives: 5 };

    // WHEN
    const element = render(before, after);

    // THEN
    expect(headers(element)).toEqual(['Campo', 'Antes', 'Después']);
    expect(cells(element)).toEqual([
      ['Vidas iniciales', '3', '3'],
      ['Vidas máximas', '3', '5, Cambió'],
    ]);
  });

  it('creation_readsNewRecordBefore', () => {
    // GIVEN a parameter created in the catalogue (PARAMETER_DEFINITION_CREATED)

    // WHEN
    const element = render(null, 'dd/MM/yyyy');

    // THEN: a value a record starts with is not a change
    expect(cells(element)).toEqual([['— (nuevo registro)', 'dd/MM/yyyy']]);
  });

  it('definitionCreated_listsEveryFieldWithoutMarkingAnyAsChanged', () => {
    // GIVEN the new_value of PARAMETER_DEFINITION_CREATED (BE #225), with an empty description
    const created = {
      param_key: 'PAR-25',
      name: 'Intentos por desafío',
      description: null,
      owner_microservice: 'challenges',
      parameter_type: 'GLOBAL',
      value_type: 'INTEGER',
      validation_rules: { min: 1, max: 10 },
      default_value: 3,
      status: 'ACTIVE',
    };

    // WHEN
    const element = render(null, created, 'Intentos por desafío');

    // THEN
    const lines = cells(element);
    expect(lines.length).toBe(9);
    expect(element.textContent).not.toContain('Cambió');
    expect(lines.every(line => line[1] === '— (nuevo registro)')).toBe(true);
    // A field the record starts without was never removed
    expect(lines[2]).toEqual(['Descripción', '— (nuevo registro)', '—']);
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

  it('nullFieldRemoved_marksTheRemovalWithoutConfusingItWithAnEmptyValue', () => {
    // GIVEN a stored null value followed by an absent key

    // WHEN
    const element = render({ a: null }, {});

    // THEN
    expect(cells(element)).toEqual([['a', '—', '— (quitado), Cambió']]);
  });

  it('nullFieldAdded_showsAnEmptyValueWithoutCallingItRemoved', () => {
    // GIVEN an absent key followed by a stored null value

    // WHEN
    const element = render({}, { a: null });

    // THEN
    expect(cells(element)).toEqual([['a', '—', '—, Cambió']]);
  });

  it('removedObject_listsEveryFieldAsRemovedAndChanged', () => {
    // GIVEN an object value that was there and is gone

    // WHEN
    const element = render({ initialLives: 3, maxLives: 5 }, null);

    // THEN
    expect(headers(element)).toEqual(['Campo', 'Antes', 'Después']);
    expect(cells(element)).toEqual([
      ['Vidas iniciales', '3', '— (quitado), Cambió'],
      ['Vidas máximas', '5', '— (quitado), Cambió'],
    ]);
  });

  it('typeChange_showsTheQuotesThatTellTheValuesApart', () => {
    // GIVEN 3 against "3"

    // WHEN
    const element = render(3, '3');

    // THEN
    expect(cells(element)).toEqual([['3', '"3", Cambió']]);
  });

  it('objectChange_everyColumnHoldsItsValueInAWrappingSpan', () => {
    // GIVEN a long compact JSON, which has no spaces to break at
    const before = { rules: { min: 1, max: 10, allowed: ['recursion', 'iteration', 'arrays'] } };

    // WHEN
    const element = render(before, { rules: null });

    // THEN: Campo, Antes and Después wrap it, not only Después
    const firstRow = element.querySelector('tbody tr');
    expect(firstRow?.querySelectorAll('td .value').length).toBe(3);
  });

  it('definitionCreated_namesFieldsAndCodesInPlainLanguage', () => {
    // GIVEN the new_value of a dynamic parameter, as the backend stores it
    const created = {
      param_key: 'PAR-30',
      name: 'Largo del apodo',
      owner_microservice: 'T01_USERS',
      parameter_type: 'COURSE',
      value_type: 'STRING',
      validation_rules: { max_length: 20, min_length: 5 },
      default_value: 'x',
      status: 'ACTIVE',
    };

    // WHEN
    const lines = cells(render(null, created));

    // THEN
    expect(lines.map(line => line[0])).toEqual([
      'Clave',
      'Nombre',
      'Área responsable',
      'Alcance',
      'Tipo de dato',
      'Límites permitidos',
      'Valor inicial',
      'Estado',
    ]);
    expect(lines.map(line => line[2])).toEqual([
      'PAR-30',
      'Largo del apodo',
      'Usuarios y Autenticación',
      'Curso',
      'Texto libre',
      'Largo máximo: 20 · Largo mínimo: 5',
      'x',
      'Activo',
    ]);
  });

  it('unknownFieldAndCode_stayAsStoredSoNoDataIsHidden', () => {
    // GIVEN a field and a status the dictionary does not know
    const created = { brand_new_flag: 'WEIRD_CODE', status: 'ON_HOLD' };

    // WHEN
    const lines = cells(render(null, created));

    // THEN
    expect(lines).toEqual([
      ['brand_new_flag', '— (nuevo registro)', 'WEIRD_CODE'],
      ['Estado', '— (nuevo registro)', 'ON_HOLD'],
    ]);
  });

  it('renamedField_keepsTheStoredNameAsTooltipForSupport', () => {
    // GIVEN a field the dictionary renames and one it does not
    const element = render({ max_lives: 3, other: 1 }, { max_lives: 5, other: 1 });

    // WHEN
    const tooltips = [...element.querySelectorAll('tbody td .value[title]')].map(cell =>
      cell.getAttribute('title'),
    );

    // THEN: only the renamed one carries its stored name
    expect(tooltips).toEqual(['max_lives']);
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
