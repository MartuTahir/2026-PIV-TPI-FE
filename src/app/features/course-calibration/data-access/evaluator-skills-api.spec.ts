import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { SKIP_ERROR_TOAST } from '../../../core/interceptors/auth.interceptor';
import { caseConverterInterceptor } from '../../../core/interceptors/case-converter.interceptor';
import { CourseEvaluatorSkillsService, ESTIMATE_MODEL } from './evaluator-skills-api';
import { ContextEstimate, estimateTone, skillSelectionKey } from './evaluator-skills.models';

const estimate = (used: number, limit = 1000, within = used <= limit): ContextEstimate => ({
  model: ESTIMATE_MODEL,
  estimated_tokens: used,
  limit_tokens: limit,
  components: {},
  exact_tokenizer: false,
  within_limit: within,
});

describe('evaluator skills rules', () => {
  it('warns past 80 % of the limit and marks what goes over it', () => {
    expect(estimateTone(estimate(800))).toBe('success');
    expect(estimateTone(estimate(801))).toBe('warning');
    expect(estimateTone(estimate(1001))).toBe('danger');
    expect(estimateTone(estimate(10, 1000, false))).toBe('danger');
  });

  it('compares selections whatever their order', () => {
    expect(skillSelectionKey(['b', 'a', 'b'])).toBe(skillSelectionKey(new Set(['a', 'b'])));
  });
});

describe('CourseEvaluatorSkillsService (wire contract)', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('replaces the active skills of the course with their keys in snake_case', () => {
    TestBed.inject(CourseEvaluatorSkillsService).saveCourseSkills('c1', ['rigor']).subscribe();

    const request = http.expectOne('/api/llm/courses/c1/evaluator-skills');
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual({ active_skill_keys: ['rigor'] });
    request.flush([]);
  });

  it('reads a skill instruction and leaves the answer untouched', () => {
    let instruction = '';
    TestBed.inject(CourseEvaluatorSkillsService)
      .content('a b')
      .subscribe(content => (instruction = content.system_instruction));

    http
      .expectOne('/api/llm/evaluator-skills/a%20b/content')
      .flush({ skill_key: 'a b', name: 'A', system_instruction: 'Sé estricto', version: 1 });
    expect(instruction).toBe('Sé estricto');
  });

  it('asks for the estimate with the components by name and the model as a query', () => {
    let result: ContextEstimate | undefined;
    TestBed.inject(CourseEvaluatorSkillsService)
      .estimate({ golden_set_cases: 'STUDENT: hola', skill_rigor: 'Sé estricto' })
      .subscribe(value => (result = value));

    const request = http.expectOne(req => req.url === '/api/llm/evaluator-skill-context/estimate');
    expect(request.request.method).toBe('POST');
    expect(request.request.params.get('model')).toBe(ESTIMATE_MODEL);
    // The panel explains a failed estimate itself: no global toast on top.
    expect(request.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    expect(request.request.body).toEqual({
      golden_set_cases: 'STUDENT: hola',
      skill_rigor: 'Sé estricto',
    });
    request.flush(estimate(12));
    expect(result?.estimated_tokens).toBe(12);
    expect(result?.within_limit).toBe(true);
  });
});
