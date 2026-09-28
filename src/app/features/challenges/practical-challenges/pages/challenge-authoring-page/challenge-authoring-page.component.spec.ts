import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';

import { of, throwError } from 'rxjs';
import { vi } from 'vitest';

import {
  ChallengeAuthoringService,
  ChallengeAuthoringWriteError,
} from '../../data-access/challenge-authoring.service';
import { WriteHttpResponseError } from '../../data-access/write-http-error';
import {
  ChallengeType,
  Difficulty,
  ProgrammingLanguage,
} from '../../data-access/practical-challenges.models';
import { ChallengeAuthoringPageComponent } from './challenge-authoring-page.component';

describe('ChallengeAuthoringPageComponent', () => {
  const resourceStub = {
    isLoading: (): boolean => false,
    error: (): unknown => undefined,
    hasValue: (): boolean => false,
    value: (): unknown => undefined,
    reload: vi.fn(),
  };

  const serviceStub = {
    challenges: { ...resourceStub },
    challenge: { ...resourceStub },
    templateFiles: { ...resourceStub },
    contentStatus: { ...resourceStub },
    select: vi.fn(),
    reload: vi.fn(),
    create: vi.fn(),
    updateStatement: vi.fn(),
    syncTemplate: vi.fn(),
  };

  let fixture: ComponentFixture<ChallengeAuthoringPageComponent>;
  let navigate: ReturnType<typeof vi.spyOn>;

  const nativeText = (): string => (fixture.nativeElement as HTMLElement).textContent ?? '';

  const fillValidForm = (): void => {
    fixture.componentInstance.form.setValue({
      title: 'Suma',
      statement: 'Sumá dos enteros.',
      difficulty: Difficulty.Basic,
      type: ChallengeType.AlgorithmsWithAutomaticTests,
      language: ProgrammingLanguage.Java,
      courseId: 'course-1',
    });
  };

  beforeEach(() => {
    vi.clearAllMocks();
    serviceStub.challenges = { ...resourceStub };
    TestBed.configureTestingModule({
      imports: [ChallengeAuthoringPageComponent],
      providers: [{ provide: ChallengeAuthoringService, useValue: serviceStub }, provideRouter([])],
    });
    navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    fixture = TestBed.createComponent(ChallengeAuthoringPageComponent);
  });

  it('shows the empty state when the professor has no challenges yet', () => {
    serviceStub.challenges.hasValue = (): boolean => true;
    serviceStub.challenges.value = (): unknown => [];
    fixture.detectChanges();

    expect(nativeText()).toContain('Todavía no creaste desafíos');
  });

  it('lists the challenges of the professor', () => {
    serviceStub.challenges.hasValue = (): boolean => true;
    serviceStub.challenges.value = (): unknown => [
      {
        id: 'challenge-1',
        title: 'Suma',
        difficulty: 'BASIC',
        creationDatetime: '',
        testCount: null,
      },
    ];
    fixture.detectChanges();

    expect(nativeText()).toContain('Suma');
    expect(nativeText()).toContain('challenge-1');
  });

  it('shows an error state and retries when the listing fails', () => {
    serviceStub.challenges.error = (): unknown => ({ status: 503 });
    fixture.detectChanges();

    expect(nativeText()).toContain('No se pudieron cargar tus desafíos');
    fixture.componentInstance.challenges.reload();
    expect(serviceStub.challenges.reload).toHaveBeenCalled();
  });

  it('does not create a challenge while the form is invalid', () => {
    fixture.detectChanges();

    fixture.componentInstance.submit();

    expect(serviceStub.create).not.toHaveBeenCalled();
  });

  it('creates a challenge and navigates to its content page on success', () => {
    vi.stubGlobal('crypto', { randomUUID: (): string => 'challenge-1' });
    serviceStub.create.mockReturnValue(of({ id: 'challenge-1' }));
    fixture.detectChanges();
    fillValidForm();

    fixture.componentInstance.submit();

    expect(serviceStub.create).toHaveBeenCalledWith({
      challengeId: 'challenge-1',
      title: 'Suma',
      statement: 'Sumá dos enteros.',
      difficulty: Difficulty.Basic,
      type: ChallengeType.AlgorithmsWithAutomaticTests,
      language: ProgrammingLanguage.Java,
      courseId: 'course-1',
    });
    expect(navigate).toHaveBeenCalledWith(['/challenges/practical/authoring', 'challenge-1']);
    expect(fixture.componentInstance.creating()).toBe(false);
    vi.unstubAllGlobals();
  });

  it('uses the challengeId carried by the opening redirect instead of generating one', () => {
    const randomUUID = vi.fn(() => 'locally-generated-id');
    vi.stubGlobal('crypto', { randomUUID });
    serviceStub.create.mockReturnValue(of({ id: 'motor-generated-id' }));
    fixture.componentRef.setInput('challengeId', 'motor-generated-id');
    fixture.detectChanges();
    fillValidForm();

    fixture.componentInstance.submit();

    expect(randomUUID).not.toHaveBeenCalled();
    expect(serviceStub.create).toHaveBeenCalledWith({
      challengeId: 'motor-generated-id',
      title: 'Suma',
      statement: 'Sumá dos enteros.',
      difficulty: Difficulty.Basic,
      type: ChallengeType.AlgorithmsWithAutomaticTests,
      language: ProgrammingLanguage.Java,
      courseId: 'course-1',
    });
    vi.unstubAllGlobals();
  });

  it('locks the difficulty field and uses the value carried by the opening redirect', () => {
    vi.stubGlobal('crypto', { randomUUID: (): string => 'challenge-1' });
    serviceStub.create.mockReturnValue(of({ id: 'challenge-1' }));
    fixture.componentRef.setInput('difficulty', Difficulty.Advanced);
    fixture.detectChanges();
    // Fills every field except difficulty, which the redirect already locked;
    // fillValidForm()'s setValue would otherwise overwrite it back to Basic.
    fixture.componentInstance.form.patchValue({
      title: 'Suma',
      statement: 'Sumá dos enteros.',
      type: ChallengeType.AlgorithmsWithAutomaticTests,
      language: ProgrammingLanguage.Java,
      courseId: 'course-1',
    });

    expect(fixture.componentInstance.form.controls.difficulty.disabled).toBe(true);
    expect(fixture.componentInstance.difficultyLocked()).toBe(true);

    fixture.componentInstance.submit();

    expect(serviceStub.create).toHaveBeenCalledWith({
      challengeId: 'challenge-1',
      title: 'Suma',
      statement: 'Sumá dos enteros.',
      difficulty: Difficulty.Advanced,
      type: ChallengeType.AlgorithmsWithAutomaticTests,
      language: ProgrammingLanguage.Java,
      courseId: 'course-1',
    });
    vi.unstubAllGlobals();
  });

  it('leaves the difficulty field editable when the opening redirect carries none', () => {
    fixture.detectChanges();

    expect(fixture.componentInstance.form.controls.difficulty.disabled).toBe(false);
    expect(fixture.componentInstance.difficultyLocked()).toBe(false);
  });

  it('shows a clear message when the creation is rejected', () => {
    vi.stubGlobal('crypto', { randomUUID: (): string => 'challenge-1' });
    serviceStub.create.mockReturnValue(throwError(() => new Error('network down')));
    fixture.detectChanges();
    fillValidForm();

    fixture.componentInstance.submit();

    expect(fixture.componentInstance.createError()).toContain('No se pudo crear el desafío');
    expect(navigate).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it('shows problem details when the backend rejects challenge creation', () => {
    vi.stubGlobal('crypto', { randomUUID: (): string => 'challenge-1' });
    serviceStub.create.mockReturnValue(
      throwError(
        () =>
          new ChallengeAuthoringWriteError(400, 'invalid challenge', {
            type: 'https://example.test/problems/invalid-challenge',
            title: 'Datos inválidos',
            detail: 'El título ya está en uso.',
            retryAfter: undefined,
          }),
      ),
    );
    fixture.detectChanges();
    fillValidForm();

    fixture.componentInstance.submit();

    expect(fixture.componentInstance.createError()).toContain('Datos inválidos');
    expect(fixture.componentInstance.createError()).toContain('El título ya está en uso.');
    expect(fixture.componentInstance.createError()).toContain('HTTP 400');
    vi.unstubAllGlobals();
  });

  it('shows an explicit message when creation succeeds without its expected response body', () => {
    vi.stubGlobal('crypto', { randomUUID: (): string => 'challenge-1' });
    serviceStub.create.mockReturnValue(
      throwError(() => new WriteHttpResponseError('empty-body', 'POST /challenges')),
    );
    fixture.detectChanges();
    fillValidForm();

    fixture.componentInstance.submit();

    expect(fixture.componentInstance.createError()).toContain(
      'el servidor respondió sin el contenido esperado',
    );
    vi.unstubAllGlobals();
  });
});
