import '@angular/compiler';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NEVER, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { AppealsService } from '../../data-access/appeals.service';
import type { AppealQueueItem, AppealResolutionResult } from '../../data-access/appeals.models';
import {
  AppealResolutionFormComponent,
  RESOLVE_TIMEOUT_MS,
} from './appeal-resolution-form.component';

describe('AppealResolutionFormComponent', () => {
  let fixture: ComponentFixture<AppealResolutionFormComponent>;
  let component: AppealResolutionFormComponent;

  const appealsServiceMock = {
    resolveAppeal: vi.fn(),
  };

  const mockAppeal: AppealQueueItem = {
    appealId: 'app-123',
    messageId: 'msg-456',
    studentId: 'stu-789',
    studentName: 'Sofia Gómez',
    studentLegajo: '54321',
    blockedContent: 'Mensaje bloqueado de prueba',
    detectedCategory: 'OFFENSIVE_LANGUAGE',
    severity: 'MEDIUM',
    appealReason: 'Fue un malentendido en el chat.',
    previousMessage: 'Hola grupo',
    nextMessage: 'Seguimos acá',
    status: 'PENDING',
    createdAt: '2026-10-09T18:00:00Z',
  };

  const element = (): HTMLElement => fixture.nativeElement as HTMLElement;

  beforeEach(async () => {
    appealsServiceMock.resolveAppeal.mockReset();

    await TestBed.configureTestingModule({
      imports: [AppealResolutionFormComponent],
      providers: [{ provide: AppealsService, useValue: appealsServiceMock }, provideSpanishI18n()],
    }).compileComponents();

    fixture = TestBed.createComponent(AppealResolutionFormComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('appeal', mockAppeal);
    fixture.componentRef.setInput('action', 'ACCEPTED');
    fixture.detectChanges();
  });

  it('renders in the page, not in a modal', () => {
    expect(element().querySelector('generic-modal')).toBeNull();
    expect(element().querySelector('form')).not.toBeNull();
  });

  it('is named by its heading', () => {
    const form = element().querySelector('form');
    const heading = element().querySelector('h4');
    expect(form?.getAttribute('aria-labelledby')).toBe(heading?.id);
  });

  it('names the ACCEPTED verdict and its consequence', () => {
    expect(element().textContent).toContain('Aprobar el mensaje y publicarlo en la sala');
    expect(element().textContent).toContain('El mensaje se habilita en la sala de chat');
    expect(element().textContent).toContain('Confirmar y habilitar en la sala');
    expect(component.confirmVariant()).toBe('success');
  });

  it('names the REJECTED verdict and its consequence', () => {
    fixture.componentRef.setInput('action', 'REJECTED');
    fixture.detectChanges();

    expect(element().textContent).toContain('Mantener el bloqueo del mensaje');
    expect(element().textContent).toContain('El mensaje sigue bloqueado');
    expect(element().textContent).toContain('Confirmar y mantener el bloqueo');
    expect(component.confirmVariant()).toBe('danger');
  });

  it('moves the focus to the rationale when it opens', async () => {
    await fixture.whenStable();
    expect(document.activeElement).toBe(element().querySelector('textarea'));
  });

  it('enforces BR-01: a rationale under 5 characters cannot be sent', () => {
    expect(component.isFormValid()).toBe(false);

    component.onCommentChange('Hola');
    fixture.detectChanges();

    expect(component.trimmedLength()).toBe(4);
    expect(component.isFormValid()).toBe(false);
    expect(component.validationError()).toBe('El comentario debe tener al menos 5 caracteres.');
  });

  it('enforces BR-01: ignores leading and trailing whitespace', () => {
    component.onCommentChange('   ab   ');

    expect(component.trimmedLength()).toBe(2);
    expect(component.isFormValid()).toBe(false);
  });

  it('enforces BR-01: accepts between 5 and 500 characters', () => {
    component.onCommentChange('Explicación pedagógica fundada para el caso.');

    expect(component.isFormValid()).toBe(true);
    expect(component.validationError()).toBe('');
  });

  it('enforces BR-01: rejects more than 500 characters', () => {
    component.onCommentChange('a'.repeat(501));

    expect(component.isFormValid()).toBe(false);
    expect(component.validationError()).toBe('El comentario no puede superar los 500 caracteres.');
  });

  it('tells the page when the rationale gains or loses text', () => {
    const states: boolean[] = [];
    component.dirtyChange.subscribe(dirty => states.push(dirty));

    component.onCommentChange('a');
    component.onCommentChange('ab');
    component.onCommentChange('  ');

    expect(states).toEqual([true, false]);
  });

  it('emits cancelled from the cancel button and from Escape', () => {
    let cancelled = 0;
    component.cancelled.subscribe(() => (cancelled += 1));

    component.onCancel();
    element()
      .querySelector('form')
      ?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));

    expect(cancelled).toBe(2);
  });

  it('cannot be cancelled while the verdict is being sent', () => {
    let cancelled = 0;
    component.cancelled.subscribe(() => (cancelled += 1));
    component.isSubmitting.set(true);

    component.onCancel();

    expect(cancelled).toBe(0);
  });

  it('submits the verdict and emits resolved', () => {
    const mockResult: AppealResolutionResult = {
      appealId: 'app-123',
      status: 'ACCEPTED',
      resolvedAt: '2026-10-09T20:00:00Z',
      resolutionComment: 'Se acepta el descargo del estudiante por contexto válido.',
    };
    appealsServiceMock.resolveAppeal.mockReturnValue(of(mockResult));
    let resolved: AppealResolutionResult | undefined;
    component.resolved.subscribe(result => (resolved = result));

    component.onCommentChange('Se acepta el descargo del estudiante por contexto válido.');
    component.onSubmit();

    expect(appealsServiceMock.resolveAppeal).toHaveBeenCalledWith('app-123', {
      resolutionStatus: 'ACCEPTED',
      resolutionComment: 'Se acepta el descargo del estudiante por contexto válido.',
    });
    expect(resolved).toEqual(mockResult);
  });

  it('shows the error inline and keeps the rationale when the backend fails', () => {
    appealsServiceMock.resolveAppeal.mockReturnValue(
      throwError(() => ({
        error: { message: 'El usuario no tiene permisos de docente asignado.' },
      })),
    );

    component.onCommentChange('Devolución pedagógica de prueba con más de 5 caracteres.');
    component.onSubmit();
    fixture.detectChanges();

    expect(component.isSubmitting()).toBe(false);
    expect(component.comment()).toContain('Devolución pedagógica');
    expect(element().textContent).toContain('El usuario no tiene permisos de docente asignado.');
  });

  describe('a request that does not answer', () => {
    beforeEach(() => vi.useFakeTimers());
    afterEach(() => vi.useRealTimers());

    function submitAndStay(): void {
      appealsServiceMock.resolveAppeal.mockReturnValue(NEVER);
      component.onCommentChange('Devolución pedagógica de prueba con más de 5 caracteres.');
      component.onSubmit();
    }

    it('keeps waiting until the limit', () => {
      submitAndStay();

      vi.advanceTimersByTime(RESOLVE_TIMEOUT_MS - 1);

      expect(component.isSubmitting()).toBe(true);
      expect(component.errorMessage()).toBeNull();
    });

    it('stops waiting at the limit, keeps the rationale and says to check the list', () => {
      submitAndStay();

      vi.advanceTimersByTime(RESOLVE_TIMEOUT_MS);

      expect(component.isSubmitting()).toBe(false);
      expect(component.comment()).toContain('Devolución pedagógica');
      expect(component.errorMessage()).toBe(
        'El servidor tardó demasiado en responder. Actualizá la lista para ver si el dictamen se guardó.',
      );
    });

    it('tells the page that the answer may have been lost, so it can read the list again', () => {
      let noAnswer = 0;
      component.noAnswer.subscribe(() => noAnswer++);
      submitAndStay();

      vi.advanceTimersByTime(RESOLVE_TIMEOUT_MS);

      expect(noAnswer).toBe(1);
    });

    it('lets the teacher send again after the limit', () => {
      submitAndStay();
      vi.advanceTimersByTime(RESOLVE_TIMEOUT_MS);

      expect(component.isFormValid()).toBe(true);
      expect(component.isSubmitting()).toBe(false);
    });
  });

  describe('an appeal that was already resolved', () => {
    function submitFailingWith(error: unknown): void {
      appealsServiceMock.resolveAppeal.mockReturnValue(throwError(() => error));
      component.onCommentChange('Devolución pedagógica de prueba con más de 5 caracteres.');
      component.onSubmit();
    }

    it('tells the page, so it closes the form and reads the list again', () => {
      let alreadyResolved = 0;
      component.alreadyResolved.subscribe(() => alreadyResolved++);

      submitFailingWith({
        error: { message: 'Cannot resolve an appeal that is not in PENDING status' },
      });

      expect(alreadyResolved).toBe(1);
    });

    it('also recognises it by the 409 status', () => {
      let alreadyResolved = 0;
      component.alreadyResolved.subscribe(() => alreadyResolved++);

      submitFailingWith({ status: 409, message: 'Conflict' });

      expect(alreadyResolved).toBe(1);
    });

    it('does not tell the page for any other error', () => {
      let alreadyResolved = 0;
      component.alreadyResolved.subscribe(() => alreadyResolved++);

      submitFailingWith({
        error: { message: 'El usuario no tiene permisos de docente asignado.' },
      });

      expect(alreadyResolved).toBe(0);
    });
  });

  describe('backend errors', () => {
    function failWith(message: string): string | null {
      appealsServiceMock.resolveAppeal.mockReturnValue(throwError(() => ({ error: { message } })));
      component.onCommentChange('Devolución pedagógica de prueba con más de 5 caracteres.');
      component.onSubmit();
      return component.errorMessage();
    }

    it('says the appeal was already resolved instead of showing the raw message', () => {
      expect(failWith('Cannot resolve an appeal that is not in PENDING status')).toBe(
        'Esta apelación ya fue resuelta. Actualizá la lista para ver el resultado.',
      );
    });

    it('hides a leaked Java exception behind a plain sentence', () => {
      expect(failWith('java.lang.IllegalStateException: boom')).toBe(
        'No se pudo enviar el dictamen. Probá de nuevo en unos segundos.',
      );
    });

    it('shows a permission message as the backend wrote it', () => {
      expect(failWith('Forbidden: only the assigned teacher can resolve this appeal')).toBe(
        'Forbidden: only the assigned teacher can resolve this appeal',
      );
    });
  });
});
