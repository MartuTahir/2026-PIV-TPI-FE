import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideSpanishI18n, spanishI18n } from '../../../../../core/i18n/i18n-testing';
import { RUBRIC_STYLE_CHECKS, RubricStyleCheck } from '../../data-access/rubric-authoring.models';
import { RubricStyleDialogComponent } from './rubric-style-dialog.component';

describe('RubricStyleDialogComponent', () => {
  const COMMON: RubricStyleCheck[] = ['NAMING', 'LONG_METHOD', 'DUPLICATE_LITERAL'];

  let fixture: ComponentFixture<RubricStyleDialogComponent>;
  let applied: (readonly RubricStyleCheck[])[];
  let closed: number;

  const dialog = (): RubricStyleDialogComponent => fixture.componentInstance;
  const host = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const boxes = (): HTMLInputElement[] => [
    ...host().querySelectorAll<HTMLInputElement>('input[type="checkbox"]'),
  ];
  const set = (name: string, value: unknown): void => {
    fixture.componentRef.setInput(name, value);
    fixture.detectChanges();
  };
  const button = (label: RegExp): HTMLButtonElement | undefined =>
    [...host().querySelectorAll<HTMLButtonElement>('.actions button')].find(item =>
      label.test(item.textContent ?? ''),
    );
  const render = (selected: readonly RubricStyleCheck[] = COMMON, inputs = {}): void => {
    fixture = TestBed.createComponent(RubricStyleDialogComponent);
    applied = [];
    closed = 0;
    dialog().applied.subscribe(checks => applied.push(checks));
    dialog().closed.subscribe(() => closed++);
    fixture.componentRef.setInput('selected', selected);
    fixture.componentRef.setInput('open', true);
    for (const [name, value] of Object.entries(inputs)) fixture.componentRef.setInput(name, value);
    fixture.detectChanges();
  };

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideSpanishI18n()] });
  });

  describe('content', () => {
    beforeEach(() => render());

    it('opens as a right drawer, not a modal, because it is a configuration form', () => {
      expect(host().querySelector('generic-drawer')).not.toBeNull();
      expect(host().querySelector('generic-modal')).toBeNull();
    });

    it('splits the criteria in the usual ones and the optional ones', () => {
      const groups = [...host().querySelectorAll('.group')];

      expect(groups.map(group => group.querySelector('.group-title')?.textContent?.trim())).toEqual(
        ['Habituales', 'Opcionales'],
      );
      expect(groups[0].querySelectorAll('input[type="checkbox"]').length).toBe(3);
      expect(groups[1].querySelectorAll('input[type="checkbox"]').length).toBe(4);
    });

    it('names every group with its heading, for screen readers', () => {
      const group = host().querySelector('.group')!;

      expect(group.getAttribute('aria-labelledby')).toBe('style-group-common');
      expect(host().querySelector('#style-group-common')).not.toBeNull();
    });

    it('explains every criterion with a title, a description, its points and an example pair', () => {
      const items = [...host().querySelectorAll('.criterion')];

      expect(items.length).toBe(RUBRIC_STYLE_CHECKS.length);
      items.forEach((item, index) => {
        const id = RUBRIC_STYLE_CHECKS[index];
        expect(item.textContent).toContain(
          spanishI18n().t(`rubricAuthoring.style.criteria.${id}.title`),
        );
        expect(item.querySelector('.penalty')?.textContent).toContain('puntos por hallazgo');
        expect(item.querySelectorAll('generic-code-block').length).toBe(2);
        expect(item.querySelector('.example-caption')?.textContent).toContain('Evitar');
      });
    });

    it('shows the example code from the dictionary, by the id of the criterion', () => {
      const first = host().querySelector('.criterion')!;

      expect(first.textContent).toContain('class order_service');
      expect(first.textContent).toContain('class OrderService');
    });

    it('explains that vague names are only suggested, apart from the checkboxes', () => {
      const note = host().querySelector('.note');

      expect(note?.textContent).toContain('no restan puntos');
      expect(note?.querySelector('input')).toBeNull();
    });

    it('is a labelled modal with an explanation of what Style measures', () => {
      expect(host().textContent).toContain('Criterios de estilo');
      expect(host().textContent).toContain('Estilo mide la legibilidad');
    });
  });

  describe('selection', () => {
    it('shows the criteria that are active', () => {
      render(['NAMING', 'UNUSED_CODE', 'LARGE_CLASS']);

      expect(boxes().map(box => box.checked)).toEqual([
        true,
        false,
        false,
        true,
        false,
        false,
        true,
      ]);
    });

    it('turns a criterion on or off in the draft, keeping the catalog order', () => {
      render(['LARGE_CLASS', 'NAMING']);

      dialog().toggle('UNUSED_CODE', true);
      dialog().toggle('NAMING', false);

      expect(dialog().draft()).toEqual(['UNUSED_CODE', 'LARGE_CLASS']);
    });

    it('applies the draft and closes', () => {
      render(COMMON);
      dialog().toggle('LONG_METHOD', false);
      dialog().toggle('LARGE_CLASS', true);

      dialog().apply();

      expect(applied).toEqual([['NAMING', 'DUPLICATE_LITERAL', 'LARGE_CLASS']]);
      expect(closed).toBe(1);
    });

    it('only closes when nothing changed', () => {
      render(COMMON);

      dialog().apply();

      expect(applied).toEqual([]);
      expect(closed).toBe(1);
    });

    it('discards the changes when it is cancelled and starts over when it opens again', () => {
      render(COMMON);
      dialog().toggle('NAMING', false);

      button(/Cancelar/)?.click();
      set('open', false);
      set('open', true);

      expect(applied).toEqual([]);
      expect(closed).toBe(1);
      expect(dialog().draft()).toEqual(COMMON);
    });

    it('keeps the boxes not applied yet when the page hands a new array while it is open', () => {
      render(COMMON);
      dialog().toggle('NAMING', false);

      set('selected', [...COMMON]);

      expect(dialog().draft()).toEqual(['LONG_METHOD', 'DUPLICATE_LITERAL']);
    });

    it('starts over from what the page says the next time it opens', () => {
      render(COMMON);
      set('open', false);

      set('selected', ['LARGE_CLASS']);
      set('open', true);

      expect(dialog().draft()).toEqual(['LARGE_CLASS']);
    });

    it('closes when the modal asks to close, and ignores being told it opened', () => {
      render();

      dialog().onOpenChange(true);
      expect(closed).toBe(0);

      dialog().onOpenChange(false);
      expect(closed).toBe(1);
    });
  });

  describe('read only', () => {
    beforeEach(() => render(COMMON, { readOnly: true }));

    it('shows the criteria but does not let them change', () => {
      expect(boxes().every(box => box.disabled)).toBe(true);

      dialog().toggle('UNUSED_CODE', true);

      expect(dialog().draft()).toEqual(COMMON);
    });

    it('tells how to choose them: switch to the custom scheme', () => {
      expect(host().textContent).toContain('Personalizada');
    });

    it('only offers to close, and applying does nothing', () => {
      expect(button(/Aplicar/)).toBeUndefined();
      expect(button(/Cancelar/)).toBeUndefined();

      dialog().apply();

      expect(applied).toEqual([]);
      button(/Cerrar/)?.click();
      expect(closed).toBe(1);
    });
  });

  describe('validation with weight on Style', () => {
    beforeEach(() => render(COMMON, { styleWeight: 25 }));

    it('requires at least one criterion: it warns and blocks applying', () => {
      dialog().toggle('NAMING', false);
      dialog().toggle('LONG_METHOD', false);
      dialog().toggle('DUPLICATE_LITERAL', false);
      fixture.detectChanges();

      expect(dialog().blocked()).toBe(true);
      expect(host().textContent).toContain('Estilo pesa 25% de la nota');
      expect(button(/Aplicar/)?.disabled).toBe(true);

      dialog().apply();
      expect(applied).toEqual([]);
      expect(closed).toBe(0);
    });

    it('allows applying again as soon as one criterion is back', () => {
      RUBRIC_STYLE_CHECKS.forEach(check => dialog().toggle(check, false));
      dialog().toggle('UNUSED_CODE', true);
      fixture.detectChanges();

      expect(dialog().blocked()).toBe(false);
      expect(button(/Aplicar/)?.disabled).toBe(false);
    });
  });

  it('does not require a criterion when Style weighs nothing', () => {
    render(COMMON, { styleWeight: 0 });
    RUBRIC_STYLE_CHECKS.forEach(check => dialog().toggle(check, false));

    expect(dialog().blocked()).toBe(false);
  });

  it('does not warn about an empty list in read-only mode', () => {
    render([], { readOnly: true, styleWeight: 25 });

    expect(dialog().blocked()).toBe(false);
  });
});
