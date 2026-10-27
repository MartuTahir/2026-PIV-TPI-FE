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
        provideFakeI18n(
          spanishSubset('practicalReview.aiEvaluation', 'practicalReview.resultBreakdown'),
        ),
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
    expect(host.textContent).toContain('100 %');
    expect(host.textContent).toContain('El evaluador no publicó una explicación');
    expect(host.textContent).not.toContain('Puntaje vigente tras revisión docente');
  });

  it('names a bare criterion key in the language of the screen and keeps a name the evaluator wrote', () => {
    const base = evaluation.dimensions[0];
    const host = render({
      dimensions: [
        { ...base, key: 'clarity', label: 'clarity' },
        { ...base, key: 'peer_review', label: 'peer_review' },
        { ...base, key: 'autonomy', label: 'Independencia' },
      ],
    });
    const names = Array.from(host.querySelectorAll('.eval-name')).map(node => node.textContent);

    expect(names).toEqual(['Claridad', 'Peer review', 'Independencia']);
    expect(host.textContent).not.toContain('clarity');
  });

  it('draws the criteria in the same table as the result, without columns it has no data for', () => {
    const base = evaluation.dimensions[0];
    const host = render({
      dimensions: [
        { ...base, key: 'clarity', label: 'clarity', weight: null as unknown as number, score: 20 },
        {
          ...base,
          key: 'autonomy',
          label: 'autonomy',
          weight: null as unknown as number,
          score: 25,
        },
      ],
      score: 24,
    });
    const headers = Array.from(host.querySelectorAll('thead th')).map(node =>
      node.textContent?.trim(),
    );

    expect(host.querySelector('app-result-breakdown table')).not.toBeNull();
    expect(headers).toEqual(['Evaluación', 'Logro']);
    expect(host.querySelector('tfoot')?.textContent).toContain('Puntaje del uso de IA');
    expect(host.querySelector('tfoot')?.textContent).toContain('24');
    expect(host.textContent).not.toContain('No disponible');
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
