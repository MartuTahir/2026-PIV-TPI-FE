import { provideSystemSettingsTesting } from '../../../../../core/config/system-settings/system-settings.testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';
import { BreakdownRow, ResultBreakdown } from '../../data-access/attempt-feedback.rules';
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
  avgExecutionTimeMs: null,
  avgRamKb: null,
  timedOutCount: null,
  summaries: [],
  feedback: null,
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

  it('opens the row under its minimum first, with its evidence and its account', () => {
    expect(component.openId()).toBe('CORRECTNESS');
    const text = host.textContent ?? '';
    expect(text).toContain('7 de 14 casos de prueba superados.');
    expect(text).toContain('No pasaron: overweight, negative weight.');
    expect(text).toContain('50 × 50 % = 25 puntos');
    expect(text).toContain('60 / 100 para que sumen las demás evaluaciones');
    expect(text).toContain('Ejecutando tu código con casos de prueba');
  });

  it('explains a row the correctness minimum leaves out, and keeps long evidence one click away', () => {
    const style = component.views()[1];
    expect(style.facts.at(-1)?.value).toBe(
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
    const toggles = host.querySelectorAll<HTMLButtonElement>('.row-toggle');
    expect(toggles[0].getAttribute('aria-expanded')).toBe('true');
    toggles[1].click();
    fixture.detectChanges();
    expect(component.openId()).toBe('STYLE');
    expect(toggles[0].getAttribute('aria-expanded')).toBe('false');
    toggles[1].click();
    fixture.detectChanges();
    expect(component.openId()).toBeNull();
  });

  it('tones a row and its detail red under its minimum and green once it meets it', () => {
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
});
