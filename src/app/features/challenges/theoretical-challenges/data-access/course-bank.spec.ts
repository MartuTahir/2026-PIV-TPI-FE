import { Injector, runInInjectionContext } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, ParamMap } from '@angular/router';

import { BehaviorSubject, of } from 'rxjs';
import { describe, expect, it } from 'vitest';

import { bankUrl, editQuestionUrl, newQuestionUrl, routeCohortId } from './course-bank';

describe('HU111 - the bank of a course', () => {
  it('points the bank, the new question and the edit to the course tab', () => {
    expect(bankUrl('c-1')).toEqual(['/courses', 'c-1', 'question-bank']);
    expect(newQuestionUrl('c-1')).toEqual(['/courses', 'c-1', 'question-bank', 'questions', 'new']);
    expect(editQuestionUrl(7, 'c-1')).toEqual([
      '/courses',
      'c-1',
      'question-bank',
      'questions',
      '7',
      'edit',
    ]);
  });

  it('keeps the standalone bank and its editor outside a course', () => {
    expect(bankUrl(undefined)).toEqual(['/challenges/theoretical/bank']);
    expect(editQuestionUrl(7, undefined)).toEqual([
      '/challenges/theoretical/questions',
      '7',
      'edit',
    ]);
  });

  it('reads the course from an ancestor route and follows it to another course', () => {
    const parent = new BehaviorSubject<ParamMap>(convertToParamMap({ cohortId: 'c-1' }));
    TestBed.configureTestingModule({
      providers: [
        {
          provide: ActivatedRoute,
          useValue: {
            pathFromRoot: [{ paramMap: parent }, { paramMap: of(convertToParamMap({})) }],
          },
        },
      ],
    });

    const cohortId = runInInjectionContext(TestBed.inject(Injector), routeCohortId);
    expect(cohortId()).toBe('c-1');

    parent.next(convertToParamMap({ cohortId: 'c-2' }));
    expect(cohortId()).toBe('c-2');
  });

  it('has no course outside one', () => {
    TestBed.configureTestingModule({
      providers: [
        {
          provide: ActivatedRoute,
          useValue: { pathFromRoot: [{ paramMap: of(convertToParamMap({})) }] },
        },
      ],
    });

    expect(runInInjectionContext(TestBed.inject(Injector), routeCohortId)()).toBeUndefined();
  });
});
