import { ComponentFixture, TestBed } from '@angular/core/testing';

import { beforeEach, describe, expect, it } from 'vitest';

import { provideSpanishI18n } from '../../../../../../core/i18n/i18n-testing';

import { GradingYamlPanelComponent } from './grading-yaml-panel.component';

describe('GradingYamlPanelComponent', () => {
  let fixture: ComponentFixture<GradingYamlPanelComponent>;

  const host = (): HTMLElement => fixture.nativeElement as HTMLElement;

  const text = (): string => host().textContent ?? '';

  const COMPILED = 'schemaVersion: 1\nprofile: java21-junit\nlimits:\n  timeoutSec: 20\n';

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [GradingYamlPanelComponent],
      providers: [provideSpanishI18n()],
    });
    fixture = TestBed.createComponent(GradingYamlPanelComponent);
  });

  /**
   * Renders the panel with the given configuration.
   */
  function render(config: {
    published: string | null;
    compiled?: string;
    cardsCount?: number;
    pointsTotal?: number;
    cardErrors?: { name: string; error: string }[];
    targetChange?: { from: string; to: string } | null;
    retiredIds?: string[];
  }): void {
    fixture.componentRef.setInput('compiledYaml', config.compiled ?? COMPILED);
    fixture.componentRef.setInput('publishedYaml', config.published);
    fixture.componentRef.setInput('cardsCount', config.cardsCount ?? 2);
    fixture.componentRef.setInput('pointsTotal', config.pointsTotal ?? 100);
    fixture.componentRef.setInput('cardErrors', config.cardErrors ?? []);
    fixture.componentRef.setInput(
      'targetChange',
      config.targetChange !== undefined ? config.targetChange : null,
    );
    fixture.componentRef.setInput('retiredIds', config.retiredIds ?? []);
    fixture.detectChanges();
  }

  it('shows the compiled YAML in a code block', () => {
    render({ published: null });

    const codeBlocks = host().querySelectorAll('generic-code-block');
    expect(codeBlocks.length).toBeGreaterThanOrEqual(1);
    expect(codeBlocks[0].textContent).toContain('profile: java21-junit');
  });

  it('explains that there is nothing to compare against when the branch has no grading file', () => {
    render({ published: null });

    expect(fixture.componentInstance.hasPublishedVersion()).toBe(false);
    expect(text()).toContain('Todavía no hay una versión guardada');
    expect(host().querySelector('app-monaco-diff-editor')).toBeNull();
  });

  it('offers the comparison once the branch has a committed grading file', () => {
    render({ published: 'schemaVersion: 1\nprofile: java21-junit\n' });

    expect(fixture.componentInstance.hasPublishedVersion()).toBe(true);
    expect(text()).not.toContain('Todavía no hay una versión guardada');
  });

  it('summarises the change with added and removed lines, without relying on colour', () => {
    render({
      published: COMPILED,
      compiled: `${COMPILED}  memoryMb: 512\n`,
    });

    expect(text()).toContain('1 líneas agregadas y 0 líneas eliminadas');
  });

  it('says there are no changes when the committed YAML matches the compiled one', () => {
    render({ published: COMPILED, compiled: COMPILED });

    expect(fixture.componentInstance.lineSummary()).toEqual({
      addedLines: 0,
      removedLines: 0,
      identical: true,
    });
    expect(text()).toContain('No hay cambios respecto de la versión guardada.');
  });

  it('counts a changed line as one addition and one removal', () => {
    render({
      published: 'schemaVersion: 1\nprofile: python3-pytest\n',
      compiled: 'schemaVersion: 1\nprofile: java21-junit\n',
    });

    expect(fixture.componentInstance.lineSummary()).toEqual({
      addedLines: 1,
      removedLines: 1,
      identical: false,
    });
  });

  it('gives each heading its own id so the sections are labelled uniquely', () => {
    render({ published: null });

    const headings = Array.from(host().querySelectorAll('[id]')).map(node => node.id);
    expect(new Set(headings).size).toBe(headings.length);
    expect(fixture.componentInstance.yamlTitleId).not.toBe(fixture.componentInstance.diffTitleId);
  });

  it('shows danger banner with errors list and emits review on button click', () => {
    let reviewEmitted = false;
    fixture.componentInstance.review.subscribe(() => {
      reviewEmitted = true;
    });

    render({
      published: COMPILED,
      cardErrors: [
        { name: 'Prueba 1', error: 'Falta nombre' },
        { name: 'Prueba 2', error: 'Puntaje inválido' },
      ],
    });

    expect(fixture.componentInstance.bannerState()).toBe('danger');
    expect(text()).toContain('Este YAML todavía no se puede guardar: 2 pruebas tienen errores.');
    expect(text()).toContain('Prueba 1: Falta nombre');
    expect(text()).toContain('Prueba 2: Puntaje inválido');

    const reviewButton = host().querySelector('generic-button[action]');
    expect(reviewButton).not.toBeNull();
    reviewButton?.dispatchEvent(new MouseEvent('click'));
    expect(reviewEmitted).toBe(true);
  });

  it('truncates error list to 5 items and shows moreErrors indicator when more than 5', () => {
    const errors = [
      { name: 'P1', error: 'E1' },
      { name: 'P2', error: 'E2' },
      { name: 'P3', error: 'E3' },
      { name: 'P4', error: 'E4' },
      { name: 'P5', error: 'E5' },
      { name: 'P6', error: 'E6' },
      { name: 'P7', error: 'E7' },
    ];
    render({ published: COMPILED, cardErrors: errors });

    expect(fixture.componentInstance.displayedErrors().length).toBe(5);
    expect(fixture.componentInstance.remainingErrorsCount()).toBe(2);
    expect(text()).toContain('…y 2 más');
  });

  it('shows warning banner when there are no test cards', () => {
    render({
      published: COMPILED,
      cardsCount: 0,
      pointsTotal: 0,
    });

    expect(fixture.componentInstance.bannerState()).toBe('warning-no-tests');
    expect(text()).toContain('No hay pruebas. El YAML no tiene suites todavía.');
  });

  it('shows warning banner when points sum is not 100', () => {
    render({
      published: COMPILED,
      cardsCount: 2,
      pointsTotal: 80,
    });

    expect(fixture.componentInstance.bannerState()).toBe('warning-points');
    expect(text()).toContain(
      'Los puntos suman 80: tienen que sumar exactamente 100 para poder guardar.',
    );
  });

  it('shows success banner when ready to save with changes', () => {
    render({
      published: COMPILED,
      compiled: `${COMPILED}  memoryMb: 512\n`,
      cardsCount: 2,
      pointsTotal: 100,
    });

    expect(fixture.componentInstance.bannerState()).toBe('success');
    expect(text()).toContain('Listo para guardar: 1 líneas agregadas y 0 quitadas en el YAML.');
  });

  it('shows target change notice in the changes section', () => {
    render({
      published: COMPILED,
      targetChange: { from: 'Jenkins', to: 'GitHub Actions' },
    });

    expect(text()).toContain(
      'Destino de ejecución: Jenkins → GitHub Actions (no va en el YAML: se asigna en el Sandbox al guardar).',
    );
  });

  it('renders retired tests section with JSON representation', () => {
    render({
      published: null,
      retiredIds: ['old-suite-1', 'old-suite-2'],
    });

    expect(text()).toContain('tests/grading.retired.json');
    expect(text()).toContain(
      'Pruebas eliminadas: su identificador queda reservado y no se vuelve a usar.',
    );
    expect(fixture.componentInstance.retiredJson()).toContain('old-suite-1');
  });
});
