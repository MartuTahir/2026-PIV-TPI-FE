import { provideSystemSettingsTesting } from '../../../../../core/config/system-settings/system-settings.testing';
import { TestBed } from '@angular/core/testing';

import { describe, expect, it } from 'vitest';

import { provideFakeI18n, spanishSubset } from '../../../../../core/i18n/i18n-testing';

import { AiEvaluation } from '../../data-access/ai-evaluation.models';
import { AiEvaluationComponent } from './ai-evaluation.component';

describe('AiEvaluationComponent', () => {
  const evaluation: AiEvaluation = {
    attemptId: 'a1',
    courseCohortId: 'course',
    score: 0,
    currentScore: null,
    rubricVersionId: 'rubric',
    evaluatedAt: '2026-10-19T12:00:00Z',
    dimensions: [
      { key: 'efficiency', label: 'Eficiencia', weight: 100, score: 0, justification: null },
    ],
  };

  const render = (patch: Partial<AiEvaluation> = {}): HTMLElement => {
    TestBed.configureTestingModule({
      providers: [
        provideSystemSettingsTesting(),
        provideFakeI18n(spanishSubset('practicalReview.aiEvaluation')),
      ],
    });
    const fixture = TestBed.createComponent(AiEvaluationComponent);
    fixture.componentRef.setInput('evaluation', { ...evaluation, ...patch });
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  };

  it('shows a real zero and distinguishes a missing explanation', () => {
    const host = render();
    expect(host.textContent).toContain('0 / 100');
    expect(host.textContent).toContain('Eficiencia');
    expect(host.textContent).toContain('Peso en el resultado: 100 %');
    expect(host.textContent).toContain('El evaluador no publicó una explicación');
    expect(host.textContent).not.toContain('Puntaje vigente tras revisión docente');
  });

  it('labels the original breakdown separately when a teacher has corrected the total', () => {
    const host = render({ currentScore: 0 });
    expect(host.textContent).toContain('Puntaje vigente tras revisión docente');
    expect(host.textContent).toContain('corresponden a la evaluación original');
    expect(host.querySelectorAll('dl > div')).toHaveLength(2);
  });

  it('renders evaluator text as text, never as HTML', () => {
    const host = render({
      dimensions: [
        {
          ...evaluation.dimensions[0],
          justification: '<img src=x onerror=alert(1)>',
        },
      ],
    });
    expect(host.querySelector('img')).toBeNull();
    expect(host.textContent).toContain('<img src=x onerror=alert(1)>');
  });
});
