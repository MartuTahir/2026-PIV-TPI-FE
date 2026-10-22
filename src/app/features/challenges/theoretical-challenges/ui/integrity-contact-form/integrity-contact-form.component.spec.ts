import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Subject, of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';
import { IntegrityContactFlag } from '../../data-access/integrity-contact.models';
import { IntegrityContactService } from '../../data-access/integrity-contact.service';
import { IntegrityContactFormComponent } from './integrity-contact-form.component';

describe('IntegrityContactFormComponent (HU117)', () => {
  let fixture: ComponentFixture<IntegrityContactFormComponent>;
  const contact = vi.fn();

  const OPEN_FLAG: IntegrityContactFlag = { flagId: 'flag-9', status: 'OPEN' };

  const render = (flag: IntegrityContactFlag = OPEN_FLAG): HTMLElement => {
    fixture = TestBed.createComponent(IntegrityContactFormComponent);
    fixture.componentRef.setInput('evaluationId', 'eval-1');
    fixture.componentRef.setInput('flag', flag);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  };

  const sendButton = (host: HTMLElement): HTMLButtonElement =>
    Array.from(host.querySelectorAll('button')).find(candidate =>
      candidate.textContent?.includes('Contactar al alumno'),
    )!;

  const type = (host: HTMLElement, text: string): void => {
    const textarea = host.querySelector('textarea')!;
    textarea.value = text;
    textarea.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  };

  beforeEach(() => {
    contact.mockReset();
    TestBed.configureTestingModule({
      providers: [
        provideSpanishI18n(),
        { provide: IntegrityContactService, useValue: { contact } },
      ],
    });
  });

  it('caps the message at 500 characters and keeps the button off while it is blank', () => {
    const host = render();

    expect(host.querySelector('textarea')!.maxLength).toBe(500);
    expect(sendButton(host).disabled).toBe(true);

    type(host, '   ');
    expect(sendButton(host).disabled).toBe(true);

    type(host, 'Pasá por mi consulta.');
    expect(sendButton(host).disabled).toBe(false);
  });

  it('sends the trimmed message for this alert, emits the acknowledgement and says the notification left', () => {
    const acknowledgement = { contactId: 'c-1', flagStatus: 'CONTACTED' as const, notified: true };
    contact.mockReturnValue(of(acknowledgement));
    const host = render();
    const emitted: unknown[] = [];
    fixture.componentInstance.contacted.subscribe(value => emitted.push(value));

    type(host, '  Pasá por mi consulta.  ');
    sendButton(host).click();
    fixture.detectChanges();

    expect(contact).toHaveBeenCalledWith('eval-1', 'flag-9', 'Pasá por mi consulta.');
    expect(emitted).toEqual([acknowledgement]);
    expect(host.textContent).toContain('El alumno recibió la notificación con tu mensaje.');
    expect(host.querySelector('textarea')!.value).toBe('');
    expect(host.querySelector('.contact-history-item')?.textContent).toContain(
      'Pasá por mi consulta.',
    );
  });

  it('says the contact was recorded without a notification when notified is false, in words and not color', () => {
    contact.mockReturnValue(of({ contactId: 'c-2', flagStatus: 'CONTACTED', notified: false }));
    const host = render();

    type(host, 'Hola');
    sendButton(host).click();
    fixture.detectChanges();

    expect(host.textContent).toContain(
      'El contacto quedó guardado, pero la notificación no salió.',
    );
    expect(host.textContent).not.toContain('El alumno recibió la notificación');
    expect(host.querySelector('.contact-history-state')?.textContent).toContain(
      'Registrado, sin notificación',
    );
  });

  it('keeps the message and shows the failure when the back is unreachable', () => {
    contact.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 503 })));
    const host = render();

    type(host, 'Hola');
    sendButton(host).click();
    fixture.detectChanges();

    expect(host.querySelector('textarea')!.value).toBe('Hola');
    expect(host.textContent).toContain('Revisá tu conexión e intentá de nuevo.');
  });

  it('closes the form when the back answers 409, because the alert was resolved meanwhile', () => {
    contact.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 409 })));
    const host = render();

    type(host, 'Hola');
    sendButton(host).click();
    fixture.detectChanges();

    expect(host.querySelector('textarea')).toBeNull();
    expect(host.textContent).toContain('Esta alerta ya fue descartada o confirmada');
  });

  it('takes no contacts for an alert that is already dismissed or confirmed (409 on the first screen)', () => {
    const host = render({ flagId: 'flag-9', status: 'DISMISSED' });

    expect(host.querySelector('textarea')).toBeNull();
    expect(host.querySelector('button')).toBeNull();
    expect(host.textContent).toContain('Esta alerta ya fue descartada o confirmada');
  });

  it('locks the form while the request is in flight', () => {
    const pending = new Subject<{
      contactId: string;
      flagStatus: 'CONTACTED';
      notified: boolean;
    }>();
    contact.mockReturnValue(pending);
    const host = render();

    type(host, 'Hola');
    sendButton(host).click();
    fixture.detectChanges();

    expect(sendButton(host).disabled).toBe(true);
    expect(host.querySelector('textarea')!.disabled).toBe(true);

    pending.next({ contactId: 'c-3', flagStatus: 'CONTACTED', notified: true });
    pending.complete();
    fixture.detectChanges();
    expect(host.querySelector('textarea')!.disabled).toBe(false);
  });
});
