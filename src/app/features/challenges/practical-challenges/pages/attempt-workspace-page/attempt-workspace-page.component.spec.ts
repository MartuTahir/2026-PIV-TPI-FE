import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { of, throwError } from 'rxjs';
import { vi } from 'vitest';

import {
  PracticalChallengesService,
  WorkspaceWriteError,
} from '../../data-access/practical-challenges.service';
import { ViewportService } from '../../data-access/viewport.service';
import { AttemptWorkspacePageComponent } from './attempt-workspace-page.component';

describe('AttemptWorkspacePageComponent', () => {
  const resourceStub = {
    isLoading: (): boolean => false,
    error: (): unknown => undefined,
    hasValue: (): boolean => false,
    value: (): unknown => undefined,
    reload: vi.fn(),
  };

  const serviceStub = {
    attempt: { ...resourceStub },
    challenge: { ...resourceStub },
    files: { ...resourceStub },
    select: vi.fn(),
    reload: vi.fn(),
    sync: vi.fn(),
    submit: vi.fn(),
  };

  const isDesktop = signal(true);
  let fixture: ComponentFixture<AttemptWorkspacePageComponent>;

  const nativeText = (): string => (fixture.nativeElement as HTMLElement).textContent ?? '';

  beforeEach(() => {
    vi.clearAllMocks();
    isDesktop.set(true);
    serviceStub.attempt = { ...resourceStub };
    serviceStub.challenge = { ...resourceStub };
    serviceStub.files = { ...resourceStub };
    TestBed.configureTestingModule({
      imports: [AttemptWorkspacePageComponent],
      providers: [
        { provide: PracticalChallengesService, useValue: serviceStub },
        { provide: ViewportService, useValue: { isDesktop } },
      ],
    });
    fixture = TestBed.createComponent(AttemptWorkspacePageComponent);
  });

  it('reports an invalid notice when the identifiers are missing', () => {
    fixture.detectChanges();

    expect(nativeText()).toContain('Aviso de apertura inválido');
  });

  it('shows the desktop-only notice on mobile and never the workspace', () => {
    isDesktop.set(false);
    fixture.componentRef.setInput('intentoId', 'intento-1');
    fixture.componentRef.setInput('desafioId', 'desafio-1');
    fixture.componentRef.setInput('alumnoId', 'alumno-1');
    fixture.detectChanges();

    const content = nativeText();
    expect(content).toContain('computadora');
    expect(content).not.toContain('Espacio de resolución');
  });

  it('does not consult the backend on mobile even with well-formed identifiers', () => {
    isDesktop.set(false);
    fixture.componentRef.setInput('intentoId', 'intento-1');
    fixture.componentRef.setInput('desafioId', 'desafio-1');
    fixture.componentRef.setInput('alumnoId', 'alumno-1');
    fixture.detectChanges();

    expect(serviceStub.select).not.toHaveBeenCalled();
  });

  it('selects the attempt context on desktop with well-formed identifiers', () => {
    fixture.componentRef.setInput('intentoId', 'intento-1');
    fixture.componentRef.setInput('desafioId', 'desafio-1');
    fixture.componentRef.setInput('alumnoId', 'alumno-1');
    fixture.detectChanges();

    expect(serviceStub.select).toHaveBeenCalledWith({
      intentoId: 'intento-1',
      desafioId: 'desafio-1',
      alumnoId: 'alumno-1',
    });
  });

  it('shows attempt-not-found without throwing when the attempt resource is in error', () => {
    serviceStub.attempt.error = (): unknown => ({ status: 404 });
    fixture.componentRef.setInput('intentoId', 'intento-1');
    fixture.componentRef.setInput('desafioId', 'desafio-1');
    fixture.componentRef.setInput('alumnoId', 'alumno-1');

    expect(() => fixture.detectChanges()).not.toThrow();
    expect(nativeText()).toContain('No se pudo recuperar la resolución');
  });

  it('shows challenge-not-found without throwing when the challenge resource is in error', () => {
    serviceStub.attempt.hasValue = (): boolean => true;
    serviceStub.attempt.value = (): unknown => ({
      id: 'intento-1',
      practicalChallengeId: 'desafio-1',
      challengeTitle: 'Suma',
      statement: 'Sumá dos enteros.',
      challengeRepositoryUrl: null,
      challengeVersionCommitSha: null,
      status: 'STARTED',
      creationDatetime: '2026-01-01T00:00:00Z',
    });
    serviceStub.challenge.error = (): unknown => ({ status: 404 });
    fixture.componentRef.setInput('intentoId', 'intento-1');
    fixture.componentRef.setInput('desafioId', 'desafio-1');
    fixture.componentRef.setInput('alumnoId', 'alumno-1');

    expect(() => fixture.detectChanges()).not.toThrow();
    expect(nativeText()).toContain('No se pudo iniciar la resolución');
  });

  describe('onSave', () => {
    it('calls sync, reloads the files and records the save instant on success', () => {
      serviceStub.sync.mockReturnValue(
        of({ commitSha: 'sha-1', branch: 'intento-1', timestamp: '2026-01-01T00:00:00Z' }),
      );
      const component = fixture.componentInstance;

      component.onSave([{ path: 'a.java', content: 'x' }]);

      expect(serviceStub.sync).toHaveBeenCalledWith([{ path: 'a.java', content: 'x' }]);
      expect(component.saving()).toBe(false);
      expect(component.saveError()).toBeUndefined();
      expect(component.lastSavedAt()).toBeInstanceOf(Date);
      expect(serviceStub.files.reload).toHaveBeenCalled();
    });

    it('shows a conflict message on a 409 without touching the files', () => {
      serviceStub.sync.mockReturnValue(throwError(() => new WorkspaceWriteError(409, 'conflict')));
      const component = fixture.componentInstance;

      component.onSave([]);

      expect(component.saving()).toBe(false);
      expect(component.saveError()).toContain('Otro guardado está en curso');
      expect(serviceStub.files.reload).not.toHaveBeenCalled();
    });

    it('shows a generic message on any other failure', () => {
      serviceStub.sync.mockReturnValue(throwError(() => new Error('network down')));
      const component = fixture.componentInstance;

      component.onSave([]);

      expect(component.saveError()).toContain('No se pudo guardar');
    });
  });

  describe('onSubmit', () => {
    it('calls submit and reloads the attempt and the files on success', () => {
      serviceStub.submit.mockReturnValue(
        of({ commitSha: 'sha-2', branch: 'intento-1', timestamp: '2026-01-01T00:00:00Z' }),
      );
      const component = fixture.componentInstance;

      component.onSubmit([{ path: 'a.java', content: 'x' }]);

      expect(serviceStub.submit).toHaveBeenCalledWith([{ path: 'a.java', content: 'x' }]);
      expect(component.submitting()).toBe(false);
      expect(component.submitError()).toBeUndefined();
      expect(serviceStub.attempt.reload).toHaveBeenCalled();
      expect(serviceStub.files.reload).toHaveBeenCalled();
    });

    it('shows an already-submitted message on a 409', () => {
      serviceStub.submit.mockReturnValue(
        throwError(() => new WorkspaceWriteError(409, 'conflict')),
      );
      const component = fixture.componentInstance;

      component.onSubmit([]);

      expect(component.submitting()).toBe(false);
      expect(component.submitError()).toContain('ya fue entregado');
      expect(serviceStub.attempt.reload).not.toHaveBeenCalled();
    });

    it('shows a generic message on any other failure', () => {
      serviceStub.submit.mockReturnValue(throwError(() => new Error('network down')));
      const component = fixture.componentInstance;

      component.onSubmit([]);

      expect(component.submitError()).toContain('No se pudo entregar');
    });
  });
});
