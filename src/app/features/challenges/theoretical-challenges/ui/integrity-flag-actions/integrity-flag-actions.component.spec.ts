import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';
import { IntegrityResolution } from '../../data-access/integrity-resolution.models';
import { IntegrityResolutionService } from '../../data-access/integrity-resolution.service';

import { IntegrityFlagActionsComponent } from './integrity-flag-actions.component';

describe('IntegrityFlagActionsComponent (HU116)', () => {
  let fixture: ComponentFixture<IntegrityFlagActionsComponent>;
  let resolve: ReturnType<typeof vi.fn>;
  let resolved: IntegrityResolution[];

  const RESOLUTION: IntegrityResolution = {
    flagId: 'flag-9',
    status: 'CONFIRMED',
    gradeBefore: 80,
    gradeAfter: 60,
    resolvedFlags: ['flag-9'],
  };
  const REASON = 'El alumno pegó el enunciado completo';

  const render = (status: 'OPEN' | 'CONFIRMED' = 'OPEN'): HTMLElement => {
    fixture = TestBed.createComponent(IntegrityFlagActionsComponent);
    fixture.componentRef.setInput('evaluationId', 'eval-1');
    fixture.componentRef.setInput('flag', { flagId: 'flag-9', status });
    resolved = [];
    fixture.componentInstance.resolved.subscribe(resolution => resolved.push(resolution));
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  };

  const buttonWith = (host: HTMLElement, text: string): HTMLButtonElement =>
    Array.from(host.querySelectorAll('button')).find(candidate =>
      candidate.textContent?.trim().includes(text),
    )!;

  const dialog = (host: HTMLElement): HTMLElement | null =>
    host.querySelector('[role="alertdialog"]');

  // Two renders: the modal closes on confirm, and a refused annulment reopens it after the next render.
  const confirmDialog = (host: HTMLElement): void => {
    buttonWith(dialog(host)!, 'Confirmar').click();
    fixture.detectChanges();
    fixture.detectChanges();
  };

  beforeEach(() => {
    resolve = vi.fn().mockReturnValue(of(RESOLUTION));
    TestBed.configureTestingModule({
      providers: [
        provideSpanishI18n(),
        { provide: IntegrityResolutionService, useValue: { resolve } },
      ],
    });
  });

  it('offers the three decisions in a labelled group while the alert is open', () => {
    const host = render();

    const group = host.querySelector('[role="group"]')!;
    expect(group.getAttribute('aria-label')).toBe('Resolver la alerta de integridad');
    expect(buttonWith(host, 'Descartar')).toBeTruthy();
    expect(buttonWith(host, 'Anular pregunta')).toBeTruthy();
    expect(buttonWith(host, 'Anular intento')).toBeTruthy();
  });

  it('shows no decision once the alert is already resolved (HU116, 409 avoided in the UI)', () => {
    const host = render('CONFIRMED');

    expect(host.querySelector('button')).toBeNull();
    expect(host.textContent).toContain('Esta alerta ya fue resuelta.');
  });

  it('dismissing confirms first and sends only the decision when no reason is typed', () => {
    const host = render();

    buttonWith(host, 'Descartar').click();
    fixture.detectChanges();
    expect(dialog(host)?.textContent).toContain('¿Descartar esta alerta?');
    expect(dialog(host)?.textContent).toContain('La nota no cambia.');
    confirmDialog(host);

    expect(resolve).toHaveBeenCalledWith('eval-1', 'flag-9', { action: 'DISMISS' });
    expect(resolved).toEqual([RESOLUTION]);
  });

  it('annulling asks for a reason and does not send anything without one (HU116 400 avoided)', () => {
    const host = render();

    buttonWith(host, 'Anular pregunta').click();
    fixture.detectChanges();
    expect(dialog(host)?.textContent).toContain('¿Anular la pregunta?');
    confirmDialog(host);

    expect(resolve).not.toHaveBeenCalled();
    expect(dialog(host)?.textContent).toContain(
      'Para anular, escribí un motivo de al menos 10 caracteres.',
    );
  });

  it('annulling a short reason is refused, as the back does with fewer than 10 characters', () => {
    const host = render();
    buttonWith(host, 'Anular intento').click();
    fixture.detectChanges();
    fixture.componentInstance.reason.set('   corto   ');

    confirmDialog(host);

    expect(resolve).not.toHaveBeenCalled();
  });

  it('annulling a question sends the trimmed reason and emits the new grades', () => {
    const host = render();
    buttonWith(host, 'Anular pregunta').click();
    fixture.detectChanges();
    fixture.componentInstance.reason.set(`   ${REASON}   `);

    confirmDialog(host);

    expect(resolve).toHaveBeenCalledWith('eval-1', 'flag-9', {
      action: 'ANNUL_ITEM',
      reason: REASON,
    });
    expect(resolved).toEqual([RESOLUTION]);
    expect(host.querySelector('.integrity-failure')).toBeNull();
  });

  it('annulling the whole attempt sends ANNUL_ATTEMPT with the reason', () => {
    const host = render();
    buttonWith(host, 'Anular intento').click();
    fixture.detectChanges();
    fixture.componentInstance.reason.set(REASON);

    confirmDialog(host);

    expect(resolve).toHaveBeenCalledWith('eval-1', 'flag-9', {
      action: 'ANNUL_ATTEMPT',
      reason: REASON,
    });
  });

  it('cancelling the dialog sends nothing and keeps the decisions', () => {
    const host = render();
    buttonWith(host, 'Anular pregunta').click();
    fixture.detectChanges();

    buttonWith(dialog(host)!, 'Cancelar').click();
    fixture.detectChanges();

    expect(resolve).not.toHaveBeenCalled();
    expect(buttonWith(host, 'Descartar')).toBeTruthy();
  });

  it('a 409 from the back explains the conflict and keeps nothing half-resolved', () => {
    resolve.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 409 })));
    const host = render();
    buttonWith(host, 'Descartar').click();
    fixture.detectChanges();
    confirmDialog(host);

    expect(host.querySelector('.integrity-failure')?.textContent).toContain(
      'La alerta no se puede resolver en este estado.',
    );
    expect(resolved).toEqual([]);
  });

  it('a 404 says the alert is not found and a 403 says the professor may not resolve it', () => {
    resolve.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 404 })));
    const host = render();
    buttonWith(host, 'Descartar').click();
    fixture.detectChanges();
    confirmDialog(host);
    expect(host.querySelector('.integrity-failure')?.textContent).toContain(
      'No encontramos la alerta.',
    );

    resolve.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 403 })));
    buttonWith(host, 'Descartar').click();
    fixture.detectChanges();
    confirmDialog(host);
    expect(host.querySelector('.integrity-failure')?.textContent).toContain(
      'No tenés permiso para resolver esta alerta.',
    );
  });
});
