import { ValueProvider } from '@angular/core';
import { HttpErrorResponse, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { caseConverterInterceptor } from '../../../../core/interceptors/case-converter.interceptor';

import { DraftQuestion, DraftView } from './question-generator.models';
import {
  ImportedItem,
  QuestionImportService,
  importFailureReason as importFailureReasonRule,
  importableQuestions,
  summarizeImport,
  toImportedItem,
} from './question-import';

import { FakeI18nPort, provideSpanishI18n } from '../../../../core/i18n/i18n-testing';

const i18n = (provideSpanishI18n() as ValueProvider).useValue as FakeI18nPort;
const importFailureReason: typeof importFailureReasonRule = (...args) =>
  importFailureReasonRule(args[0], (key, params) => i18n.t(key, params));

const question = (overrides: Partial<DraftQuestion> = {}): DraftQuestion => ({
  id: 'q-1',
  position: 1,
  type: 'MULTIPLE_CHOICE',
  difficulty: 'MEDIUM',
  statement: '¿Qué política sigue una pila?',
  options: ['FIFO', 'LIFO', 'Aleatoria', 'Por prioridad'],
  correctOptionIndex: 1,
  reviewStatus: 'APPROVED',
  regenerationsUsed: 0,
  regenerationsLeft: 3,
  ...overrides,
});

describe('toImportedItem (HU87, contract section 9)', () => {
  it('MULTIPLE_CHOICE keeps the options and the correct index, with its origin', () => {
    expect(toImportedItem(question({ position: 3 }), 'req-1')).toEqual({
      statement: '¿Qué política sigue una pila?',
      type: 'MULTIPLE_CHOICE',
      payload: { options: ['FIFO', 'LIFO', 'Aleatoria', 'Por prioridad'] },
      criterion: { correctIndex: 1 },
      origin: { generationRequestId: 'req-1', position: 3 },
    });
  });

  it('TRUE_FALSE takes the correct value as its criterion', () => {
    expect(
      toImportedItem(
        question({ type: 'TRUE_FALSE', options: undefined, correctAnswer: false }),
        'req-1',
      ),
    ).toMatchObject({ type: 'TRUE_FALSE', payload: {}, criterion: { correctValue: false } });
  });

  it('SHORT_ANSWER takes the expected word as the only answer', () => {
    expect(
      toImportedItem(
        question({ type: 'SHORT_ANSWER', options: undefined, expectedAnswer: 'pila' }),
        'req-1',
      ),
    ).toMatchObject({ type: 'SHORT_ANSWER', payload: {}, criterion: { answers: ['pila'] } });
  });

  it('SHORT_ANSWER without an answer sends an empty list, so the bank rejects it with its own message', () => {
    expect(
      toImportedItem(
        question({ type: 'SHORT_ANSWER', options: undefined, expectedAnswer: undefined }),
        'req-1',
      ),
    ).toMatchObject({ criterion: { answers: [] } });
  });

  it('HU91 - carries the cohort of the request in the origin when the page knows it', () => {
    expect(toImportedItem(question({ position: 2 }), 'req-1', 'c-1')).toMatchObject({
      origin: { generationRequestId: 'req-1', position: 2, courseCohortId: 'c-1' },
    });
  });

  it('OPEN_ANSWER: the statement is the prompt and the guide answer the rubric', () => {
    expect(
      toImportedItem(
        question({
          type: 'OPEN_ANSWER',
          options: undefined,
          statement: 'Explicá qué es una pila.',
          expectedAnswer: 'Una estructura LIFO...',
        }),
        'req-1',
      ),
    ).toMatchObject({
      type: 'OPEN_ANSWER',
      payload: { instructions: 'Explicá qué es una pila.' },
      criterion: { rubric: 'Una estructura LIFO...' },
    });
  });

  it('leaves out a type the bank cannot hold', () => {
    expect(
      toImportedItem(question({ type: 'DIAGRAM' as DraftQuestion['type'] }), 'req-1'),
    ).toBeUndefined();
  });
});

describe('importableQuestions (HU87)', () => {
  const draft = (status: DraftView['status']): DraftView => ({
    generationRequestId: 'req-1',
    version: 1,
    status,
    counts: { pending: 0, approved: 2, discarded: 1 },
    questions: [
      question({ id: 'q-3', position: 3 }),
      question({ id: 'q-1', position: 1 }),
      question({ id: 'q-2', position: 2, reviewStatus: 'DISCARDED' }),
    ],
  });

  it('CA6 - takes only the approved questions, in position order', () => {
    expect(importableQuestions(draft('APPROVED')).map(item => item.position)).toEqual([1, 3]);
  });

  it('CA5 - takes nothing from a draft in review', () => {
    expect(importableQuestions(draft('IN_REVIEW'))).toEqual([]);
  });
});

describe('summarizeImport and importFailureReason (HU87 CA4)', () => {
  it('counts the created, the existing and the failed ones', () => {
    expect(
      summarizeImport([
        { position: 1, outcome: 'created' },
        { position: 2, outcome: 'existing' },
        { position: 3, outcome: 'failed', reason: 'x' },
        { position: 4, outcome: 'unsupported', reason: 'y' },
      ]),
    ).toEqual({
      created: 1,
      existing: 1,
      failed: [
        { position: 3, outcome: 'failed', reason: 'x' },
        { position: 4, outcome: 'unsupported', reason: 'y' },
      ],
    });
  });

  it('shows why the bank rejected a question', () => {
    expect(
      importFailureReason(
        new HttpErrorResponse({
          status: 400,
          error: { message: 'statement: item.statement.too_long' },
        }),
      ),
    ).toBe('El banco la rechazó: statement: item.statement.too_long');
  });
});

describe('QuestionImportService wire (HU87 with HU84)', () => {
  let service: QuestionImportService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    service = TestBed.inject(QuestionImportService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('sends the item in snake_case with its origin and cohort', () => {
    service
      .importItem(toImportedItem(question({ position: 3 }), 'req-1', 'course-1')!, 'course-1')
      .subscribe();

    // HU111: the question lands in the bank of the course of the generation request.
    const request = http.expectOne('/api/theoretical-challenge/items?cohortId=course-1');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({
      statement: '¿Qué política sigue una pila?',
      type: 'MULTIPLE_CHOICE',
      payload: { options: ['FIFO', 'LIFO', 'Aleatoria', 'Por prioridad'] },
      criterion: { correct_index: 1 },
      origin: { generation_request_id: 'req-1', position: 3, course_cohort_id: 'course-1' },
    });
    request.flush({ item_id: 10 }, { status: 201, statusText: 'Created' });
  });

  it('CA1 - a 201 means the question was created now', () => {
    let imported: ImportedItem | undefined;
    service
      .importItem(toImportedItem(question(), 'req-1')!, 'course-1')
      .subscribe(value => (imported = value));

    http
      .expectOne('/api/theoretical-challenge/items?cohortId=course-1')
      .flush({ item_id: 10 }, { status: 201, statusText: 'Created' });

    expect(imported?.created).toBe(true);
    expect(imported?.item.itemId).toBe(10);
  });

  it('CA2 - a 200 means it was already imported', () => {
    let imported: ImportedItem | undefined;
    service
      .importItem(toImportedItem(question(), 'req-1')!, 'course-1')
      .subscribe(value => (imported = value));

    http
      .expectOne('/api/theoretical-challenge/items?cohortId=course-1')
      .flush({ item_id: 10 }, { status: 200, statusText: 'OK' });

    expect(imported?.created).toBe(false);
  });
});
