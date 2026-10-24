import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';

import { GenericTable } from '@2026-p4-fe/ui';

import { beforeEach, describe, expect, it } from 'vitest';

import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';
import { elementOf, textOf } from '../../../../../testing/dom.testing';
import { SqlTable } from '../../data-access/sql-attempt.models';

import { SqlReferenceComponent } from './sql-reference.component';

const department: SqlTable = {
  name: 'department',
  columns: [
    { name: 'id', type: 'INT', primaryKey: true, nullable: false, references: null },
    { name: 'name', type: 'NVARCHAR(50)', primaryKey: false, nullable: false, references: null },
  ],
  rows: [
    [1, 'IT'],
    [2, 'HR'],
  ],
  rowCount: 2,
  truncated: false,
};

const employee: SqlTable = {
  name: 'employee',
  columns: [
    { name: 'id', type: 'INT', primaryKey: true, nullable: false, references: null },
    { name: 'salary', type: 'DECIMAL(10,2)', primaryKey: false, nullable: true, references: null },
    {
      name: 'department_id',
      type: 'INT',
      primaryKey: false,
      nullable: true,
      references: { table: 'department', column: 'id' },
    },
  ],
  rows: [
    [1, 1500, 1],
    [2, null, null],
  ],
  rowCount: 40,
  truncated: true,
};

describe('SqlReferenceComponent', () => {
  let fixture: ComponentFixture<SqlReferenceComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [SqlReferenceComponent],
      providers: [provideSpanishI18n()],
    });
    fixture = TestBed.createComponent(SqlReferenceComponent);
    fixture.componentRef.setInput('schema', 'CREATE TABLE department (id INT);');
    fixture.componentRef.setInput('seed', "INSERT INTO department VALUES (1, 'IT');");
  });

  const show = (tables: readonly SqlTable[] | null): void => {
    fixture.componentRef.setInput('tables', tables);
    fixture.detectChanges();
  };

  const clickText = (selector: string, text: string): void => {
    const target = Array.from(elementOf(fixture).querySelectorAll<HTMLElement>(selector)).find(
      element => element.textContent?.includes(text),
    );
    if (!target) throw new Error(`Nothing with text ${text}`);
    target.click();
    fixture.detectChanges();
  };

  it('offers the two tabs and one pill per table, starting on the first table', () => {
    show([department, employee]);

    const text = textOf(fixture);
    expect(text).toContain('Datos de prueba');
    expect(text).toContain('Estructura de tablas');
    expect(text).toContain('department');
    expect(text).toContain('employee');
    expect(text).toContain('2 filas');
    expect(text).toContain('IT');
  });

  it('switches the grid to the table of the pill and spells out NULL', () => {
    show([department, employee]);

    clickText('generic-segmented button', 'employee');

    const text = textOf(fixture);
    expect(text).toContain('1500');
    expect(text).toContain('NULL');
    expect(text).not.toContain('HR');
  });

  it('warns when the table has more rows than the ones shown', () => {
    show([department, employee]);

    clickText('generic-segmented button', 'employee');

    expect(textOf(fixture)).toContain('Se muestran 2 de 40 filas.');
  });

  it('previews six rows of a long table, expands in place and folds back', () => {
    const long: SqlTable = {
      ...department,
      rows: Array.from({ length: 9 }, (_, index) => [index + 1, `dept-${index + 1}`]),
      rowCount: 9,
    };
    show([long]);

    expect(elementOf(fixture).querySelectorAll('tbody tr').length).toBe(6);
    clickText('button', 'Ver las 9 filas');
    expect(elementOf(fixture).querySelectorAll('tbody tr').length).toBe(9);
    clickText('button', 'Mostrar menos');
    expect(elementOf(fixture).querySelectorAll('tbody tr').length).toBe(6);
  });

  it('shows DECIMAL columns with the decimals of their type', () => {
    const priced: SqlTable = {
      name: 'item',
      columns: [
        {
          name: 'price',
          type: 'DECIMAL(10,2)',
          primaryKey: false,
          nullable: true,
          references: null,
        },
        { name: 'qty', type: 'INT', primaryKey: false, nullable: true, references: null },
      ],
      rows: [[2300.5, 3]],
      rowCount: 1,
      truncated: false,
    };
    show([priced]);

    expect(textOf(fixture)).toContain('2300.50');
    expect(textOf(fixture)).not.toContain('3.00');
  });

  it('folds the whole card with a button that says whether it is open', () => {
    show([department]);

    const toggle = elementOf(fixture).querySelector('generic-disclosure .toggle');
    expect(toggle).not.toBeNull();
    expect(
      elementOf(fixture).querySelector('generic-disclosure .shell')?.classList.contains('is-open'),
    ).toBe(true);
  });

  it('right-aligns the numeric columns and leaves the text ones to the left', () => {
    show([department, employee]);

    const grid = fixture.debugElement.query(By.directive(GenericTable))
      .componentInstance as GenericTable;
    const aligns = grid.columns().map(column => column.align ?? 'left');

    expect(aligns[0]).toBe('right');
    expect(aligns[1]).toBe('left');
  });

  it('shows the structure with the full type and the constraints as text badges', () => {
    show([department, employee]);

    clickText('[role="tab"]', 'Estructura de tablas');

    const text = textOf(fixture);
    expect(text).toContain('NVARCHAR(50)');
    expect(text).toContain('DECIMAL(10,2)');
    expect(text).toContain('PK');
    expect(text).toContain('NOT NULL');
    expect(text).toContain('FK → department.id');
  });

  it('keeps the note about hidden cases and opens the SQL as text', () => {
    show([department]);

    expect(textOf(fixture)).toContain(
      'Probar usa estos datos. Entregar también evalúa casos ocultos.',
    );
    clickText('button', 'Ver SQL');

    expect(textOf(fixture)).toContain('CREATE TABLE department (id INT);');
    expect(textOf(fixture)).toContain("INSERT INTO department VALUES (1, 'IT');");
  });

  it('without tables (an older back) only offers the SQL as text, and breaks nothing', () => {
    show(null);

    const text = textOf(fixture);
    expect(text).not.toContain('Datos de prueba');
    expect(elementOf(fixture).querySelector('generic-tabs')).toBeNull();
    expect(text).toContain('Probar usa estos datos.');
    clickText('button', 'Ver SQL');
    expect(textOf(fixture)).toContain('CREATE TABLE department (id INT);');
  });
});
