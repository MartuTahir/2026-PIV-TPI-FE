import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';
import { HttpContext, HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

import { SKIP_ERROR_TOAST } from '../../../../../core/interceptors/auth.interceptor';
import { ApiError, ProblemDetails } from '../../../../../core/models/problem-details.model';
import { ChallengesService } from '../../../data-access/challenges.service';
import { Challenge, ChallengeResponse } from '../../../types/challenge-response';
import { ChallengeQueryFilters } from '../../../types/challenge-response';
import { MyQuizzesPageComponent } from './my-quizzes-page.component';

const challenge = (overrides: Partial<Challenge> = {}): Challenge => ({
  id: 'challenge-1',
  authorId: 'prof-1',
  type: 'THEORETICAL',
  status: 'PUBLISHED',
  incomplete: false,
  currentVersion: 1,
  title: 'Redes I',
  description: null,
  difficulty: 'MEDIUM',
  mandatory: true,
  retries: 2,
  approvalThreshold: 70,
  dueDate: null,
  createdAt: '2026-03-01T00:00:00',
  ...overrides,
});

const pageOf = (content: Challenge[], totalElements = content.length): ChallengeResponse => ({
  content,
  page: 0,
  size: 20,
  totalElements,
  totalPages: Math.max(1, Math.ceil(totalElements / 20)),
});

describe('MyQuizzesPageComponent', () => {
  const value = signal<ChallengeResponse | undefined>(undefined);
  const loading = signal(false);
  const error = signal<Error | undefined>(undefined);
  const reload = vi.fn();
  let filters: (() => ChallengeQueryFilters | undefined) | undefined;
  let context: HttpContext | undefined;

  const serviceStub = {
    getChallengesResource: (
      fn?: () => ChallengeQueryFilters | undefined,
      ctx?: HttpContext,
    ): object => {
      filters = fn;
      context = ctx;
      return {
        value,
        isLoading: loading,
        error,
        hasValue: (): boolean => value() !== undefined,
        reload,
      };
    },
  };

  const render = (): {
    fixture: ComponentFixture<MyQuizzesPageComponent>;
    component: MyQuizzesPageComponent;
  } => {
    const fixture = TestBed.createComponent(MyQuizzesPageComponent);
    fixture.detectChanges();
    return { fixture, component: fixture.componentInstance };
  };

  afterEach(() => vi.restoreAllMocks());

  beforeEach(() => {
    value.set(undefined);
    loading.set(false);
    error.set(undefined);
    reload.mockClear();
    filters = undefined;
    context = undefined;

    TestBed.configureTestingModule({
      providers: [
        provideSpanishI18n(),
        provideRouter([]),
        { provide: ChallengesService, useValue: serviceStub },
      ],
    });
  });

  it('titles the page "Mis desafíos teóricos" and offers no quiz authoring link', () => {
    value.set(pageOf([challenge()]));
    const { fixture } = render();
    const root = fixture.nativeElement as HTMLElement;

    expect(root.textContent).toContain('Mis desafíos teóricos');
    expect(root.textContent).not.toContain('Armar cuestionario');
    expect(root.querySelector('.dev-authoring-link')).toBeNull();
  });

  it('asks the engine only for theoretical challenges', () => {
    render();

    expect(filters?.()).toMatchObject({ type: 'THEORETICAL', page: 0 });
  });

  it('renders skeleton rows and a status text while the quizzes load', () => {
    loading.set(true);
    const { fixture } = render();

    expect(
      (fixture.nativeElement as HTMLElement).querySelector('.quizzes-skeleton generic-skeleton'),
    ).toBeTruthy();
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('[role="status"]')?.textContent?.trim()).not.toBe('');
    expect(root.querySelector('section')?.getAttribute('aria-busy')).toBe('true');
  });

  it('renders callout and reloads when an error happens', () => {
    error.set(new Error('Network down'));
    const { fixture } = render();
    const root = fixture.nativeElement as HTMLElement;

    expect(root.querySelector('generic-callout')).toBeTruthy();
    root.querySelector<HTMLButtonElement>('generic-callout generic-button')?.click();
    expect(reload).toHaveBeenCalled();
  });

  it('reports the failure in the callout, so the global toast stays quiet (ERR-056)', () => {
    render();

    expect(context?.get(SKIP_ERROR_TOAST)).toBe(true);
  });

  it('names the refusal instead of blaming the service (ERR-056)', () => {
    const problem: ProblemDetails = {
      type: 'about:blank',
      title: 'Forbidden',
      status: 403,
      detail: 'Access denied',
      instance: '/api/engine-challenge/challenges',
      requestId: 'request-1',
    };
    error.set(new ApiError(problem, null));
    const { fixture } = render();

    const callout = (fixture.nativeElement as HTMLElement).querySelector('generic-callout');
    expect(callout?.textContent).toContain('No tenés permiso para ver estos desafíos teóricos');
    expect(callout?.textContent).not.toContain('no está respondiendo');
  });

  it('blames the connection when the request never reached the server (ERR-056)', () => {
    error.set(new HttpErrorResponse({ status: 0 }));
    const { fixture } = render();

    const callout = (fixture.nativeElement as HTMLElement).querySelector('generic-callout');
    expect(callout?.textContent).toContain('Revisá tu conexión');
  });

  it('falls back to its own text for a failure with no status to read (ERR-056)', () => {
    error.set(new Error('boom'));
    const { fixture } = render();

    const callout = (fixture.nativeElement as HTMLElement).querySelector('generic-callout');
    expect(callout?.textContent).toContain('No pudimos traer tus desafíos teóricos');
  });

  it('renders the empty state when there are no theoretical challenges', () => {
    value.set(pageOf([]));
    const { fixture } = render();
    const emptyState = (fixture.nativeElement as HTMLElement).querySelector('generic-empty-state');

    expect(emptyState?.textContent).toContain('Todavía no tenés desafíos teóricos');
  });

  it('lists the challenges with their difficulty, deadline and status', () => {
    value.set(pageOf([challenge(), challenge({ id: 'c2', title: 'Redes II', status: 'DRAFT' })]));
    const { fixture } = render();
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';

    expect(text).toContain('Redes I');
    expect(text).toContain('Redes II');
    expect(text).toContain('Medio');
    expect(text).toContain('Sin vencimiento');
    expect(text).toContain('Borrador');
  });

  it('offers "Editar cuestionario" on each open row, not on an archived one, and opens its composer (fase 5.3.6)', () => {
    value.set(
      pageOf([challenge(), challenge({ id: 'c2', title: 'Redes II', status: 'ARCHIVED' })]),
    );
    const { fixture, component } = render();
    const navigateSpy = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const editButtons = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('button'),
    ).filter(button => button.textContent?.includes('Editar cuestionario'));

    expect(editButtons.length).toBe(1);
    component.editQuiz(challenge());

    expect(navigateSpy).toHaveBeenCalledWith(['/challenges/theoretical/authoring', 'challenge-1'], {
      queryParams: { edit: 1, returnUrl: '/challenges/theoretical/quizzes' },
    });
  });

  it('opens the challenge detail', () => {
    value.set(pageOf([challenge()]));
    const { component } = render();
    const navigateSpy = vi.spyOn(TestBed.inject(Router), 'navigate');

    component.openChallenge(challenge());

    expect(navigateSpy).toHaveBeenCalledWith(['/challenges', 'challenge-1']);
  });
});
