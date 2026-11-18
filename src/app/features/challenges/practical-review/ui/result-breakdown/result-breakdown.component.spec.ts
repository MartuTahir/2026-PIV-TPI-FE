import { provideSystemSettingsTesting } from '../../../../../core/config/system-settings/system-settings.testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { RubricWeightSliderComponent } from '../../../practical-challenges/ui/rubric-weight-slider/rubric-weight-slider.component';
import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';
import {
  BreakdownComponent,
  BreakdownRow,
  ResultBreakdown,
} from '../../data-access/attempt-feedback.rules';
import { ResultBreakdownComponent } from './result-breakdown.component';

const row = (patch: Partial<BreakdownRow>): BreakdownRow => ({
  id: 'CORRECTNESS',
  dimension: 'CORRECTNESS',
  label: null,
  description: null,
  grader: 'automatic',
  measuredBy: 'SANDBOX',
  state: 'graded',
  weight: 50,
  configuredWeight: null,
  score: 50,
  contribution: 25,
  minimum: 60,
  belowMinimum: true,
  cappedByCorrectness: false,
  testsPassed: 7,
  testsTotal: 14,
  failedCases: ['overweight', 'negative weight'],
  suites: [],
  components: [],
  avgExecutionTimeMs: null,
  avgRamKb: null,
  timedOutCount: null,
  summaries: [],
  feedback: null,
  scoringGuidance: null,
  feedbackLanguage: null,
  findings: [],
  styleChecks: null,
  ...patch,
});

const breakdown: ResultBreakdown = {
  kind: 'dimensions',
  total: 41.5,
  passingThreshold: null,
  thresholdInclusive: false,
  minimumsMet: false,
  rows: [
    row({}),
    row({
      id: 'STYLE',
      dimension: 'STYLE',
      measuredBy: 'STATIC',
      weight: 20,
      score: 70,
      contribution: 0,
      minimum: null,
      belowMinimum: false,
      cappedByCorrectness: true,
      testsPassed: null,
      testsTotal: null,
      failedCases: [],
      findings: [
        { severity: 'WARNING', message: 'Long method', file: 'Calc.java', line: 18 },
        { severity: 'INFO', message: 'One' },
        { severity: 'INFO', message: 'Two' },
        { severity: 'INFO', message: 'Three' },
        { severity: 'INFO', message: 'Four' },
      ],
      styleChecks: [],
    }),
    row({
      id: 'PERFORMANCE',
      dimension: 'PERFORMANCE',
      state: 'pending',
      weight: 30,
      score: null,
      contribution: null,
      minimum: null,
      belowMinimum: false,
      testsPassed: null,
      testsTotal: null,
      failedCases: [],
    }),
  ],
};

describe('ResultBreakdownComponent', () => {
  let fixture: ComponentFixture<ResultBreakdownComponent>;
  let component: ResultBreakdownComponent;
  let host: HTMLElement;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ResultBreakdownComponent],
      providers: [provideSystemSettingsTesting(), provideSpanishI18n()],
    }).compileComponents();
    fixture = TestBed.createComponent(ResultBreakdownComponent);
    component = fixture.componentInstance;
    host = fixture.nativeElement as HTMLElement;
    fixture.componentRef.setInput('breakdown', breakdown);
    fixture.detectChanges();
    await fixture.whenStable();
  });

  it('renders one row per evaluation with its weight, score and contribution', () => {
    const [correctness, style, performance] = component.views();
    expect(correctness.name).toBe('Correctitud');
    expect(correctness.weightText).toBe('50 %');
    expect(correctness.scoreText).toBe('50 / 100');
    expect(correctness.contributionText).toBe('25');
    expect(style.contributionText).toBe('0');
    expect(performance.stateText).toBe('Pendiente');
    expect(host.textContent).toContain('Bajo el mínimo');
  });

  it('previews a criterion score and estimated XP without changing the source', () => {
    fixture.componentRef.setInput('breakdown', { ...breakdown, kind: 'criteria' });
    fixture.componentRef.setInput('teacherPreview', true);
    fixture.componentRef.setInput('experienceRows', [
      { rowId: 'dimension-CORRECTNESS', xpAwarded: 40 },
    ]);
    fixture.detectChanges();
    const view = component.views()[0];
    component.editCriterion(view);
    component.changePreview({ contribution: '10', feedback: 'Preview only' });
    expect(component.previewNumbers(view)).toEqual({ score: '20', xp: '16' });
    expect(component.breakdown().rows[0].contribution).toBe(25);
    component.savePreview(view);
    expect(component.editing()).toBeNull();

    // The saved row shows its edited figures, flagged as not published; the source stays as it was.
    const saved = component.views()[0];
    expect(saved.unpublished).toBe(true);
    expect(saved.row.contribution).toBe(10);
    expect(saved.row.score).toBe(20);
    expect(saved.experienceText).toBe('16');
    expect(component.breakdown().rows[0].contribution).toBe(25);
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Sin publicar');

    // Editing it again starts from the saved values and still estimates XP from the original row.
    component.editCriterion(saved);
    expect(component.editing()?.feedback).toBe('Preview only');
    expect(component.previewNumbers(saved)).toEqual({ score: '20', xp: '16' });
    component.changePreview({ contribution: '51' });
    expect(component.previewNumbers(view)).toBeNull();
  });

  it('shows the edited row below as the student will read it, updated on every change', () => {
    fixture.componentRef.setInput('breakdown', { ...breakdown, kind: 'criteria' });
    fixture.componentRef.setInput('teacherPreview', true);
    fixture.detectChanges();
    const view = component.views()[0];
    component.toggle(view.id);
    component.editCriterion(view);
    component.changePreview({ feedback: 'Explicación nueva para el alumno', contribution: '40' });
    fixture.detectChanges();

    const preview = component.studentPreview();
    expect(preview?.row.score).toBe(80);
    expect(preview?.row.belowMinimum).toBe(false);
    expect(preview?.contributionText).toBe('40');
    expect(preview?.lines.some(line => line.text === 'Explicación nueva para el alumno')).toBe(
      true,
    );
    // The source row is never changed by the preview.
    expect(component.breakdown().rows[0].contribution).toBe(25);

    const host = fixture.nativeElement as HTMLElement;
    const shown = host.querySelector('.student-view.is-preview');
    expect(shown?.textContent).toContain('Explicación nueva para el alumno');
    expect(shown?.textContent).toContain('80');

    // An invalid contribution keeps the current figures and still shows the edited text.
    component.changePreview({ contribution: '999' });
    expect(component.studentPreview()?.row.contribution).toBe(25);
    component.editing.set(null);
    expect(component.studentPreview()).toBeNull();
  });

  it('marks the achievement a criterion without its own minimum needs for the attempt to pass', () => {
    // Total 41.5, of which this row adds 25: the others add 16.5. Passing at 60 needs 43.5 more,
    // that is 87 of this criterion's 50 points of weight.
    fixture.componentRef.setInput('breakdown', {
      ...breakdown,
      kind: 'criteria',
      passingThreshold: 60,
      thresholdInclusive: true,
      rows: [row({ minimum: null, belowMinimum: false }), ...breakdown.rows.slice(1)],
    });
    fixture.componentRef.setInput('teacherPreview', true);
    fixture.detectChanges();
    const view = component.views()[0];
    component.toggle(view.id);
    component.editCriterion(view);
    fixture.detectChanges();

    expect(component.passingMark(view)?.value).toBe(87);
    const bar = fixture.debugElement.query(By.directive(RubricWeightSliderComponent))
      .componentInstance as RubricWeightSliderComponent;
    expect(bar.marker()).toBe(87);
    expect(bar.markerLabel()).toContain('87');
    expect(component.previewBelowMinimum(view)).toBe(true);
    component.changeScore(view, 90);
    expect(component.previewBelowMinimum(view)).toBe(false);

    // A threshold the others already reach marks nothing.
    fixture.componentRef.setInput('breakdown', {
      ...breakdown,
      kind: 'criteria',
      passingThreshold: 10,
      rows: [row({ minimum: null, belowMinimum: false }), ...breakdown.rows.slice(1)],
    });
    expect(component.passingMark(component.views()[0])).toBeNull();
  });

  it('cancels right away without changes and asks before losing them', () => {
    fixture.componentRef.setInput('breakdown', { ...breakdown, kind: 'criteria' });
    fixture.componentRef.setInput('teacherPreview', true);
    fixture.detectChanges();
    const view = component.views()[0];

    component.editCriterion(view);
    component.cancelEditing();
    expect(component.cancelOpen()).toBe(false);
    expect(component.editing()).toBeNull();

    component.editCriterion(view);
    component.changePreview({ feedback: 'Cambio sin guardar' });
    component.cancelEditing();
    expect(component.cancelOpen()).toBe(true);
    expect(component.editing()).not.toBeNull();

    component.confirmCancel();
    expect(component.cancelOpen()).toBe(false);
    expect(component.editing()).toBeNull();
    expect(component.savedPreviews().has(view.id)).toBe(false);
  });

  it('moves the achievement with the rubric bar and recalculates the contribution', () => {
    fixture.componentRef.setInput('breakdown', { ...breakdown, kind: 'criteria' });
    fixture.componentRef.setInput('teacherPreview', true);
    fixture.detectChanges();
    const view = component.views()[0];
    // The editor lives in the open row.
    component.toggle(view.id);
    component.editCriterion(view);
    fixture.detectChanges();

    const slider = fixture.debugElement.query(By.directive(RubricWeightSliderComponent));
    expect(slider).not.toBeNull();
    const bar = slider.componentInstance as RubricWeightSliderComponent;
    // Contribution 25 of a weight of 50 is an achievement of 50, under the minimum of 60 marked on the bar.
    expect(bar.value()).toBe(50);
    expect(bar.marker()).toBe(60);
    expect(component.previewBelowMinimum(view)).toBe(true);
    expect(component.scoreDescription(view)).toContain('60');

    bar.valueChange.emit(83);
    expect(component.editing()?.contribution).toBe('41.5');
    expect(component.previewScore(view)).toBe(83);
    expect(component.previewNumbers(view)?.score).toBe('83');
    expect(component.previewBelowMinimum(view)).toBe(false);

    // The exact box takes a typed value, with a comma as decimal separator too.
    component.changeScoreText(view, '72,5');
    expect(component.editing()?.contribution).toBe('36.25');
    component.changeScoreText(view, '');
    expect(component.editing()?.contribution).toBe('36.25');
  });

  it('names grading-plan rows without a label through the criterion dictionary', () => {
    const plan = (id: string): BreakdownRow =>
      row({ id, dimension: null, label: id, state: 'graded', weight: 10, score: 80 });
    fixture.componentRef.setInput('breakdown', {
      ...breakdown,
      rows: [plan('short_functions'), plan('correctness'), plan('deteccion_de_la_palabra_bombazo')],
    });
    fixture.detectChanges();
    expect(component.views().map(view => view.name)).toEqual([
      'Funciones cortas y simples',
      'Correctitud',
      'Deteccion de la palabra bombazo',
    ]);
  });

  it('tells clean code from a dimension that was not measured and shows the analysis metrics', () => {
    const staticRow = (patch: Partial<BreakdownRow>): BreakdownRow =>
      row({
        measuredBy: 'STATIC',
        minimum: null,
        belowMinimum: false,
        testsPassed: null,
        testsTotal: null,
        failedCases: [],
        ...patch,
      });
    fixture.componentRef.setInput('breakdown', {
      ...breakdown,
      rows: [
        staticRow({
          id: 'COMPLEXITY',
          dimension: 'COMPLEXITY',
          cyclomaticComplexity: 6,
          maxNestingDepth: 2,
          issueCount: 0,
        }),
        staticRow({ id: 'STYLE', dimension: 'STYLE', issueCount: 0 }),
        staticRow({ id: 'PERFORMANCE', dimension: 'PERFORMANCE', issueCount: null }),
      ],
    });
    fixture.detectChanges();
    const [complexity, style, notMeasured] = component.views();
    expect(complexity.lines.map(line => line.text)).toEqual([
      'Complejidad ciclomática (promedio por función): 6 · Anidamiento máximo: 2.',
      'Sin hallazgos de complejidad.',
    ]);
    expect(style.lines.map(line => line.text)).toEqual([
      'Sin problemas en los controles de estilo.',
    ]);
    expect(notMeasured.lines).toEqual([]);
  });

  it('explains a visible row without a usable score with the reason of the back', () => {
    // A not applicable row or one with weight 0 is not drawn at all, so the reason is for the rows that are:
    // a dimension that is completed but could not be scored, as when the code could not be parsed.
    fixture.componentRef.setInput('breakdown', {
      ...breakdown,
      rows: [
        row({
          id: 'COMPLEXITY',
          dimension: 'COMPLEXITY',
          state: 'graded',
          score: null,
          reason: 'PARSE_FAILURE',
          testsPassed: null,
          testsTotal: null,
          failedCases: [],
        }),
        row({ id: 'STYLE', dimension: 'STYLE', reason: null }),
      ],
    });
    fixture.detectChanges();
    const [explained, plain] = component.views();
    expect(explained.reasonText).toBe(
      'No pudimos leer todo el código entregado para analizarlo, por eso esta evaluación puede ser parcial o no tener puntaje.',
    );
    expect(explained.lines).toEqual([]);
    expect(plain.reasonText).toBeNull();
  });

  it('uses the description of the back for "what is evaluated" and the dictionary as the fallback', () => {
    fixture.componentRef.setInput('breakdown', {
      ...breakdown,
      rows: [
        row({ id: 'STYLE', dimension: 'STYLE', description: 'Se revisan nombres y literales.' }),
        row({ id: 'COMPLEXITY', dimension: 'COMPLEXITY', description: null }),
      ],
    });
    fixture.detectChanges();
    const [fromBack, fallback] = component.views();
    expect(fromBack.description).toBe('Se revisan nombres y literales.');
    expect(fallback.description).not.toBeNull();
    expect(fallback.description).not.toBe('Se revisan nombres y literales.');
  });

  it('labels missing numbers as unavailable and never styles them as zero', () => {
    fixture.componentRef.setInput('breakdown', {
      ...breakdown,
      total: null,
      rows: [
        row({
          id: 'design',
          dimension: null,
          label: 'Design',
          state: 'unavailable',
          weight: null,
          score: null,
          contribution: null,
          minimum: null,
          belowMinimum: false,
        }),
      ],
    });
    fixture.detectChanges();
    expect(host.querySelector('tbody')?.textContent).toContain('No disponible');
    expect(host.querySelector('.contrib.zero')).toBeNull();
    expect(host.querySelector('.mini')).toBeNull();
  });

  it('hides not-applicable and zero-weight rows but keeps a weighted zero-contribution row', () => {
    fixture.componentRef.setInput('breakdown', {
      ...breakdown,
      rows: [
        row({
          id: 'not-applicable',
          state: 'notApplicable',
          weight: 20,
          score: null,
          contribution: null,
        }),
        row({ id: 'zero-weight', weight: 0, score: 100, contribution: 0 }),
        row({ id: 'zero-contribution', weight: 30, score: 0, contribution: 0 }),
      ],
    });
    fixture.detectChanges();

    expect(component.views().map(view => view.id)).toEqual(['zero-contribution']);
    expect(host.querySelectorAll('tbody tr.row').length).toBe(1);
    expect(host.querySelector('tbody tr[data-row-id="not-applicable"]')).toBeNull();
    expect(host.querySelector('tbody tr[data-row-id="zero-weight"]')).toBeNull();
  });

  it('shows XP for a criterion when the engine sends its raw ID', () => {
    fixture.componentRef.setInput('experienceRows', [{ rowId: 'CORRECTNESS', xpAwarded: 12 }]);
    fixture.detectChanges();

    expect(component.views()[0].experienceText).toBe('12');

    fixture.componentRef.setInput('experienceRows', [
      { rowId: 'dimension-CORRECTNESS', xpAwarded: 18 },
    ]);
    fixture.detectChanges();
    expect(component.views()[0].experienceText).toBe('18');
  });

  it('shows row evidence only for the row selected by the parent', () => {
    fixture.componentRef.setInput('selectionControlled', true);
    fixture.detectChanges();
    expect(host.querySelector('.eval-detail')).toBeNull();
    fixture.componentRef.setInput('selectedRowId', 'CORRECTNESS');
    fixture.detectChanges();
    const text = host.textContent ?? '';
    expect(host.querySelector('.row-toggle')?.getAttribute('aria-expanded')).toBe('true');
    expect(text).toContain('7 de 14 casos de prueba superados.');
    expect(text).toContain('No pasaron: overweight, negative weight.');
    expect(text).toContain('50 × 50 % = 25 puntos');
    expect(text).toContain('60 / 100 para que sumen las demás evaluaciones');
    expect(text).toContain('Ejecutando tu código con casos de prueba');
    // The criterion description lives in "Qué se evalúa", not as a repeated fact.
    expect(component.views()[0].facts.find(fact => fact.label === 'Criterio')).toBeUndefined();
    expect(text).toContain('Qué se evalúa');
    expect(component.views()[0].description).toBeTruthy();
  });

  it('explains a row the correctness minimum leaves out, and keeps long evidence one click away', () => {
    const style = component.views()[1];
    expect(style.facts.find(fact => fact.label === 'Aporta')?.value).toBe(
      'No suma porque la correctitud quedó por debajo de su mínimo.',
    );
    expect(style.lines[0].text).toBe('Long method');
    expect(style.lines[0].location).toBe('Calc.java · línea 18');
    expect(component.visibleLines(style).length).toBe(4);
    expect(component.hiddenCount(style)).toBe(1);
    component.showAll('STYLE');
    expect(component.visibleLines(style).length).toBe(5);
  });

  it('shows the total in the footer and the column headers', () => {
    const text = host.textContent ?? '';
    expect(host.querySelector('tfoot')?.textContent).toContain('Calidad técnica');
    expect(host.querySelector('tfoot')?.textContent).toContain('41,5');
    expect(text).toContain('Puntaje que aporta');
    expect(host.querySelectorAll('thead th').length).toBe(4);
  });

  it('toggles one row at a time from its name button', () => {
    fixture.componentRef.setInput('selectionControlled', true);
    fixture.detectChanges();
    const toggles = host.querySelectorAll<HTMLButtonElement>('.row-toggle');
    const style = host.querySelector<HTMLButtonElement>('tr[data-row-id="STYLE"] .row-toggle')!;
    const emitted: (string | null)[] = [];
    component.rowToggled.subscribe(id => emitted.push(id));
    expect(toggles[0].getAttribute('aria-expanded')).toBe('false');
    style.click();
    fixture.detectChanges();
    expect(emitted.at(-1)).toBe('STYLE');
    fixture.componentRef.setInput('selectedRowId', 'STYLE');
    fixture.detectChanges();
    expect(style.getAttribute('aria-expanded')).toBe('true');
    expect(toggles[0].getAttribute('aria-expanded')).toBe('false');
    style.click();
    fixture.detectChanges();
    expect(emitted.at(-1)).toBeNull();
  });

  it('orders the rows by weight, biggest first, then as every kit table does', () => {
    const order = (): (string | null)[] =>
      Array.from(host.querySelectorAll<HTMLElement>('tr.row')).map(row =>
        row.getAttribute('data-row-id'),
      );
    const weights = (): number[] => component.sortedViews().map(view => view.row.weight ?? -1);
    expect(weights()).toEqual([...weights()].sort((a, b) => b - a));
    expect(order()).toEqual(component.sortedViews().map(view => view.id));
    expect(host.querySelector('th:first-child .sort-button')).toBeNull();
    host.querySelector<HTMLButtonElement>('th .sort-button')!.click();
    fixture.detectChanges();
    expect(host.querySelector('th[aria-sort]')?.getAttribute('aria-sort')).toBe('ascending');
    expect(weights()).toEqual([...weights()].sort((a, b) => a - b));
    component.sortBy('weight');
    fixture.detectChanges();
    expect(weights()).toEqual([...weights()].sort((a, b) => b - a));
  });

  it('tones a row and its detail red under its minimum and green once it meets it', () => {
    fixture.componentRef.setInput('selectionControlled', true);
    fixture.componentRef.setInput('selectedRowId', 'CORRECTNESS');
    fixture.detectChanges();
    expect(component.views()[0].tone).toBe('danger');
    expect(host.querySelector('.eval-detail.is-fail')).not.toBeNull();
    expect(component.views()[1].tone).toBeNull();
    const [correctness, ...rest] = breakdown.rows;
    fixture.componentRef.setInput('breakdown', {
      ...breakdown,
      rows: [{ ...correctness, score: 80, belowMinimum: false }, ...rest],
    });
    fixture.detectChanges();
    expect(component.views()[0].tone).toBe('success');
  });

  /** One evaluation of a run that was graded per component. */
  const part = (patch: Partial<BreakdownComponent>): BreakdownComponent => ({
    id: 'api',
    state: 'scored',
    earned: 0,
    max: 0,
    suites: [],
    ...patch,
  });

  const withComponents = (...components: BreakdownComponent[]): void => {
    fixture.componentRef.setInput('breakdown', {
      ...breakdown,
      rows: [
        row({
          components,
          suites: [],
          testsPassed: null,
          testsTotal: null,
          failedCases: [],
          belowMinimum: false,
        }),
      ],
    });
    fixture.detectChanges();
    component.toggle(component.views()[0].id);
    fixture.detectChanges();
  };

  it('shows the result of every component with the points it earned and its maximum', () => {
    withComponents(
      part({
        id: 'api',
        earned: 10,
        max: 10,
        suites: [{ id: 'api-basic', approved: true, earned: 10, max: 10 }],
      }),
      part({ id: 'worker', earned: 2, max: 5 }),
    );

    const items = host.querySelectorAll<HTMLElement>('.component');
    expect(items.length).toBe(2);
    expect(items[0].textContent).toContain('api');
    expect(items[0].textContent).toContain('Suite api-basic');
    expect(items[0].textContent).toContain('10 de 10 puntos');
    expect(items[1].textContent).toContain('worker');
    expect(items[1].textContent).toContain('2 de 5 puntos');
  });

  it('shows a compile failure on its own component while the rest keep their score', () => {
    withComponents(
      part({ id: 'api', earned: 10, max: 10 }),
      part({ id: 'worker', state: 'failedCompile', earned: 0, max: 5 }),
    );

    const items = host.querySelectorAll<HTMLElement>('.component');
    expect(items[0].textContent).toContain('10 de 10 puntos');
    expect(items[0].textContent).not.toContain('No compiló');
    expect(items[1].textContent).toContain('No compiló');
    expect(items[1].textContent).toContain('0 de 5 puntos');
    expect((host.textContent ?? '').match(/No compiló/g)?.length).toBe(1);
  });

  it('says a component without hidden tests does not score, never that it failed to compile', () => {
    withComponents(
      part({ id: 'api', state: 'doesNotScore' }),
      part({ id: 'web', state: 'doesNotScore' }),
    );

    const text = host.textContent ?? '';
    expect(text.match(/No puntúa/g)?.length).toBe(2);
    expect(text).not.toContain('No compiló');
  });

  it('shows a component that timed out or ran out of memory in its own state', () => {
    withComponents(
      part({ id: 'slow', state: 'timedOut' }),
      part({ id: 'heavy', state: 'outOfMemory' }),
    );

    const text = host.textContent ?? '';
    expect(text).toContain('Agotó el tiempo');
    expect(text).toContain('Sin memoria');
    expect(text).not.toContain('No compiló');
  });

  it('draws a vertical minimum marker on the score bar and suppresses below-minimum XP as "—"', () => {
    fixture.componentRef.setInput('breakdown', {
      kind: 'criteria',
      total: 55,
      passingThreshold: 60,
      thresholdInclusive: true,
      minimumsMet: false,
      rows: [
        row({
          id: 'c1',
          dimension: null,
          label: 'C1',
          score: 40,
          minimum: 60,
          belowMinimum: true,
          contribution: 20,
        }),
        row({
          id: 'c2',
          dimension: null,
          label: 'C2',
          score: 70,
          minimum: 60,
          belowMinimum: false,
          contribution: 35,
        }),
      ],
    });
    fixture.componentRef.setInput('experienceRows', [
      { rowId: 'criterion-c1', xpAwarded: 0 },
      { rowId: 'criterion-c2', xpAwarded: 35 },
    ]);
    fixture.detectChanges();

    const markers = host.querySelectorAll<HTMLElement>('.mini-min');
    expect(markers.length).toBe(2);
    expect(markers[0].style.left).toBe('60%');

    const xpCells = host.querySelectorAll<HTMLElement>('tbody .xp-cell');
    expect(xpCells[0].textContent?.trim()).toBe('—');
    expect(xpCells[1].textContent).toContain('+35 XP');

    const detail = host.querySelector('.detail-row')?.textContent ?? '';
    expect(detail).not.toContain('+0 XP');

    const footerXp = host.querySelector('tfoot .xp-cell')?.textContent ?? '';
    expect(footerXp).toContain('35 XP');
  });

  it('includes backend XP in the contribution fact when available', () => {
    fixture.componentRef.setInput('breakdown', {
      kind: 'criteria',
      total: 80,
      passingThreshold: 60,
      thresholdInclusive: true,
      minimumsMet: true,
      rows: [
        row({
          id: 'c1',
          dimension: null,
          label: 'C1',
          score: 80,
          weight: 100,
          contribution: 80,
          minimum: 60,
        }),
      ],
    });
    fixture.componentRef.setInput('experienceRows', [{ rowId: 'criterion-c1', xpAwarded: 50 }]);
    fixture.detectChanges();
    component.toggle('c1');
    fixture.detectChanges();

    const detail = host.querySelector('.detail-row')?.textContent ?? '';
    expect(detail).toContain('+50 XP');
  });

  it('formats backend XP with up to 2 decimal places in cells, contribution fact, and total', () => {
    fixture.componentRef.setInput('breakdown', {
      kind: 'criteria',
      total: 80,
      passingThreshold: 60,
      thresholdInclusive: true,
      minimumsMet: true,
      rows: [
        row({
          id: 'c1',
          dimension: null,
          label: 'C1',
          score: 80,
          weight: 100,
          contribution: 80,
          minimum: 60,
        }),
      ],
    });
    fixture.componentRef.setInput('experienceRows', [{ rowId: 'criterion-c1', xpAwarded: 29.38 }]);
    fixture.detectChanges();
    component.toggle('c1');
    fixture.detectChanges();

    const xpCell = host.querySelector('tbody .xp-cell')?.textContent ?? '';
    expect(xpCell).toContain('+29,38 XP');
    expect(xpCell).not.toContain('29,4');

    const detail = host.querySelector('.detail-row')?.textContent ?? '';
    expect(detail).toContain('+29,38 XP');

    const footerXp = host.querySelector('tfoot .xp-cell')?.textContent ?? '';
    expect(footerXp).toContain('29,38 XP');
  });

  it('does not treat missing experience rows as zero or show a partial sum as the full XP total', () => {
    fixture.componentRef.setInput('breakdown', {
      kind: 'criteria',
      total: 80,
      passingThreshold: 60,
      thresholdInclusive: true,
      minimumsMet: true,
      rows: [
        row({
          id: 'c1',
          dimension: null,
          label: 'C1',
          score: 80,
          weight: 50,
          contribution: 40,
          minimum: null,
          belowMinimum: false,
        }),
        row({
          id: 'c2',
          dimension: null,
          label: 'C2',
          score: 80,
          weight: 50,
          contribution: 40,
          minimum: null,
          belowMinimum: false,
        }),
      ],
    });
    fixture.componentRef.setInput('experienceRows', [{ rowId: 'criterion-c1', xpAwarded: 25 }]);
    fixture.detectChanges();

    expect(component.experienceTotalText()).toBeNull();
    expect(host.querySelector('tfoot .xp-cell')).toBeNull();
    const footerCells = host.querySelectorAll('tfoot td');
    const lastFooterCell = footerCells[footerCells.length - 1];
    expect(lastFooterCell.textContent?.trim()).toBe('?');
    expect(lastFooterCell.querySelector('[aria-label]')?.getAttribute('aria-label')).toBe(
      'XP no informado',
    );
  });

  it('scrolls to and focuses the table for an explicit criterion navigation', () => {
    const originalScroll = HTMLElement.prototype.scrollIntoView;
    const scrollCalls: unknown[] = [];
    HTMLElement.prototype.scrollIntoView = function (
      options?: boolean | ScrollIntoViewOptions,
    ): void {
      scrollCalls.push(options);
    };
    try {
      fixture.componentRef.setInput('breakdown', {
        kind: 'criteria',
        total: 80,
        passingThreshold: 60,
        thresholdInclusive: true,
        minimumsMet: true,
        rows: [
          row({ id: 'c1', dimension: null, label: 'C1' }),
          row({ id: 'c2', dimension: null, label: 'C2' }),
        ],
      });
      fixture.componentRef.setInput('selectionControlled', true);
      fixture.componentRef.setInput('selectedRowId', 'c2');
      fixture.detectChanges();
      expect(scrollCalls.length).toBe(0);

      fixture.componentRef.setInput('focusRowRequest', { id: 'c2', seq: 1 });
      fixture.detectChanges();

      expect(scrollCalls.length).toBe(1);
      expect((scrollCalls[0] as ScrollIntoViewOptions).block).toBe('start');
      expect(document.activeElement).toBe(host.querySelector('table'));
    } finally {
      HTMLElement.prototype.scrollIntoView = originalScroll;
    }
  });

  it('shows Qué se evalúa and Cómo sumar más puntaje for automatic and LLM criteria and hides missing ones', () => {
    fixture.componentRef.setInput('breakdown', {
      kind: 'criteria',
      total: 80,
      passingThreshold: 60,
      thresholdInclusive: true,
      minimumsMet: true,
      rows: [
        row({
          id: 'auto_tests',
          dimension: null,
          label: 'Casos de prueba',
          grader: 'automatic',
          description: 'Verifica la salida para entradas límite.',
          scoringGuidance: 'Agregá manejo de listas vacías.',
          feedback: null,
          feedbackLanguage: null,
        }),
        row({
          id: 'llm_quality',
          dimension: null,
          label: 'Claridad del código',
          grader: 'ai',
          description: 'Nombres expresivos y funciones cortas.',
          scoringGuidance: 'Extraé el ciclo interno a un helper.',
          feedback: 'Good naming overall.',
          feedbackLanguage: 'en',
        }),
        row({
          id: 'legacy_row',
          dimension: null,
          label: 'Legado',
          grader: 'ai',
          description: null,
          scoringGuidance: null,
          feedback: 'Comentario legado.',
          feedbackLanguage: null,
        }),
      ],
    });
    fixture.componentRef.setInput('selectionControlled', true);

    fixture.componentRef.setInput('selectedRowId', 'auto_tests');
    fixture.detectChanges();
    let detailText = host.querySelector('.detail-row')?.textContent ?? '';
    expect(detailText).toContain('Qué se evalúa');
    expect(detailText).toContain('Verifica la salida para entradas límite.');
    expect(detailText).toContain('Cómo sumar más puntaje');
    expect(detailText).toContain('Agregá manejo de listas vacías.');
    expect(detailText).not.toContain('Explicación en');

    fixture.componentRef.setInput('selectedRowId', 'llm_quality');
    fixture.detectChanges();
    detailText = host.querySelector('.detail-row')?.textContent ?? '';
    expect(detailText).toContain('Qué se evalúa');
    expect(detailText).toContain('Nombres expresivos y funciones cortas.');
    expect(detailText).toContain('Cómo sumar más puntaje');
    expect(detailText).toContain('Extraé el ciclo interno a un helper.');
    expect(detailText).toContain('Explicación en inglés');

    fixture.componentRef.setInput('selectedRowId', 'legacy_row');
    fixture.detectChanges();
    detailText = host.querySelector('.detail-row')?.textContent ?? '';
    expect(detailText).not.toContain('Qué se evalúa');
    expect(detailText).not.toContain('Cómo sumar más puntaje');
    expect(detailText).not.toContain('Explicación en');
  });

  it('hides the language note when feedbackLanguage matches the active UI language', () => {
    fixture.componentRef.setInput('breakdown', {
      kind: 'criteria',
      total: 90,
      passingThreshold: 60,
      thresholdInclusive: true,
      minimumsMet: true,
      rows: [
        row({
          id: 'llm_es',
          dimension: null,
          label: 'Claridad',
          grader: 'ai',
          feedback: 'Buen trabajo.',
          feedbackLanguage: 'es',
        }),
      ],
    });
    fixture.componentRef.setInput('selectionControlled', true);
    fixture.componentRef.setInput('selectedRowId', 'llm_es');
    fixture.detectChanges();

    expect(host.querySelector('.detail-row')?.textContent).not.toContain('Explicación en');
  });
  it('says the AI is still grading a pending criterion instead of a score', () => {
    fixture.componentRef.setInput('breakdown', {
      kind: 'criteria',
      total: 60,
      passingThreshold: 60,
      thresholdInclusive: true,
      minimumsMet: null,
      provisional: true,
      rows: [
        row({
          id: 'design',
          dimension: null,
          label: 'Design',
          grader: 'ai',
          state: 'aiPending',
          score: null,
          contribution: null,
          weight: 40,
          minimum: null,
          belowMinimum: false,
          testsPassed: null,
          testsTotal: null,
          failedCases: [],
        }),
      ],
    });
    fixture.detectChanges();

    expect(host.querySelector('.note.pending')?.textContent).toContain(
      'La IA todavía está corrigiendo este criterio',
    );
  });

  it('tells when the AI tries a pending criterion again', () => {
    fixture.componentRef.setInput('breakdown', {
      kind: 'criteria',
      total: 60,
      passingThreshold: 60,
      thresholdInclusive: true,
      minimumsMet: null,
      provisional: true,
      rows: [
        row({
          id: 'design',
          dimension: null,
          label: 'Design',
          grader: 'ai',
          state: 'aiPending',
          score: null,
          contribution: null,
          weight: 40,
          minimum: null,
          belowMinimum: false,
          nextAttemptAt: '2026-11-17T15:00:00Z',
        }),
        row({
          id: 'quality',
          dimension: null,
          label: 'Quality',
          grader: 'ai',
          state: 'aiPending',
          score: null,
          contribution: null,
          weight: 20,
          minimum: null,
          belowMinimum: false,
          nextAttemptAt: null,
        }),
      ],
    });
    fixture.detectChanges();

    const hints = Array.from(host.querySelectorAll('.next-attempt'));
    expect(hints.length).toBe(1);
    const hint = hints[0]?.textContent ?? '';
    expect(hint).toContain('Próximo intento:');
    expect(/\d{2}:\d{2}/.test(hint)).toBe(true);
  });

  it('shows one or two strengths and improvements per criterion', () => {
    fixture.componentRef.setInput('breakdown', {
      kind: 'criteria',
      total: 90,
      passingThreshold: 60,
      thresholdInclusive: true,
      minimumsMet: true,
      rows: [
        row({
          id: 'design',
          dimension: null,
          label: 'Design',
          grader: 'ai',
          strengths: ['Nombres claros', 'Funciones cortas'],
          improvements: ['Extraé el ciclo interno'],
        }),
      ],
    });
    fixture.componentRef.setInput('selectionControlled', true);
    fixture.componentRef.setInput('selectedRowId', 'design');
    fixture.detectChanges();

    const detail = host.querySelector('.detail-row')?.textContent ?? '';
    expect(detail).toContain('Lo que está bien');
    expect(detail).toContain('Nombres claros');
    expect(detail).toContain('Funciones cortas');
    expect(detail).toContain('Qué mejorar');
    expect(detail).toContain('Extraé el ciclo interno');
  });
});
