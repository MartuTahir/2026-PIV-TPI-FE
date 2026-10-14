import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';

import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';

import { TheoryItem, TheoryItemType } from '../../data-access/theory-bank.models';
import { TheoryItemFormComponent } from './theory-item-form.component';

describe('TheoryItemFormComponent', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideSpanishI18n()] });
  });

  const render = (
    type: TheoryItemType,
    item: TheoryItem | null = null,
  ): { fixture: ComponentFixture<TheoryItemFormComponent>; component: TheoryItemFormComponent } => {
    const fixture = TestBed.createComponent(TheoryItemFormComponent);
    fixture.componentRef.setInput('type', type);
    fixture.componentRef.setInput('item', item);
    fixture.detectChanges();
    return { fixture, component: fixture.componentInstance };
  };

  const clozeItem = (text: string, blankCount: number, points: number[]): TheoryItem => ({
    itemId: 7,
    itemVersionId: 70,
    versionNumber: 1,
    statement: 'Completá el texto',
    type: 'CLOZE',
    authorId: 'teacher-1',
    totalVersions: 1,
    createdAt: '2026-10-01T10:00:00Z',
    payload: {
      text,
      blanks: Array.from({ length: blankCount }, () => ({ payload: {} })),
    },
    criterion: {
      totalPoints: 100,
      blanks: points.map(value => ({
        type: 'TRUE_FALSE',
        points: value,
        criterion: { correctValue: true },
      })),
    },
  });

  /** Writes the text and the subtype, points and key of each blank of a new CLOZE. */
  const fillJavaCloze = (component: TheoryItemFormComponent): void => {
    component.statement.set('Sobre Java');
    component.setClozeText('Java corre sobre la ___ y lo creó ___.');
    component.updateClozeBlank(0, {
      type: 'MULTIPLE_CHOICE',
      points: '60',
      options: ['JVM', 'CLR', 'V8'],
      correctIndex: 0,
    });
    component.updateClozeBlank(1, {
      type: 'SHORT_ANSWER',
      points: '40',
      answers: ['James Gosling'],
    });
  };

  it('builds the payload and criterion of a CLOZE as the service expects them', () => {
    const { component } = render('CLOZE');
    fillJavaCloze(component);

    const request = component.buildRequest();

    expect(request.type).toBe('CLOZE');
    expect(request.payload).toEqual({
      text: 'Java corre sobre la ___ y lo creó ___.',
      blanks: [{ payload: { options: ['JVM', 'CLR', 'V8'] } }, { payload: {} }],
    });
    expect(request.criterion).toEqual({
      totalPoints: 100,
      blanks: [
        { type: 'MULTIPLE_CHOICE', points: 60, criterion: { correctIndex: 0 } },
        { type: 'SHORT_ANSWER', points: 40, criterion: { answers: ['James Gosling'] } },
      ],
    });
    expect(component.validationError()).toBeNull();
  });

  it('sends the key of a true/false and a numeric blank, and drops blank accepted answers', () => {
    const { component } = render('CLOZE');
    component.statement.set('Números');
    component.setClozeText('La Tierra tiene ___ lunas y el agua hierve a ___ grados.');
    component.updateClozeBlank(0, { type: 'TRUE_FALSE', points: '50', correctValue: false });
    component.updateClozeBlank(1, {
      type: 'NUMERIC',
      points: '50',
      expectedValue: '100',
      tolerance: '2.5',
    });

    expect(component.buildRequest().criterion).toEqual({
      totalPoints: 100,
      blanks: [
        { type: 'TRUE_FALSE', points: 50, criterion: { correctValue: false } },
        { type: 'NUMERIC', points: 50, criterion: { expectedValue: 100, tolerance: 2.5 } },
      ],
    });
    expect(component.buildRequest().payload).toEqual({
      text: 'La Tierra tiene ___ lunas y el agua hierve a ___ grados.',
      blanks: [{ payload: {} }, { payload: {} }],
    });
  });

  it('rejects blanks whose points do not add up to 100', () => {
    const { component } = render('CLOZE');
    fillJavaCloze(component);
    component.updateClozeBlank(1, { points: '30' });

    expect(component.validationError()).toContain(
      'Los huecos suman 90 puntos y tienen que sumar 100.',
    );
  });

  it('rejects a text whose ___ do not match the blanks configured', () => {
    const { component } = render('CLOZE', clozeItem('Uno ___ dos', 2, [50, 50]));

    expect(component.validationError()).toContain(
      'El texto tiene 1 ___ y hay 2 huecos configurados',
    );
  });

  it('rejects a text without any blank, and a blank without points', () => {
    const { component } = render('CLOZE');
    component.statement.set('Sin huecos');
    component.setClozeText('Un texto sin huecos');

    expect(component.validationError()).toContain('El texto no tiene huecos');

    component.setClozeText('Un texto con ___');
    expect(component.validationError()).toContain(
      'El hueco 1 tiene que valer un número entero de puntos',
    );
  });

  it('keeps one blank for each ___ as the text changes, and the blanks already typed', () => {
    const { component } = render('CLOZE');
    component.setClozeText('a ___ b');
    component.updateClozeBlank(0, { points: '100', answers: ['x'], type: 'SHORT_ANSWER' });

    component.setClozeText('a ___ b ___ c');
    expect(component.clozeBlanks().length).toBe(2);
    expect(component.clozeBlanks()[0].points).toBe('100');
    expect(component.clozeBlanks()[1].points).toBe('');

    component.setClozeText('sin huecos');
    expect(component.clozeBlanks()).toEqual([]);
  });

  it('starts from a saved CLOZE and sends it back unchanged', () => {
    const item = clozeItem('Uno ___ dos ___', 2, [70, 30]);
    const { component } = render('CLOZE', item);

    expect(component.validationError()).toBeNull();
    expect(component.buildRequest().payload).toEqual(item.payload);
    expect(component.buildRequest().criterion).toEqual(item.criterion);
  });

  it('shows one card per blank, next to the text', () => {
    const { component, fixture } = render('CLOZE');
    fillJavaCloze(component);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelectorAll('.cloze-blank-card').length).toBe(2);
    expect(el.textContent).toContain('Los huecos suman 100 puntos');
  });

  describe('calculated questions (HU38)', () => {
    const renderCalc = (
      type: TheoryItemType,
      item: TheoryItem | null = null,
      fieldErrors: Record<string, string> = {},
    ): {
      fixture: ComponentFixture<TheoryItemFormComponent>;
      component: TheoryItemFormComponent;
    } => {
      const fixture = TestBed.createComponent(TheoryItemFormComponent);
      fixture.componentRef.setInput('type', type);
      fixture.componentRef.setInput('item', item);
      fixture.componentRef.setInput('fieldErrors', fieldErrors);
      fixture.detectChanges();
      return { fixture, component: fixture.componentInstance };
    };

    const storedCalculated = (
      type: TheoryItemType,
      payload: unknown,
      criterion: unknown,
    ): TheoryItem => ({
      itemId: 9,
      itemVersionId: 90,
      versionNumber: 1,
      statement: 'El doble de {b}',
      type,
      authorId: 'teacher-1',
      totalVersions: 1,
      createdAt: '2026-10-01T10:00:00Z',
      payload,
      criterion,
    });

    /** Two integer variables, b and h, from 1 to 10, with the area as the key. */
    const fillArea = (component: TheoryItemFormComponent): void => {
      component.statement.set('Un rectángulo de base {b} y altura {h}: ¿cuál es su área?');
      component.updateCalcVariable(0, { name: 'b', min: '1', max: '10', type: 'INTEGER' });
      component.addCalcVariable();
      component.updateCalcVariable(1, { name: 'h', min: '1', max: '10', type: 'INTEGER' });
      component.calcFormula.set('b * h');
      component.calcTolerance.set('0.5');
    };

    it('sends the variables, the formula and the tolerance of a CALCULATED question', () => {
      const { component } = renderCalc('CALCULATED');
      fillArea(component);

      const request = component.buildRequest();

      expect(request.type).toBe('CALCULATED');
      expect(request.payload).toEqual({
        variables: [
          { name: 'b', min: 1, max: 10, type: 'INTEGER' },
          { name: 'h', min: 1, max: 10, type: 'INTEGER' },
        ],
      });
      expect(request.payload).not.toHaveProperty('formula');
      expect(request.criterion).toEqual({ formula: 'b * h', tolerance: 0.5 });
      expect(component.validationError()).toBeNull();
      expect(component.isComplete()).toBe(true);
    });

    it('sends a CALCULATED_SIMPLE with one variable, a linear formula and a tolerance', () => {
      const { fixture, component } = renderCalc('CALCULATED_SIMPLE');
      component.statement.set('Si x vale {x}, ¿cuánto vale 3 * x + 2?');
      component.updateCalcVariable(0, { name: 'x', min: '1', max: '10', type: 'DECIMAL' });
      component.calcFormula.set('3 * x + 2');
      component.calcTolerance.set('0.01');

      expect(component.buildRequest().payload).toEqual({
        variables: [{ name: 'x', min: 1, max: 10, type: 'DECIMAL' }],
      });
      expect(component.buildRequest().criterion).toEqual({ formula: '3 * x + 2', tolerance: 0.01 });
      expect(component.validationError()).toBeNull();
      // The simple form keeps one variable: there is no button to add another.
      expect((fixture.nativeElement as HTMLElement).textContent).not.toContain('Agregar variable');
    });

    it('sends the distractor count of a CALCULATED_MULTIPLE_CHOICE, and no tolerance', () => {
      const { component } = renderCalc('CALCULATED_MULTIPLE_CHOICE');
      component.statement.set('¿Cuál es el doble de {b}?');
      component.updateCalcVariable(0, { name: 'b', min: '1', max: '10', type: 'INTEGER' });
      component.calcFormula.set('b * 2');

      const criterion = component.buildRequest().criterion;
      expect(criterion).toEqual({ formula: 'b * 2', distractorCount: 3 });
      expect(Object.keys(criterion as object)).toEqual(['formula', 'distractorCount']);

      component.calcDistractors.set('5');
      expect(component.buildRequest().criterion).toEqual({ formula: 'b * 2', distractorCount: 5 });
      expect(component.validationError()).toBeNull();
    });

    it('starts from a saved calculated question and sends it back unchanged', () => {
      const payload = { variables: [{ name: 'b', min: 1, max: 10, type: 'INTEGER' }] };
      const criterion = { formula: 'b * 2', distractorCount: 3 };
      const { component } = renderCalc(
        'CALCULATED_MULTIPLE_CHOICE',
        storedCalculated('CALCULATED_MULTIPLE_CHOICE', payload, criterion),
      );

      expect(component.validationError()).toBeNull();
      expect(component.buildRequest().payload).toEqual(payload);
      expect(component.buildRequest().criterion).toEqual(criterion);
    });

    it('rejects a variable name the formula cannot read, or one that repeats', () => {
      const reserved = renderCalc('CALCULATED').component;
      reserved.statement.set('Raíz de {sqrt}');
      reserved.updateCalcVariable(0, { name: 'sqrt', min: '1', max: '10', type: 'INTEGER' });
      reserved.calcFormula.set('sqrt * 2');
      expect(reserved.validationError()).toContain('usa un nombre reservado de la fórmula (sqrt)');

      const invalid = renderCalc('CALCULATED').component;
      invalid.updateCalcVariable(0, { name: '2x', min: '1', max: '10', type: 'INTEGER' });
      expect(invalid.validationError()).toContain('tiene que tener un nombre válido');

      const repeated = renderCalc('CALCULATED').component;
      repeated.updateCalcVariable(0, { name: 'b', min: '1', max: '10', type: 'INTEGER' });
      repeated.addCalcVariable();
      repeated.updateCalcVariable(1, { name: 'b', min: '1', max: '10', type: 'INTEGER' });
      expect(repeated.validationError()).toContain('La variable 2 repite el nombre b.');
    });

    it('rejects a range whose minimum is not below its maximum, or whose bounds the type cannot take', () => {
      const inverted = renderCalc('CALCULATED').component;
      inverted.updateCalcVariable(0, { name: 'b', min: '10', max: '1', type: 'INTEGER' });
      expect(inverted.validationError()).toContain('mínimo menor que su máximo');

      const integerBounds = renderCalc('CALCULATED').component;
      integerBounds.updateCalcVariable(0, { name: 'b', min: '1', max: '2.5', type: 'INTEGER' });
      expect(integerBounds.validationError()).toContain('La variable 1 es entera');

      const decimalBounds = renderCalc('CALCULATED').component;
      decimalBounds.updateCalcVariable(0, { name: 'b', min: '0.123', max: '5', type: 'DECIMAL' });
      expect(decimalBounds.validationError()).toContain('admiten hasta 2 decimales');
    });

    it('rejects a formula that uses an undeclared name, and a variable the formula does not use', () => {
      const { component } = renderCalc('CALCULATED');
      fillArea(component);
      component.calcFormula.set('b * c');

      expect(component.validationError()).toContain('«c», que no es una variable declarada');
      expect(component.validationError()).toContain('«h» no se usa en la fórmula');
    });

    it('rejects a {name} in the statement that is not a declared variable', () => {
      const { component } = renderCalc('CALCULATED');
      fillArea(component);
      component.statement.set('Base {b} y altura {z}');

      expect(component.validationError()).toContain('El enunciado usa {z}');
    });

    it('rejects a negative tolerance, a distractor count out of 2 to 5, and too many variables', () => {
      const tolerance = renderCalc('CALCULATED').component;
      fillArea(tolerance);
      tolerance.calcTolerance.set('-1');
      expect(tolerance.validationError()).toContain('mayor o igual que 0');

      const distractors = renderCalc('CALCULATED_MULTIPLE_CHOICE').component;
      fillArea(distractors);
      distractors.calcDistractors.set('6');
      expect(distractors.validationError()).toContain('un número entero de 2 a 5');

      const tooMany = renderCalc('CALCULATED').component;
      tooMany.calcVariables.set(
        Array.from({ length: 11 }, (_, i) => ({
          name: `v${i}`,
          min: '1',
          max: '2',
          type: 'INTEGER' as const,
        })),
      );
      expect(tooMany.validationError()).toContain('Puede tener como máximo 10 variables');
    });

    it('rejects a simple calculated question with more than one variable', () => {
      const { component } = renderCalc('CALCULATED_SIMPLE');
      fillArea(component);
      component.calcFormula.set('b * h');
      component.calcTolerance.set('0');

      expect(component.validationError()).toContain('La calculada simple tiene una sola variable.');
    });

    it('shows the message the backend sends for a variable next to that variable', () => {
      const message = 'El nombre de la variable no es válido: letras, números o guion bajo';
      const { fixture, component } = renderCalc('CALCULATED', null, {
        'payload.variables[1].name': message,
        'criterion.formula': 'La fórmula no es válida',
      });
      fillArea(component);
      fixture.componentRef.setInput('fieldErrors', {
        'payload.variables[1].name': message,
        'criterion.formula': 'La fórmula no es válida',
      });
      fixture.detectChanges();

      expect(component.getCalcVariableError(1)).toBe(message);
      expect(component.getCalcVariableError(0)).toBe('');
      expect(component.getFieldError('criterion.formula')).toBe('La fórmula no es válida');
    });

    it('draws one row per variable, with the add button while there is room', () => {
      const { fixture, component } = renderCalc('CALCULATED');
      const el = fixture.nativeElement as HTMLElement;
      expect(el.querySelectorAll('.calc-variable-row').length).toBe(1);

      component.addCalcVariable();
      fixture.detectChanges();
      expect(el.querySelectorAll('.calc-variable-row').length).toBe(2);
      expect(el.textContent).toContain('Agregar variable');
    });
  });

  describe('two columns (question editor)', () => {
    const renderColumns = (type: TheoryItemType, columns: boolean): HTMLElement => {
      const fixture = TestBed.createComponent(TheoryItemFormComponent);
      fixture.componentRef.setInput('type', type);
      fixture.componentRef.setInput('columns', columns);
      fixture.detectChanges();
      return fixture.nativeElement as HTMLElement;
    };

    it('keeps the statement apart from the answer of the question type', () => {
      const el = renderColumns('MULTIPLE_CHOICE', true);

      expect(el.classList.contains('columns')).toBe(true);
      expect(el.querySelector('.item-form-lead generic-textarea')).not.toBeNull();
      expect(el.querySelector('.item-form-lead .options-list')).toBeNull();
      expect(el.querySelector('.item-form-answer .options-list')).not.toBeNull();
    });

    it('puts the variables of a calculated question with its answer', () => {
      const el = renderColumns('CALCULATED_SIMPLE', true);

      const answer = el.querySelector('.item-form-answer')?.textContent;
      expect(answer).toContain('Variables');
      expect(answer).toContain('Fórmula');
    });

    it('stays in one column unless asked, as the quiz composition uses it', () => {
      const el = renderColumns('MULTIPLE_CHOICE', false);

      expect(el.classList.contains('columns')).toBe(false);
    });

    it('drops the explanations that only repeat what the fields show', () => {
      expect(renderColumns('MATCHING', true).textContent).not.toContain('Ingrese los conceptos');
      expect(renderColumns('MATCHING', true).textContent).not.toContain('Asocie cada concepto');
      expect(renderColumns('SHORT_ANSWER', true).textContent).not.toContain(
        'Ingrese las variantes',
      );
      expect(renderColumns('ORDERING', true).textContent).not.toContain('Ingrese los elementos');
    });

    it('keeps the explanations that teach a rule', () => {
      expect(renderColumns('MISSING_WORD', true).textContent).toContain('___');
      expect(renderColumns('NUMERIC', true).textContent).toContain('tolerancia');
      expect(renderColumns('ORDERING', true).textContent).toContain('desordenados');
    });
  });

  describe('code the student reads to answer', () => {
    const codeItem: TheoryItem = {
      itemId: 9,
      itemVersionId: 90,
      versionNumber: 1,
      statement: '¿Qué imprime?\n\n```java\nint x = 3;\nSystem.out.println(x * 2);\n```',
      type: 'NUMERIC',
      authorId: 'teacher-1',
      totalVersions: 1,
      createdAt: '2026-10-01T10:00:00Z',
      payload: {},
      criterion: { correctValue: 6, tolerance: 0 },
    };

    const buttons = (el: HTMLElement, text: string): HTMLButtonElement[] =>
      Array.from(el.querySelectorAll<HTMLButtonElement>('button')).filter(button =>
        button.textContent?.includes(text),
      );

    it('offers to add code under the statement, without a code field until asked', () => {
      const { fixture, component } = render('NUMERIC');
      const el = fixture.nativeElement as HTMLElement;

      expect(el.querySelector('.statement-code')).toBeNull();
      buttons(el, 'Agregar código')[0].click();
      fixture.detectChanges();

      expect(component.hasCode()).toBe(true);
      expect(el.querySelector('.statement-code textarea')).not.toBeNull();
      expect(el.querySelector('.statement-code generic-select')).not.toBeNull();
    });

    it('sends the code inside the statement, as a fence the backend stores as text', () => {
      const { component } = render('NUMERIC');
      component.statement.set('¿Qué imprime?');
      component.addCode();
      component.codeLanguage.set('python');
      component.codeSource.set('print(2 * 3)');

      expect(component.buildRequest().statement).toBe(
        '¿Qué imprime?\n\n```python\nprint(2 * 3)\n```',
      );
    });

    it('loads the code of a question being edited apart from its text', () => {
      const { fixture, component } = render('NUMERIC', codeItem);
      const el = fixture.nativeElement as HTMLElement;

      expect(component.statement()).toBe('¿Qué imprime?');
      expect(component.hasCode()).toBe(true);
      expect(component.codeLanguage()).toBe('java');
      expect(component.codeSource()).toBe('int x = 3;\nSystem.out.println(x * 2);');
      expect(el.querySelector<HTMLTextAreaElement>('.statement-code textarea')?.value).toContain(
        'System.out.println',
      );
    });

    it('drops the code when the professor removes it', () => {
      const { fixture, component } = render('NUMERIC', codeItem);
      const el = fixture.nativeElement as HTMLElement;

      buttons(el, 'Quitar código')[0].click();
      fixture.detectChanges();

      expect(component.hasCode()).toBe(false);
      expect(el.querySelector('.statement-code')).toBeNull();
      expect(component.buildRequest().statement).toBe('¿Qué imprime?');
    });

    it('keeps the code with the statement, in the left column of the editor', () => {
      const fixture = TestBed.createComponent(TheoryItemFormComponent);
      fixture.componentRef.setInput('type', 'NUMERIC');
      fixture.componentRef.setInput('item', codeItem);
      fixture.componentRef.setInput('columns', true);
      fixture.detectChanges();

      const lead = (fixture.nativeElement as HTMLElement).querySelector('.item-form-lead');
      expect(lead?.querySelector('.statement-code')).not.toBeNull();
    });
  });
});
