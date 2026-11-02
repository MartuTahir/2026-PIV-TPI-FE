import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { BehaviorSubject, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { ToastService } from '../../../../core/services/toast.service';
import { CohortContextFacade } from '../../../courses/data-access/cohort-context.facade';
import { CaseDraft } from '../../data-access/bundle-draft';
import { courseAuthoringScope } from '../../data-access/authoring-scope';
import { CourseRubricPacksService } from '../../data-access/catalogs-api';
import { RubricAuthoringService } from '../../data-access/rubric-authoring-api';
import { NewCasesPageComponent } from './new-cases-page.component';

const packs = {
  items: [
    {
      id: 'p1',
      name: 'Entrega TP1',
      version: 2,
      state: 'PUBLISHED',
      revision: 1,
      dimensions: [
        { key: 'claridad', label: 'Claridad', criterion: 'x', weight: 100, anchors: null },
      ],
    },
  ],
};

const written = (item: CaseDraft): CaseDraft => ({
  ...item,
  messages: item.messages.map(message => ({ ...message, text: 'Hola' })),
  scores: item.scores.map(() => 50),
});

describe('NewCasesPageComponent', () => {
  let fixture: ComponentFixture<NewCasesPageComponent>;
  let page: NewCasesPageComponent;
  let confirmCases: ReturnType<typeof vi.fn>;
  let packsValue: ReturnType<typeof signal<typeof packs>>;

  beforeEach(() => {
    packsValue = signal(packs);
    confirmCases = vi.fn(() =>
      of({ golden_set_version_id: 'g9', calibration_run_id: 'r9', state: 'QUEUED' }),
    );
    TestBed.configureTestingModule({
      imports: [NewCasesPageComponent],
      providers: [
        // The page reads its course through the scope, as the course routes provide it.
        courseAuthoringScope(),
        provideSpanishI18n(),
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            queryParamMap: new BehaviorSubject(convertToParamMap({ rubric: 'p1', count: '3' })),
          },
        },
        { provide: ToastService, useValue: { success: vi.fn() } },
        { provide: CohortContextFacade, useValue: { cohort: signal({ id: 'c1' }) } },
        {
          provide: CourseRubricPacksService,
          useValue: {
            packsResource: () => ({
              value: packsValue,
              error: signal(undefined),
              isLoading: signal(false),
              reload: vi.fn(),
            }),
          },
        },
        { provide: RubricAuthoringService, useValue: { confirmCases } },
      ],
    });
    vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    fixture = TestBed.createComponent(NewCasesPageComponent);
    page = fixture.componentInstance;
    fixture.detectChanges();
    page.cases.update(list => list.map(written));
  });

  afterEach(() => vi.restoreAllMocks());

  const key = (call: number): string => confirmCases.mock.calls[call][3] as string;

  it('keeps what was written when the rubrics reload with the same rubric', () => {
    page.name.set('Mi nombre');
    packsValue.set({ items: packs.items.map(item => ({ ...item })) });
    fixture.detectChanges();
    expect(page.name()).toBe('Mi nombre');
    expect(page.cases().every(item => item.messages[0].text === 'Hola')).toBe(true);
  });

  it('keeps the idempotency key while the content is the same', () => {
    confirmCases.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 503 })));
    page.save();
    page.save();
    expect(confirmCases).toHaveBeenCalledTimes(2);
    expect(key(0)).toBe(key(1));
  });

  it('takes a new key when the name or a case changes', () => {
    confirmCases.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 503 })));
    page.save();
    page.name.set('Otro nombre');
    page.save();
    page.updateCase({ index: 0, value: { ...page.cases()[0], justifications: ['Porque sí'] } });
    page.save();
    expect(new Set([key(0), key(1), key(2)]).size).toBe(3);
  });

  it('takes a new key after the server refused the previous one with other content', () => {
    confirmCases.mockReturnValueOnce(
      throwError(
        () => new HttpErrorResponse({ status: 409, error: { code: 'LLM_IDEMPOTENCY_KEY_REUSED' } }),
      ),
    );
    page.save();
    page.save();
    expect(key(0)).not.toBe(key(1));
  });

  it('explains a taken name and lets the teacher fix it', () => {
    confirmCases.mockReturnValueOnce(
      throwError(
        () => new HttpErrorResponse({ status: 409, error: { code: 'LLM_GOLDEN_SET_NAME_TAKEN' } }),
      ),
    );
    page.save();
    expect(page.error()).toContain('Ya hay casos de prueba con ese nombre');
    page.name.set('Casos nuevos');
    page.save();
    expect(page.error()).toBe('');
    expect(confirmCases.mock.calls[1][2]).toMatchObject({ origin: 'MANUAL', name: 'Casos nuevos' });
  });
});
