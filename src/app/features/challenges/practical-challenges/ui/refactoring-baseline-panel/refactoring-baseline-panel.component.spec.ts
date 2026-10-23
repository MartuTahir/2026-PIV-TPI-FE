import { ComponentFixture, TestBed } from '@angular/core/testing';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';
import { elementOf, textOf } from '../../../../../testing/dom.testing';
import {
  RefactoringBaseline,
  RefactoringMetrics,
  RefactoringPreview,
} from '../../data-access/challenge-authoring.models';

import { RefactoringBaselinePanelComponent } from './refactoring-baseline-panel.component';

const METRICS: RefactoringMetrics = {
  complexityScore: 45,
  styleScore: 70,
  cyclomaticComplexity: 12,
  maxNestingDepth: 3,
  complexityIssueCount: 4,
  styleIssueCount: 1,
};

const DRAFT_METRICS: RefactoringMetrics = {
  complexityScore: 52.5,
  styleScore: 70,
  cyclomaticComplexity: 10,
  maxNestingDepth: 3,
  complexityIssueCount: 2,
  styleIssueCount: 1,
};

const baseline = (overrides: Partial<RefactoringBaseline> = {}): RefactoringBaseline => ({
  baselineId: 'baseline-1',
  status: 'READY',
  templateCommitSha: 'template-sha',
  testsCommitSha: 'tests-sha',
  failingTests: [],
  passingTests: ['ar.edu.utn.MainTest#works'],
  metrics: METRICS,
  reason: null,
  requestedAt: '2026-01-01T00:00:00Z',
  completedAt: '2026-01-01T00:00:10Z',
  ...overrides,
});

const preview = (overrides: Partial<RefactoringPreview> = {}): RefactoringPreview => ({
  previewId: 'preview-1',
  status: 'READY',
  metrics: DRAFT_METRICS,
  baselineMetrics: METRICS,
  complexityImprovementPct: 16.67,
  styleRegressionPct: 0,
  minComplexityImprovementPct: 10,
  maxStyleRegressionPct: 0,
  failingTests: [],
  passingTests: ['ar.edu.utn.MainTest#works'],
  reason: null,
  requestedAt: '2026-01-01T00:00:00Z',
  completedAt: '2026-01-01T00:00:05Z',
  ...overrides,
});

describe('RefactoringBaselinePanelComponent', () => {
  let fixture: ComponentFixture<RefactoringBaselinePanelComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [RefactoringBaselinePanelComponent],
      providers: [provideSpanishI18n()],
    });
    fixture = TestBed.createComponent(RefactoringBaselinePanelComponent);
    fixture.componentRef.setInput('canPreview', true);
  });

  const render = (): void => fixture.detectChanges();

  it('shows the saved baseline state and reason', () => {
    fixture.componentRef.setInput('baseline', baseline({ reason: 'Compilation failed' }));
    render();

    expect(textOf(fixture)).toContain('Línea base guardada: Válida');
    expect(textOf(fixture)).toContain('Compilation failed');
  });

  it('shows baseline, draft and delta metrics with the thresholds', () => {
    fixture.componentRef.setInput('baseline', baseline());
    fixture.componentRef.setInput('preview', preview());
    render();

    const baselineColumn = elementOf(fixture).querySelector(
      '[data-testid="refactoring-baseline-metrics"]',
    );
    const draftColumn = elementOf(fixture).querySelector(
      '[data-testid="refactoring-draft-metrics"]',
    );
    const deltaColumn = elementOf(fixture).querySelector(
      '[data-testid="refactoring-delta-metrics"]',
    );

    expect(baselineColumn?.textContent).toContain('45');
    expect(draftColumn?.textContent).toContain('52.5');
    expect(deltaColumn?.textContent).toContain('16.67 %');
    expect(deltaColumn?.textContent).toContain('mínimo 10 %');
    expect(deltaColumn?.textContent).toContain('cumple');
    expect(deltaColumn?.textContent).toContain('máximo 0 %');
  });

  it('requests the draft preview and the retry of a failed baseline', () => {
    const previewRequested = vi.fn();
    const retryRequested = vi.fn();
    fixture.componentInstance.previewRequested.subscribe(previewRequested);
    fixture.componentInstance.retryRequested.subscribe(retryRequested);
    fixture.componentRef.setInput('baseline', baseline({ status: 'FAILED' }));
    render();

    const buttons = Array.from(elementOf(fixture).querySelectorAll<HTMLButtonElement>('button'));
    const previewButton = buttons.find(button =>
      button.textContent?.includes('Probar el borrador'),
    );
    const retryButton = buttons.find(button =>
      button.textContent?.includes('Reintentar línea base guardada'),
    );

    previewButton?.click();
    retryButton?.click();

    expect(previewRequested).toHaveBeenCalledTimes(1);
    expect(retryRequested).toHaveBeenCalledTimes(1);
  });

  it('disables the preview while another run is in flight', () => {
    fixture.componentRef.setInput('baseline', baseline());
    fixture.componentRef.setInput('busy', true);
    render();

    const previewButton =
      elementOf(fixture).querySelector<HTMLButtonElement>('button.preview-draft');
    expect(previewButton?.disabled).toBe(true);
  });

  it('disables the preview until the starter validation exists', () => {
    fixture.componentRef.setInput('notRun', true);
    render();

    const previewButton =
      elementOf(fixture).querySelector<HTMLButtonElement>('button.preview-draft');
    expect(previewButton?.disabled).toBe(true);
  });

  it('disables the preview while the starter validation is pending', () => {
    fixture.componentRef.setInput('baseline', baseline({ status: 'PENDING' }));
    render();

    const previewButton =
      elementOf(fixture).querySelector<HTMLButtonElement>('button.preview-draft');
    expect(previewButton?.disabled).toBe(true);
  });

  it('disables the preview while a save waits for its starter validation', () => {
    fixture.componentRef.setInput('awaitingRun', true);
    render();

    const previewButton =
      elementOf(fixture).querySelector<HTMLButtonElement>('button.preview-draft');
    expect(previewButton?.disabled).toBe(true);
  });

  it('explains that there are no metrics yet', () => {
    fixture.componentRef.setInput('baseline', null);
    fixture.componentRef.setInput('notRun', true);
    render();

    expect(textOf(fixture)).toContain('Todavía no hay métricas');
    expect(elementOf(fixture).querySelector('[data-testid="refactoring-metrics"]')).toBeNull();
  });

  it('exposes an accessible heading and live pending state', () => {
    fixture.componentRef.setInput('baseline', baseline());
    fixture.componentRef.setInput('preview', preview({ status: 'PENDING' }));
    render();

    const section = elementOf(fixture).querySelector('[data-testid="refactoring-baseline"]');
    const heading = elementOf(fixture).querySelector('#refactoring-baseline-title');
    expect(section?.getAttribute('aria-labelledby')).toBe('refactoring-baseline-title');
    expect(heading?.textContent).toContain('Validación del código inicial');
    expect(elementOf(fixture).querySelector('[aria-live="polite"]')).not.toBeNull();
  });
});
