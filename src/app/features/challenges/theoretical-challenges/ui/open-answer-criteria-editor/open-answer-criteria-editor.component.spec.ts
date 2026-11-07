import { ComponentFixture, TestBed } from '@angular/core/testing';

import { beforeEach, describe, expect, it } from 'vitest';

import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';
import { OpenAnswerGradingCriterion } from '../../data-access/theory-bank.models';
import { OpenAnswerCriteriaEditorComponent } from './open-answer-criteria-editor.component';

describe('OpenAnswerCriteriaEditorComponent (D24)', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideSpanishI18n()] });
  });

  const render = (
    criteria: OpenAnswerGradingCriterion[] = [],
    generalInstructions = '',
  ): ComponentFixture<OpenAnswerCriteriaEditorComponent> => {
    const fixture = TestBed.createComponent(OpenAnswerCriteriaEditorComponent);
    fixture.componentRef.setInput('criteria', criteria);
    fixture.componentRef.setInput('generalInstructions', generalInstructions);
    fixture.detectChanges();
    return fixture;
  };

  const element = (fixture: ComponentFixture<OpenAnswerCriteriaEditorComponent>): HTMLElement =>
    fixture.nativeElement as HTMLElement;

  const text = (fixture: ComponentFixture<OpenAnswerCriteriaEditorComponent>): string =>
    element(fixture).textContent?.replace(/\s+/g, ' ') ?? '';

  const row = (key: string, weight: number, name = key): OpenAnswerGradingCriterion => ({
    key,
    name,
    description: `About ${name}`,
    weight,
  });

  it('is optional: it offers "Agregar criterios", which starts with one row worth 100', () => {
    const fixture = render();
    const add = element(fixture).querySelector<HTMLButtonElement>('.add-criterion');

    expect(add?.textContent).toContain('Agregar criterios');
    add?.click();
    fixture.detectChanges();

    expect(fixture.componentInstance.criteria()).toEqual([
      { key: '', name: '', description: '', weight: 100 },
    ]);
    expect(element(fixture).querySelectorAll('.criterion-row')).toHaveLength(1);
    expect(text(fixture)).toContain('Suma: 100 / 100');
  });

  it('makes the key from the name without repeating it', () => {
    const fixture = render();
    const editor = fixture.componentInstance;

    editor.add();
    editor.rename(0, 'Claridad Conceptual');
    editor.add();
    editor.rename(1, 'Claridad conceptual');

    expect(editor.criteria().map(each => each.key)).toEqual([
      'claridad_conceptual',
      'claridad_conceptual_2',
    ]);
  });

  it('keeps the key of a saved criterion when it is renamed', () => {
    const fixture = render([row('concept', 100, 'Concept')]);
    const editor = fixture.componentInstance;

    editor.rename(0, 'Main idea');

    expect(editor.criteria()[0]).toMatchObject({ key: 'concept', name: 'Main idea' });
  });

  it('locks "Agregar" at 10 rows, so the 11th cannot be added', () => {
    const ten = Array.from({ length: 10 }, (_, i) => row(`c${i}`, 10));
    const fixture = render(ten);
    const add = element(fixture).querySelector<HTMLButtonElement>('.add-criterion');

    expect(add?.disabled).toBe(true);
    expect(text(fixture)).toContain('Llegaste al máximo de 10 criterios.');
    fixture.componentInstance.add();

    expect(fixture.componentInstance.criteria()).toHaveLength(10);
  });

  it('accepts 33,3 + 33,3 + 33,4 as 100, in any order', () => {
    // 33.4 + 33.3 + 33.3 is 99.99999999999999 in plain floating point.
    const fixture = render([row('a', 33.4), row('b', 33.3), row('c', 33.3)]);

    expect(text(fixture)).toContain('Suma: 100 / 100');
    expect(text(fixture)).not.toContain('Los pesos tienen que sumar 100');
  });

  it('does not accept a sum of 100 made with a weight out of range', () => {
    const fixture = render([row('a', 150), row('b', -50)]);

    expect(text(fixture)).toContain('Suma: 100 / 100');
    expect(text(fixture)).toContain('Los pesos tienen que sumar 100');
  });

  it('warns while the sum is 99,99', () => {
    const fixture = render([row('a', 50), row('b', 49.99)]);

    expect(text(fixture)).toContain('Suma: 99,99 / 100');
    expect(text(fixture)).toContain('Los pesos tienen que sumar 100');
  });

  it('keeps a typed weight with its decimals, and warns about one out of range', () => {
    const fixture = render([row('a', 100)]);
    const editor = fixture.componentInstance;

    editor.weigh(0, '33.33');
    expect(editor.criteria()[0].weight).toBe(33.33);

    editor.weigh(0, '0');
    fixture.detectChanges();
    expect(element(fixture).querySelector('.criterion-row')?.textContent).toContain(
      'El peso tiene que ser mayor que 0 y hasta 100',
    );
  });

  it('counts an emoji as one character in the total text', () => {
    const fixture = render([{ key: 'a', name: '🙂', description: 'ab', weight: 100 }], 'xyz');

    // 1 (emoji) + 2 + 3, not 7 as UTF-16 would count it.
    expect(text(fixture)).toContain('Texto total: 6 / 4000');
  });

  it('warns when names, descriptions and the general instruction go over 4000', () => {
    const fixture = render([row('a', 100)], 'x'.repeat(4000));

    expect(text(fixture)).toContain('se pasan de 4000 caracteres');
  });

  it('shows a back problem of a criterion on its own row (index from 0)', () => {
    const fixture = render([row('a', 50), row('b', 50)]);
    fixture.componentRef.setInput('errors', {
      'criterion.criteria[1].weight': 'El peso tiene que ser mayor que 0 y hasta 100',
    });
    fixture.detectChanges();

    const rows = element(fixture).querySelectorAll('.criterion-row');
    expect(rows[0].textContent).not.toContain('El peso tiene que ser');
    expect(rows[1].textContent).toContain('El peso tiene que ser mayor que 0 y hasta 100');
  });

  it.each([
    ['name', '.criterion-name', 'Poné un nombre al criterio'],
    ['description', 'generic-textarea', 'Describí el criterio'],
    ['weight', '.criterion-weight', 'El peso admite hasta 2 decimales'],
  ])('reads criterion.criteria[i].%s under its own box', (field, box, message) => {
    const fixture = render([row('a', 50), row('b', 50)]);
    fixture.componentRef.setInput('errors', { [`criterion.criteria[0].${field}`]: message });
    fixture.detectChanges();

    const [first, second] = Array.from(element(fixture).querySelectorAll('.criterion-row'));
    expect(first.querySelector(box)?.textContent).toContain(message);
    expect(second.textContent).not.toContain(message);
  });

  it('shows a problem of the key under the name, which the key comes from', () => {
    const fixture = render([row('a', 50), row('b', 50)]);
    fixture.componentRef.setInput('errors', {
      'criterion.criteria[1].key': 'Hay dos criterios con la misma clave',
    });
    fixture.detectChanges();

    const second = element(fixture).querySelectorAll('.criterion-row')[1];
    expect(second.querySelector('.criterion-name')?.textContent).toContain(
      'Hay dos criterios con la misma clave',
    );
  });

  it('warns about a weight with more than 2 decimals before sending', () => {
    const fixture = render([row('a', 100)]);

    fixture.componentInstance.weigh(0, '33.333');
    fixture.detectChanges();

    expect(element(fixture).querySelector('.criterion-weight')?.textContent).toContain(
      'El peso admite hasta 2 decimales',
    );
  });

  describe('course library (T-R4)', () => {
    it('appends a criterion from elsewhere with its own key, and stops at 10', () => {
      const fixture = render([row('a', 100)]);
      const editor = fixture.componentInstance;

      expect(
        editor.append({ ...row('claridad', 0), savedCriterionRef: { id: 'sc-1', version: 2 } }),
      ).toBe(true);
      fixture.detectChanges();

      expect(editor.criteria().map(each => each.key)).toEqual(['a', 'claridad']);
      expect(text(fixture)).toContain('De la biblioteca · v2');

      const full = render(Array.from({ length: 10 }, (_, i) => row(`c${i}`, 10)));
      expect(full.componentInstance.append(row('extra', 0))).toBe(false);
      expect(full.componentInstance.criteria()).toHaveLength(10);
    });

    it('offers saving each row only when the library is available, and says which one', () => {
      const fixture = render([
        row('a', 50),
        { ...row('b', 50), savedCriterionRef: { id: 'x', version: 1 } },
      ]);
      expect(element(fixture).querySelector('.save-criterion')).toBeNull();

      fixture.componentRef.setInput('library', true);
      fixture.detectChanges();
      const saved: number[] = [];
      fixture.componentInstance.saveRow.subscribe(index => saved.push(index));
      const buttons = element(fixture).querySelectorAll<HTMLButtonElement>('.save-criterion');

      expect(buttons[0].getAttribute('aria-label')).toBe('Guardar el criterio 1 en la biblioteca');
      expect(buttons[1].getAttribute('aria-label')).toBe(
        'Actualizar el criterio 2 en la biblioteca',
      );
      buttons[1].click();
      expect(saved).toEqual([1]);
    });

    it('shows a bad library reference of a row under its name', () => {
      const fixture = render([row('a', 100)]);
      fixture.componentRef.setInput('errors', {
        'criterion.criteria[0].saved_criterion_ref': 'El criterio de la biblioteca no es válido',
      });
      fixture.detectChanges();

      expect(element(fixture).querySelector('.criterion-name')?.textContent).toContain(
        'El criterio de la biblioteca no es válido',
      );
    });
  });

  it('removes a row with a button named after it', () => {
    const fixture = render([row('a', 50), row('b', 50)]);

    element(fixture)
      .querySelector<HTMLButtonElement>('[aria-label="Quitar el criterio 2"]')
      ?.click();
    fixture.detectChanges();

    expect(fixture.componentInstance.criteria().map(each => each.key)).toEqual(['a']);
  });
});
