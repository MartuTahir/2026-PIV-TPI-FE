import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';

import { CatalogCriterion } from '../../data-access/rubric-document.models';
import {
  CatalogChoice,
  CatalogChoiceCategory,
  GradingPlanAddDialogComponent,
  NewAiCriterion,
} from './grading-plan-add-dialog.component';

describe('GradingPlanAddDialogComponent', () => {
  let fixture: ComponentFixture<GradingPlanAddDialogComponent>;
  let dialog: GradingPlanAddDialogComponent;

  const label = (): string => dialog.aiLabel();
  const description = (): string => dialog.aiDescription();
  const write = (value: { label: string; description: string }): void => {
    dialog.aiLabel.set(value.label);
    dialog.aiDescription.set(value.description);
  };
  const setOpen = (open: boolean): void => {
    fixture.componentRef.setInput('open', open);
    fixture.detectChanges();
  };

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideSpanishI18n()] });
    fixture = TestBed.createComponent(GradingPlanAddDialogComponent);
    dialog = fixture.componentInstance;
    fixture.componentRef.setInput('dimensions', []);
    fixture.componentRef.setInput('mode', 'ai');
    setOpen(true);
  });

  it('keeps the AI criterion being written when the drawer closes without adding it', () => {
    write({ label: 'Nombres claros', description: 'Las variables dicen qué guardan.' });

    setOpen(false);
    setOpen(true);

    expect(label()).toBe('Nombres claros');
    expect(description()).toBe('Las variables dicen qué guardan.');
  });

  it('starts over once the AI criterion is added', () => {
    const added: NewAiCriterion[] = [];
    dialog.addAi.subscribe(criterion => added.push(criterion));
    write({ label: ' Nombres claros ', description: 'Las variables dicen qué guardan.' });

    dialog.submitAi();

    expect(added).toEqual([
      { label: 'Nombres claros', description: 'Las variables dicen qué guardan.' },
    ]);
    expect(label()).toBe('');
    expect(description()).toBe('');
  });

  it('fills the form with an idea the teacher can adapt', () => {
    dialog.useIdea('explains');

    expect(label()).toBe('Explica su solución');
    expect(description()).toContain('README');
  });

  describe('quality groups', () => {
    const criterion = (id: string, name: string): CatalogCriterion => ({
      id,
      name,
      description: `${name} description`,
      defaultImportance: 'HIGH',
      params: [],
    });
    const choice = (
      id: string,
      name: string,
      blocked: CatalogChoice['blocked'] = null,
    ): CatalogChoice => ({
      criterion: criterion(id, name),
      blocked,
      partial: false,
      reason: '',
    });
    const catalog = (blockedLone: CatalogChoice['blocked'] = null): CatalogChoiceCategory[] => [
      {
        id: 'functions',
        name: 'Funciones',
        criteria: [choice('fn', 'Largo de función', blockedLone)],
      },
      {
        id: 'sql',
        name: 'SQL',
        criteria: [choice('sql-1', 'Sin SELECT *'), choice('sql-2', 'Índices')],
      },
    ];
    const group = (name: string): HTMLElement | null =>
      [...document.body.querySelectorAll<HTMLElement>('generic-disclosure')].find(element =>
        element.textContent?.includes(name),
      ) ?? null;
    const headerAdd = (name: string): HTMLButtonElement | null =>
      group(name)?.querySelector<HTMLButtonElement>('generic-button.quick-add button') ?? null;
    const rowAdds = (name: string): HTMLButtonElement[] => [
      ...(group(name)?.querySelectorAll<HTMLButtonElement>('li.choice button') ?? []),
    ];
    const showSystem = (choices: CatalogChoiceCategory[]): void => {
      fixture.componentRef.setInput('mode', 'system');
      fixture.componentRef.setInput('catalog', choices);
      fixture.detectChanges();
    };

    it('adds the lone rubric of a group from its header, without opening the group', () => {
      const added: CatalogCriterion[] = [];
      dialog.addCriterion.subscribe(value => added.push(value));
      showSystem(catalog());

      const button = headerAdd('Funciones');
      expect(button).not.toBeNull();
      expect(button?.closest('button') === button).toBe(true);
      expect(button?.parentElement?.closest('button')).toBeNull();
      expect(button?.getAttribute('aria-label')).toBe('Agregar Funciones');
      button?.click();

      expect(added.map(value => value.id)).toEqual(['fn']);
      const toggle = group('Funciones')?.querySelector('button[aria-expanded]');
      expect(toggle?.getAttribute('aria-expanded')).toBe('false');
    });

    it('offers no header button for a group with several rubrics, but one on each row', () => {
      const added: CatalogCriterion[] = [];
      dialog.addCriterion.subscribe(value => added.push(value));
      showSystem(catalog());

      expect(headerAdd('SQL')).toBeNull();
      const rows = rowAdds('SQL');
      expect(rows.length).toBe(2);
      expect(rows.map(button => button.getAttribute('aria-label'))).toEqual([
        'Agregar Sin SELECT *',
        'Agregar Índices',
      ]);
      rows[1].click();
      expect(added.map(value => value.id)).toEqual(['sql-2']);
    });

    it('shows the tag instead of the header button when the lone rubric is in the plan', () => {
      showSystem(catalog('added'));

      expect(headerAdd('Funciones')).toBeNull();
      const header = group('Funciones')?.querySelector('.head .slot-actions');
      expect(header?.textContent).toContain('Ya está en el plan');
    });

    // The kit renders the header (`.head`, with the `.slot-actions` slot) and the collapsible
    // `.body` as siblings: a control is visible while the group is closed only if it is in the
    // header. jsdom does not hide a closed body, so the test checks where the nodes land.
    describe('projection into the header slot', () => {
      const header = (name: string): HTMLElement | null =>
        group(name)?.querySelector<HTMLElement>('.head .slot-actions') ?? null;
      const inBody = (name: string, element: Element | null): boolean =>
        !!element && !!group(name)?.querySelector('.body')?.contains(element);
      const isClosed = (name: string): boolean =>
        group(name)?.querySelector('button[aria-expanded]')?.getAttribute('aria-expanded') ===
        'false';

      it('puts the tag and Quitar of a lone rubric in the plan in the header of the closed group', () => {
        showSystem(catalog('added'));

        const slot = header('Funciones');
        const tag = slot?.querySelector('generic-badge') ?? null;
        const remove =
          slot?.querySelector<HTMLButtonElement>('[data-focus="h:fn:remove"] button') ?? null;
        expect(isClosed('Funciones')).toBe(true);
        expect(tag?.textContent).toContain('Ya está en el plan');
        expect(remove?.textContent).toContain('Quitar');
        expect(inBody('Funciones', tag)).toBe(false);
        expect(inBody('Funciones', remove)).toBe(false);
      });

      it('keeps the inline confirmation in the header too', () => {
        showSystem(catalog('added'));
        header('Funciones')?.querySelector<HTMLButtonElement>('button')?.click();
        fixture.detectChanges();

        const slot = header('Funciones');
        expect(slot?.querySelector('[role="group"]')).not.toBeNull();
        expect(slot?.querySelector('[data-focus="h:fn:yes"] button')).not.toBeNull();
        expect(inBody('Funciones', slot?.querySelector('[role="group"]') ?? null)).toBe(false);
      });

      it('puts the quick Agregar of a lone rubric in the header of the closed group', () => {
        showSystem(catalog());

        const add = header('Funciones')?.querySelector('generic-button.quick-add') ?? null;
        expect(isClosed('Funciones')).toBe(true);
        expect(add).not.toBeNull();
        expect(inBody('Funciones', add)).toBe(false);
      });

      it('leaves the header of a group with several rubrics empty', () => {
        showSystem(catalog('added'));

        expect(header('SQL')?.children.length ?? 0).toBe(0);
      });
    });
  });

  describe('taking an item out of the plan', () => {
    const criterion = (id: string, name: string): CatalogCriterion => ({
      id,
      name,
      description: `${name} description`,
      defaultImportance: 'HIGH',
      params: [],
    });
    const choice = (
      id: string,
      name: string,
      blocked: CatalogChoice['blocked'],
    ): CatalogChoice => ({
      criterion: criterion(id, name),
      blocked,
      partial: false,
      reason: '',
    });
    const show = (): void => {
      fixture.componentRef.setInput('mode', 'system');
      fixture.componentRef.setInput('dimensions', [
        { value: 'CORRECTNESS', blocked: 'added' },
        { value: 'COMPLEXITY', blocked: null },
        { value: 'STYLE', blocked: 'notApplicable' },
      ]);
      fixture.componentRef.setInput('catalog', [
        { id: 'functions', name: 'Funciones', criteria: [choice('fn', 'Largo', 'added')] },
        {
          id: 'sql',
          name: 'SQL',
          criteria: [choice('sql-1', 'Sin SELECT *', 'added'), choice('sql-2', 'Índices', null)],
        },
      ] satisfies CatalogChoiceCategory[]);
      fixture.detectChanges();
    };
    const control = (name: string): HTMLButtonElement | null =>
      document.body.querySelector<HTMLButtonElement>(`[data-focus="${name}"] button`);
    const click = (name: string): void => {
      control(name)?.click();
      fixture.detectChanges();
    };

    it('offers Quitar next to the tag in the result row, the lone group header and the sub-rubric row', () => {
      show();

      for (const key of ['d:CORRECTNESS', 'h:fn', 'r:sql-1']) {
        const remove = control(`${key}:remove`);
        expect(remove).not.toBeNull();
        expect(remove?.textContent).toContain('Quitar');
      }
      const header = document.body.querySelector('generic-disclosure [disclosureActions]');
      expect(header).not.toBeNull();
      expect(control('h:fn:remove')?.parentElement?.closest('button')).toBeNull();
      const toggle = [...document.body.querySelectorAll('generic-disclosure')]
        .find(element => element.textContent?.includes('Funciones'))
        ?.querySelector('button[aria-expanded]');
      expect(toggle?.contains(control('h:fn:remove') as Node)).toBe(false);
    });

    it('names the rubric in the accessible name and offers nothing for what is not in the plan', () => {
      show();

      expect(control('h:fn:remove')?.getAttribute('aria-label')).toBe('Quitar Funciones del plan');
      expect(control('r:sql-1:remove')?.getAttribute('aria-label')).toBe(
        'Quitar Sin SELECT * del plan',
      );
      expect(control('d:COMPLEXITY:remove')).toBeNull();
      expect(control('d:STYLE:remove')).toBeNull();
      expect(control('r:sql-2:remove')).toBeNull();
    });

    it('asks inline first, with the focus on the safe answer, and emits nothing until confirmed', async () => {
      const removed: string[] = [];
      dialog.removeDimension.subscribe(value => removed.push(value));
      show();

      click('d:CORRECTNESS:remove');
      await fixture.whenStable();

      expect(removed).toEqual([]);
      expect(control('d:CORRECTNESS:yes')).not.toBeNull();
      expect(document.body.querySelector('[role="group"]')).not.toBeNull();
      expect(document.activeElement).toBe(control('d:CORRECTNESS:no'));
      expect(document.body.querySelector('.confirm-strip')?.textContent).toContain('peso');
    });

    it('emits the dimension and the criterion only after "Sí"', () => {
      const dimensions: string[] = [];
      const criteria: string[] = [];
      dialog.removeDimension.subscribe(value => dimensions.push(value));
      dialog.removeCriterion.subscribe(value => criteria.push(value.id));
      show();

      click('d:CORRECTNESS:remove');
      click('d:CORRECTNESS:yes');
      click('h:fn:remove');
      click('h:fn:yes');
      click('r:sql-1:remove');
      click('r:sql-1:yes');

      expect(dimensions).toEqual(['CORRECTNESS']);
      expect(criteria).toEqual(['fn', 'sql-1']);
    });

    it('goes back to Quitar when the answer is "No"', () => {
      const removed: string[] = [];
      dialog.removeCriterion.subscribe(value => removed.push(value.id));
      show();

      click('r:sql-1:remove');
      click('r:sql-1:no');

      expect(removed).toEqual([]);
      expect(control('r:sql-1:yes')).toBeNull();
      expect(control('r:sql-1:remove')).not.toBeNull();
    });

    it('flips the entry back to Agregar once the plan no longer holds it', () => {
      show();
      fixture.componentRef.setInput('dimensions', [
        { value: 'CORRECTNESS', blocked: null },
        { value: 'COMPLEXITY', blocked: null },
        { value: 'STYLE', blocked: 'notApplicable' },
      ]);
      fixture.detectChanges();

      expect(control('d:CORRECTNESS:remove')).toBeNull();
      expect(control('d:CORRECTNESS:add')).not.toBeNull();
    });

    it('does not offer to remove while the plan is locked', () => {
      show();
      fixture.componentRef.setInput('locked', true);
      fixture.detectChanges();

      expect(control('d:CORRECTNESS:remove')?.disabled).toBe(true);
    });

    it('drops a half-made confirmation when the drawer closes', () => {
      show();
      click('d:CORRECTNESS:remove');
      expect(control('d:CORRECTNESS:yes')).not.toBeNull();

      setOpen(false);
      setOpen(true);

      expect(control('d:CORRECTNESS:yes')).toBeNull();
    });
  });

  describe('independent evaluations and the composite one', () => {
    const criterion = (id: string, name: string): CatalogCriterion => ({
      id,
      name,
      description: `${name} description`,
      defaultImportance: 'HIGH',
      params: [],
    });
    const choice = (id: string, name: string): CatalogChoice => ({
      criterion: criterion(id, name),
      blocked: null,
      partial: false,
      reason: '',
    });
    const dimensions = [
      { value: 'CORRECTNESS', blocked: null },
      { value: 'COMPLEXITY', blocked: null },
      { value: 'STYLE', blocked: null },
    ];
    const show = (categories: CatalogChoiceCategory[]): void => {
      fixture.componentRef.setInput('mode', 'system');
      fixture.componentRef.setInput('dimensions', dimensions);
      fixture.componentRef.setInput('catalog', categories);
      fixture.detectChanges();
    };
    const categories = (): CatalogChoiceCategory[] => [
      { id: 'functions', name: 'Funciones', criteria: [choice('fn', 'Largo')] },
      {
        id: 'sql',
        name: 'SQL',
        criteria: [choice('sql-1', 'Sin SELECT *'), choice('sql-2', 'Índices')],
      },
    ];
    const heads = (): string[] =>
      [...document.body.querySelectorAll('.section-head')].map(head =>
        (head.textContent ?? '').replace(/\s+/g, ' ').trim(),
      );

    it('titles the two zones and counts what each holds', () => {
      show(categories());

      expect(heads()).toEqual([
        'Evaluaciones independientes 3 evaluaciones',
        'Evaluación compuesta 1 evaluación · 3 revisiones',
      ]);
      expect(document.body.textContent).toContain(
        'Cada una vale por sí misma y tiene su propio peso',
      );
      expect(document.body.textContent).not.toContain('Sobre el resultado');
      expect(document.body.textContent).not.toContain('Sobre la calidad del código');
    });

    it('uses the singular for a single review', () => {
      show([{ id: 'functions', name: 'Funciones', criteria: [choice('fn', 'Largo')] }]);

      expect(heads()[1]).toBe('Evaluación compuesta 1 evaluación · 1 revisión');
    });

    it('holds the categories inside one container titled Calidad del código', () => {
      show(categories());

      const composite = document.body.querySelectorAll('.composite');
      expect(composite.length).toBe(1);
      expect(composite[0].querySelector('.composite-title')?.textContent).toContain(
        'Calidad del código',
      );
      expect(composite[0].textContent).toContain(
        'Una sola evaluación formada por varias revisiones. Elegís cuáles la componen y su peso es uno solo',
      );
      const members = composite[0].querySelector('.members');
      expect(members?.querySelectorAll('generic-disclosure').length).toBe(2);
      expect(document.body.querySelectorAll('generic-disclosure').length).toBe(2);
    });

    it('draws each independent evaluation as its own card outside the composite one', () => {
      show(categories());

      const cards = [...document.body.querySelectorAll('.choice-card')];
      expect(cards.length).toBe(3);
      for (const card of cards) expect(card.closest('.composite')).toBeNull();
      expect(document.body.querySelector('.composite .choice-card')).toBeNull();
    });
  });

  it('marks the result and the quality sections as two different zones', () => {
    fixture.componentRef.setInput('mode', 'system');
    fixture.detectChanges();

    expect(document.body.querySelector('section.group-result')).not.toBeNull();
    expect(document.body.querySelector('section.group-quality')).not.toBeNull();
  });

  it('lists the dimensions with the ones already in the plan marked and not offered', () => {
    fixture.componentRef.setInput('mode', 'system');
    fixture.componentRef.setInput('dimensions', [
      { value: 'CORRECTNESS', blocked: 'added' },
      { value: 'STYLE', blocked: null },
    ]);
    fixture.detectChanges();
    const drawer = document.body;

    expect(drawer.textContent).toContain('Ya está en el plan');
    expect(drawer.textContent).toContain('Evaluaciones independientes');
  });
});
