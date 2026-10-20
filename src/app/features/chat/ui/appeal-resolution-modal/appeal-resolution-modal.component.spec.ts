import '@angular/compiler';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AppealsService } from '../../data-access/appeals.service';
import type { AppealQueueItem, AppealResolutionResult } from '../../data-access/appeals.models';
import { AppealResolutionModalComponent } from './appeal-resolution-modal.component';

describe('AppealResolutionModalComponent', () => {
  let fixture: ComponentFixture<AppealResolutionModalComponent>;
  let component: AppealResolutionModalComponent;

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

  beforeEach(async () => {
    appealsServiceMock.resolveAppeal.mockReset();

    await TestBed.configureTestingModule({
      imports: [AppealResolutionModalComponent],
      providers: [{ provide: AppealsService, useValue: appealsServiceMock }],
    }).compileComponents();

    fixture = TestBed.createComponent(AppealResolutionModalComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('open', true);
    fixture.componentRef.setInput('appeal', mockAppeal);
    fixture.componentRef.setInput('action', 'ACCEPTED');
    fixture.detectChanges();
  });

  it('renders student details and blocked message context when open', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('Sofia Gómez');
    expect(compiled.textContent).not.toContain('54321');
    expect(compiled.textContent).toContain('Mensaje bloqueado de prueba');
  });

  it('computes dynamic texts and variant for ACCEPTED action', () => {
    expect(component.modalTitle()).toBe('Aprobar mensaje y publicar en sala');
    expect(component.modalSubtitle()).toContain('El mensaje será habilitado en la sala');
    expect(component.confirmButtonLabel()).toBe('Confirmar y Habilitar en Sala');
    expect(component.confirmButtonVariant()).toBe('success');
  });

  it('computes dynamic texts and variant for REJECTED action', () => {
    fixture.componentRef.setInput('action', 'REJECTED');
    fixture.detectChanges();

    expect(component.modalTitle()).toBe('Ratificar bloqueo del mensaje');
    expect(component.modalSubtitle()).toContain('El mensaje permanecerá bloqueado');
    expect(component.confirmButtonLabel()).toBe('Confirmar y Mantener Bloqueo');
    expect(component.confirmButtonVariant()).toBe('danger');
  });

  it('enforces BR-01 character validation: disables submit when comment < 5 chars', () => {
    // Initial state: empty comment
    expect(component.isCommentLengthValid()).toBe(false);
    expect(component.isFormValid()).toBe(false);

    // Typing less than 5 characters
    component.comment.set('Hola');
    fixture.detectChanges();

    expect(component.trimmedLength()).toBe(4);
    expect(component.isCommentLengthValid()).toBe(false);
    expect(component.hasValidationError()).toBe(true);
    expect(component.validationErrorMessage()).toBe(
      'El comentario debe contener al menos 5 caracteres.',
    );
    expect(component.isFormValid()).toBe(false);
  });

  it('enforces BR-01 character validation: ignores leading and trailing whitespace', () => {
    component.comment.set('   ab   ');
    fixture.detectChanges();

    expect(component.trimmedLength()).toBe(2);
    expect(component.isCommentLengthValid()).toBe(false);
    expect(component.isFormValid()).toBe(false);
  });

  it('enforces BR-01 character validation: enables submit between 5 and 500 characters', () => {
    component.comment.set('Explicación pedagógica fundada para el caso.');
    fixture.detectChanges();

    expect(component.trimmedLength()).toBe(44);
    expect(component.isCommentLengthValid()).toBe(true);
    expect(component.hasValidationError()).toBe(false);
    expect(component.isFormValid()).toBe(true);
  });

  it('enforces BR-01 character validation: disables submit if comment exceeds 500 characters', () => {
    const longComment = 'a'.repeat(501);
    component.comment.set(longComment);
    fixture.detectChanges();

    expect(component.trimmedLength()).toBe(501);
    expect(component.isCommentLengthValid()).toBe(false);
    expect(component.isFormValid()).toBe(false);
  });

  it('closes modal and emits cancelled when onCancel is invoked', () => {
    let cancelledEmitted = false;
    component.cancelled.subscribe(() => {
      cancelledEmitted = true;
    });

    component.comment.set('Algún comentario');
    component.onCancel();

    expect(component.open()).toBe(false);
    expect(component.comment()).toBe('');
    expect(cancelledEmitted).toBe(true);
  });

  it('submits resolution request successfully and emits resolved', () => {
    const mockResult: AppealResolutionResult = {
      appealId: 'app-123',
      status: 'ACCEPTED',
      resolvedAt: '2026-10-09T20:00:00Z',
      resolutionComment: 'Se acepta el descargo del estudiante por contexto válido.',
    };
    appealsServiceMock.resolveAppeal.mockReturnValue(of(mockResult));

    let resolvedResult: AppealResolutionResult | undefined;
    component.resolved.subscribe(res => {
      resolvedResult = res;
    });

    component.comment.set('Se acepta el descargo del estudiante por contexto válido.');
    component.onSubmit();

    expect(appealsServiceMock.resolveAppeal).toHaveBeenCalledWith('app-123', {
      resolutionStatus: 'ACCEPTED',
      resolutionComment: 'Se acepta el descargo del estudiante por contexto válido.',
    });
    expect(resolvedResult).toEqual(mockResult);
    expect(component.open()).toBe(false);
    expect(component.comment()).toBe('');
  });

  it('displays error message and keeps modal open when API fails', () => {
    appealsServiceMock.resolveAppeal.mockReturnValue(
      throwError(() => ({
        error: { message: 'El usuario no tiene permisos de docente asignado.' },
      })),
    );

    component.comment.set('Devolución pedagógica de prueba con más de 5 caracteres.');
    component.onSubmit();

    expect(component.isSubmitting()).toBe(false);
    expect(component.errorMessage()).toBe('El usuario no tiene permisos de docente asignado.');
    expect(component.open()).toBe(true);

    const compiled = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    expect(compiled.textContent).toContain('El usuario no tiene permisos de docente asignado.');
  });

  describe('backend errors', () => {
    function failWith(message: string): string | null {
      appealsServiceMock.resolveAppeal.mockReturnValue(throwError(() => ({ error: { message } })));
      component.comment.set('Devolución pedagógica de prueba con más de 5 caracteres.');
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

    it('shows a permission message in English as the backend wrote it', () => {
      expect(failWith('Forbidden: only the assigned teacher can resolve this appeal')).toBe(
        'Forbidden: only the assigned teacher can resolve this appeal',
      );
    });
  });
});
