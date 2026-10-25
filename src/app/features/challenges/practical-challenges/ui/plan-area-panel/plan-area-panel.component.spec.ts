import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';

import {
  TEST_CATALOG,
  TEST_DOCUMENT_WITH_CRITERIA,
} from '../../data-access/rubric-document-testing';
import { RubricArea } from '../../data-access/rubric-document.models';
import { draftFromDocument } from '../../data-access/rubric-draft';
import { PlanAreaPanelComponent } from './plan-area-panel.component';

describe('PlanAreaPanelComponent', () => {
  const draft = draftFromDocument(TEST_DOCUMENT_WITH_CRITERIA, TEST_CATALOG);

  const render = (
    area: RubricArea,
    inputs: Record<string, unknown> = {},
  ): ComponentFixture<PlanAreaPanelComponent> => {
    TestBed.configureTestingModule({ providers: [provideSpanishI18n()] });
    const fixture = TestBed.createComponent(PlanAreaPanelComponent);
    const base: Record<string, unknown> = {
      area,
      applicable: true,
      position: 60,
      share: 60,
      threshold: 50,
      activeStyleCount: 2,
      totalStyleCount: 3,
      activeCriteriaCount: 1,
      applicableCriteriaCount: 2,
      showCriteria: true,
      catalog: TEST_CATALOG,
      language: 'JAVA',
      criteria: draft.criteria,
      pendingPolicy: 'HOLD',
    };
    for (const [name, value] of Object.entries({ ...base, ...inputs })) {
      fixture.componentRef.setInput(name, value);
    }
    fixture.detectChanges();
    return fixture;
  };
  const root = (fixture: ComponentFixture<PlanAreaPanelComponent>): HTMLElement =>
    fixture.nativeElement as HTMLElement;

  it('correctness shows the read-only threshold', () => {
    const view = root(render('correctness'));

    expect(view.textContent).toContain('Umbral de corrección');
    expect(view.textContent).toContain('50');
    expect(view.querySelector('[role="slider"]')?.getAttribute('aria-valuenow')).toBe('60');
  });

  it('style summarizes its criteria and asks the host to open the existing drawer', () => {
    const fixture = render('style');
    let opened = 0;
    fixture.componentInstance.styleOpen.subscribe(() => opened++);

    expect(root(fixture).textContent).toContain('2 de 3 criterios activos');
    root(fixture).querySelector<HTMLButtonElement>('generic-button button')?.click();

    expect(opened).toBe(1);
  });

  it('style with no weight reads as switched off and cannot open the drawer', () => {
    const view = root(render('style', { styleWeightless: true }));

    expect(view.textContent).toContain('Estilo no pesa en la nota');
    expect(view.querySelector<HTMLButtonElement>('generic-button button')?.disabled).toBe(true);
  });

  it('customCriteria renders the criteria panel and the pending policy', () => {
    const view = root(render('customCriteria'));

    expect(view.querySelector('app-rubric-criteria-panel')).not.toBeNull();
    expect(view.textContent).toContain('1 de 2 criterios activos');
    expect(view.querySelector('.criteria-policy')).not.toBeNull();
  });

  it('a criterion param issue opens the criteria panel with that row expanded', () => {
    const view = root(
      render('customCriteria', {
        issuesByCriterion: new Map([
          ['short_functions', [{ text: 'fuera de los límites', paramId: 'max_statements' }]],
        ]),
      }),
    );

    expect(view.textContent).toContain('fuera de los límites');
    expect(view.querySelector('app-rubric-param-field')).not.toBeNull();
  });

  it('a non-applicable area shows the reason and keeps the slider disabled', () => {
    const view = root(render('performance', { applicable: false, position: 0, share: 0 }));

    expect(view.textContent).toContain('Este lenguaje no evalúa esta dimensión');
    expect(view.querySelector('[role="slider"]')?.getAttribute('aria-disabled')).toBe('true');
  });

  it('re-emits a weight change of the slider', () => {
    const fixture = render('correctness');
    const emitted: number[] = [];
    fixture.componentInstance.weightChange.subscribe(value => emitted.push(value));

    root(fixture)
      .querySelector('[role="slider"]')
      ?.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', cancelable: true }));

    expect(emitted).toEqual([100]);
  });

  it('lays out the name and the weight in a header and the rest in numbered sections', () => {
    const view = root(render('correctness'));

    expect(view.querySelector('.head h2')?.textContent).toContain('Corrección');
    expect(view.querySelector('.head app-rubric-weight-slider')).not.toBeNull();
    expect(view.querySelectorAll('generic-disclosure').length).toBe(3);
    expect(view.textContent).toContain('Cuándo suma');
    expect(view.textContent).toContain('Mínimo para aprobar');
  });

  it('only correctness has a minimum to pass', () => {
    const view = root(render('style'));

    expect(view.querySelectorAll('generic-disclosure').length).toBe(2);
    expect(view.textContent).not.toContain('Mínimo para aprobar');
  });
});
