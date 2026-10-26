import { provideSystemSettingsTesting } from '../../../../../core/config/system-settings/system-settings.testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';
import { BreakdownRow, ResultBreakdown } from '../../data-access/attempt-feedback.rules';
import { ResultSummaryComponent } from './result-summary.component';

const row = (patch: Partial<BreakdownRow>): BreakdownRow => ({
  id: 'tests',
  dimension: null,
  label: 'Tests',
  description: null,
  grader: 'automatic',
  measuredBy: null,
  state: 'graded',
  weight: 40,
  configuredWeight: null,
  score: 100,
  contribution: 40,
  minimum: 60,
  belowMinimum: false,
  cappedByCorrectness: false,
  testsPassed: null,
  testsTotal: null,
  failedCases: [],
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

const passed: ResultBreakdown = {
  kind: 'criteria',
  total: 91.5,
  passingThreshold: 60,
  thresholdInclusive: false,
  minimumsMet: true,
  rows: [
    row({}),
    row({
      id: 'patterns',
      label: 'Patrones',
      weight: 60,
      score: 85.83,
      contribution: 51.5,
      minimum: null,
    }),
  ],
};

describe('ResultSummaryComponent', () => {
  let fixture: ComponentFixture<ResultSummaryComponent>;
  let component: ResultSummaryComponent;
  let host: HTMLElement;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ResultSummaryComponent],
      providers: [provideSystemSettingsTesting(), provideSpanishI18n()],
    }).compileComponents();
    fixture = TestBed.createComponent(ResultSummaryComponent);
    component = fixture.componentInstance;
    host = fixture.nativeElement as HTMLElement;
    fixture.componentRef.setInput('breakdown', passed);
    fixture.componentRef.setInput('verdict', 'PASSED');
    fixture.componentRef.setInput('score', 91.5);
    fixture.componentRef.setInput('experience', 275);
    fixture.componentRef.setInput('maxExperience', 300);
    fixture.detectChanges();
  });

  it('says the verdict, its reasons, the result and the experience earned', () => {
    const text = host.textContent ?? '';
    expect(text).toContain('Superaste los 60 puntos y cumpliste todas las condiciones.');
    expect(text).toContain('Más de 60 puntos');
    expect(text).toContain('Tests: al menos 60');
    expect(text).toContain('91,5');
    expect(text).toContain('+275');
    expect(text).toContain('/ 300');
  });

  it('shows signed XP modifiers, explains a zero-gain boost, and omits zero adjustments', () => {
    fixture.componentRef.setInput('experienceBreakdown', {
      totalAwarded: 99,
      rows: [
        { rowId: 'criterion-tests', xpAwarded: 40 },
        { rowId: 'base', xpAwarded: 75 },
      ],
      modifiers: [
        { type: 'AI_ADJUSTMENT', aiUsageScore: 70, bonusXp: 5 },
        { type: 'CAP', bonusXp: -2 },
        { type: 'ITEM_XP_BOOST', effect: 'BOOST_XP', multiplier: 2, bonusXp: 0 },
        { type: 'AI_ADJUSTMENT', aiUsageScore: 50, bonusXp: 0 },
        { type: 'CAP', bonusXp: 0 },
      ],
    });
    fixture.detectChanges();

    const bonuses = [...host.querySelectorAll('.experience-bonuses li')].map(item =>
      item.textContent?.trim(),
    );
    expect(bonuses).toEqual([
      'Ajuste por uso de IA (70): +5 XP',
      'Ajuste por tope del desafío: -2 XP',
      'Se usó el boost de experiencia (2×), pero no sumó XP',
    ]);
    expect(host.textContent).toContain('XP base sin desglose por rúbrica: 75');
  });

  it('keeps the legacy XP summary when the engine breakdown is absent', () => {
    fixture.componentRef.setInput('experienceBreakdown', null);
    fixture.detectChanges();

    expect(host.querySelector('.experience-bonuses')).toBeNull();
    expect(host.textContent).toContain('+275');
    expect(host.textContent).toContain('/ 300');
  });

  it('draws one segment per evaluation as wide as its points, with the pass mark', () => {
    expect(component.segments().map(segment => segment.width)).toEqual([40, 51.5]);
    expect(host.querySelectorAll('.seg').length).toBe(2);
    expect(host.querySelector('.threshold-label')?.textContent).toContain(
      'Para aprobar: más de 60',
    );
  });

  it('checks an inclusive threshold against the scaled academic score, not technical quality', () => {
    fixture.componentRef.setInput('score', 6);
    fixture.componentRef.setInput('maxScore', 10);
    fixture.componentRef.setInput('breakdown', {
      ...passed,
      kind: 'dimensions',
      total: 42,
      thresholdInclusive: true,
    });
    fixture.detectChanges();
    const threshold = component.checks().find(check => check.key === 'threshold');
    expect(threshold?.status).toBe('pass');
    expect(threshold?.value).toBe('60');
    expect(host.querySelector('.threshold-label')?.textContent).toContain('Para aprobar: 60 o más');
    expect(host.textContent).toContain('/ 10');
  });

  it('fails the threshold check when only the technical quality exceeds it', () => {
    fixture.componentRef.setInput('score', 5);
    fixture.componentRef.setInput('maxScore', 10);
    fixture.componentRef.setInput('verdict', 'FAILED');
    fixture.detectChanges();
    const threshold = component.checks().find(check => check.key === 'threshold');
    expect(threshold?.status).toBe('fail');
    expect(threshold?.value).toBe('50');
  });

  it('names the evaluation that decided a failed verdict and gives no XP', () => {
    fixture.componentRef.setInput('verdict', 'FAILED');
    fixture.componentRef.setInput('experience', 0);
    fixture.componentRef.setInput('breakdown', {
      ...passed,
      total: 61,
      minimumsMet: false,
      rows: [row({ score: 50, contribution: 20, belowMinimum: true }), passed.rows[1]],
    });
    fixture.detectChanges();
    const text = host.textContent ?? '';
    expect(text).toContain(
      'Tu resultado supera los 60 puntos, pero Tests quedó por debajo de su mínimo.',
    );
    expect(component.checks().find(check => check.decisive)?.key).toBe('minimum-tests');
    expect(text).toContain('Sin XP');
    expect(component.gateFlag()?.text).toBe('Tests bajo el mínimo');
  });
});
