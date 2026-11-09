import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../core/i18n/i18n-testing';
import {
  CODE_LIFETIME_MINUTES,
  CodeRequestError,
  PrivacyVerificationService,
  type CodeDelivery,
} from '../data-access/privacy-verification.service';
import type { StrongConfirmation } from '../data-access/privacy.models';

import { AaipLegendComponent } from './aaip-legend/aaip-legend.component';
import { DeadlineSemaphoreComponent } from './deadline-semaphore/deadline-semaphore.component';
import { MaskedPersonListComponent } from './masked-person-list/masked-person-list.component';
import { RetentionEntryEditorComponent } from './retention-entry-editor/retention-entry-editor.component';
import { StrongConfirmationDialogComponent } from './strong-confirmation-dialog/strong-confirmation-dialog.component';

const spanish = {
  'privacy.deadline.ok': 'Faltan {{ days }} días',
  'privacy.deadline.warning': 'Vence pronto: {{ days }} días',
  'privacy.deadline.overdue': 'Vencida hace {{ days }} días',
  'privacy.deadline.closed': 'Cerrada',
  'privacy.legend.notRegistered': 'Base no inscripta en el Registro de la AAIP (trámite pendiente)',
  'privacy.legend.registered': 'Inscripta en el Registro de la AAIP, n.º {{ number }}',
  'privacy.legend.registration': 'Inscripción en la AAIP',
  'privacy.legend.title': 'Quién cuida tus datos',
  'privacy.confirm.step1': 'Paso 1 de 2',
  'privacy.confirm.step2': 'Paso 2 de 2',
  'privacy.confirm.sentMail':
    'Te enviamos un código a tu correo {{ mail }}. Vale {{ minutes }} min.',
  'privacy.confirm.sentApp': 'Usá el código que muestra tu app de autenticación.',
  'privacy.confirm.expired': 'El código venció.',
  'privacy.confirm.sendCode': 'Enviar código',
  'privacy.confirm.resend': 'Reenviar código',
  'privacy.confirm.totpRequiredTitle': 'Necesitás la app de autenticación',
  'privacy.confirm.totpRequired': 'El código tiene que salir de tu app.',
  'privacy.confirm.totpRequiredLink': 'Activar en Perfil → Seguridad',
  'privacy.confirm.back': 'Cambiar contraseña',
  'privacy.confirm.password': 'Tu contraseña',
  'privacy.confirm.code': 'Código',
  'privacy.confirm.typeScope': 'Para seguir, escribí: {{ scope }}',
  'privacy.confirm.confirm': 'Confirmar',
  'common.actions.cancel': 'Cancelar',
};

function text(fixture: ComponentFixture<unknown>): string {
  return (fixture.nativeElement as HTMLElement).textContent?.replace(/\s+/g, ' ').trim() ?? '';
}

describe('DeadlineSemaphoreComponent', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideSpanishI18n(spanish)] }));

  function render(inputs: Record<string, unknown>): ComponentFixture<DeadlineSemaphoreComponent> {
    const fixture = TestBed.createComponent(DeadlineSemaphoreComponent);
    for (const [name, value] of Object.entries(inputs)) fixture.componentRef.setInput(name, value);
    fixture.detectChanges();
    return fixture;
  }

  it('says the state in text, with an icon, and not only with color', () => {
    const due = new Date(Date.now() + 2 * 86_400_000).toISOString();
    const fixture = render({ status: 'RECEIVED', dueAt: due });
    expect(text(fixture)).toMatch(/Faltan \d+ días/);
    expect((fixture.nativeElement as HTMLElement).querySelector('generic-icon')).not.toBeNull();
  });

  it('keeps an overdue request overdue until it is closed', () => {
    const past = new Date(Date.now() - 3 * 86_400_000).toISOString();
    expect(text(render({ status: 'IN_REVIEW', dueAt: past, overdue: true }))).toMatch(
      /Vencida hace 3 días/,
    );
    expect(text(render({ status: 'INFORMED', dueAt: past, overdue: true }))).toBe('Cerrada');
  });
});

describe('AaipLegendComponent', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideSpanishI18n(spanish)] }));

  it('says the database is not registered when there is no AAIP number', () => {
    const fixture = TestBed.createComponent(AaipLegendComponent);
    fixture.componentRef.setInput('profile', {
      legalName: 'UTN FRC',
      dataContact: 'datos@frc.utn.edu.ar',
    });
    fixture.detectChanges();
    expect(text(fixture)).toContain(
      'Base no inscripta en el Registro de la AAIP (trámite pendiente)',
    );
    expect(text(fixture)).toContain('datos@frc.utn.edu.ar');
  });

  it('shows the registration number when there is one', () => {
    const fixture = TestBed.createComponent(AaipLegendComponent);
    fixture.componentRef.setInput('profile', {
      legalName: 'UTN FRC',
      aaipRegistration: 'RNBD-123',
    });
    fixture.detectChanges();
    expect(text(fixture)).toContain('n.º RNBD-123');
    expect(text(fixture)).not.toContain('trámite pendiente');
  });

  it('trusts the status of the back end: NOT_REGISTERED wins over a stale number', () => {
    const fixture = TestBed.createComponent(AaipLegendComponent);
    fixture.componentRef.setInput('profile', { aaipRegistration: 'RNBD-123' });
    fixture.componentRef.setInput('status', 'NOT_REGISTERED');
    fixture.detectChanges();
    expect(text(fixture)).toContain('trámite pendiente');
  });
});

describe('MaskedPersonListComponent', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideSpanishI18n(spanish)] }));

  it('shows only a short code of each person, never the whole id', () => {
    const fixture = TestBed.createComponent(MaskedPersonListComponent);
    fixture.componentRef.setInput('ids', ['11111111-2222-3333-4444-abcdef123456']);
    fixture.componentRef.setInput('label', 'Persona');
    fixture.detectChanges();
    expect(text(fixture)).toContain('#123456');
    expect(text(fixture)).not.toContain('11111111');
  });
});

describe('RetentionEntryEditorComponent', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideSpanishI18n(spanish)] }));

  it('locks the immediate deletion of category A and edits the rest', () => {
    const fixture = TestBed.createComponent(RetentionEntryEditorComponent);
    fixture.componentRef.setInput('terms', [
      { dataKey: 'users.profile', category: 'A', termDays: 0 },
      { dataKey: 'community.posts', category: 'B', termDays: 180 },
    ]);
    fixture.componentRef.setInput('floors', [{ category: 'B', minDays: 30, recommendedDays: 180 }]);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    // One editable input: A has none.
    expect(el.querySelectorAll('generic-input').length).toBe(1);
  });

  it('emits the edited terms with the new value', () => {
    const fixture = TestBed.createComponent(RetentionEntryEditorComponent);
    fixture.componentRef.setInput('terms', [
      { dataKey: 'community.posts', category: 'B', termDays: 180 },
    ]);
    let emitted: readonly { termDays?: number | null }[] = [];
    fixture.componentInstance.termsChange.subscribe(value => (emitted = value));
    fixture.detectChanges();
    (fixture.componentInstance as unknown as { change(term: unknown, raw: string): void }).change(
      { dataKey: 'community.posts' },
      '90',
    );
    expect(emitted[0].termDays).toBe(90);
  });
});

describe('StrongConfirmationDialogComponent', () => {
  let request: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    request = vi.fn(() => of({ method: 'EMAIL', maskedEmail: 'a***@utn.edu.ar' } as CodeDelivery));
    TestBed.configureTestingModule({
      providers: [
        provideSpanishI18n(spanish),
        provideRouter([]),
        { provide: PrivacyVerificationService, useValue: { request } },
      ],
    });
  });

  function open(
    inputs: Record<string, unknown> = {},
  ): ComponentFixture<StrongConfirmationDialogComponent> {
    const fixture = TestBed.createComponent(StrongConfirmationDialogComponent);
    fixture.componentRef.setInput('title', 'Confirmá');
    fixture.componentRef.setInput('open', true);
    for (const [name, value] of Object.entries(inputs)) fixture.componentRef.setInput(name, value);
    fixture.detectChanges();
    return fixture;
  }
  interface Internals {
    step(): string;
    password: { set(value: string): void };
    code: { set(value: string): void };
    typed: { set(value: string): void };
    sendError(): string;
    expired(): boolean;
    ready(): boolean;
    sendCode(): void;
    back(): void;
    submit(): void;
  }
  const internals = (fixture: ComponentFixture<StrongConfirmationDialogComponent>): Internals =>
    fixture.componentInstance as unknown as Internals;

  /** Step 1 done: the password was typed and the code asked for. */
  function atCodeStep(inputs: Record<string, unknown> = {}): {
    fixture: ComponentFixture<StrongConfirmationDialogComponent>;
    dialog: Internals;
  } {
    const fixture = open(inputs);
    const dialog = internals(fixture);
    dialog.password.set('secret');
    dialog.sendCode();
    fixture.detectChanges();
    return { fixture, dialog };
  }

  it('starts at the password and sends nothing until the code is asked for', () => {
    const fixture = open();
    const dialog = internals(fixture);
    expect(dialog.step()).toBe('password');
    dialog.sendCode();
    expect(request).not.toHaveBeenCalled();
    dialog.password.set('secret');
    dialog.code.set('123456');
    expect(dialog.ready()).toBe(false);
  });

  it('mails the code and tells the person where it went (e-mail path)', () => {
    const { fixture, dialog } = atCodeStep();
    expect(request).toHaveBeenCalledWith('secret');
    expect(dialog.step()).toBe('code');
    expect(text(fixture)).toContain('Te enviamos un código a tu correo a***@utn.edu.ar');
    expect(text(fixture)).toContain('Reenviar código');
  });

  it('tells a person with an authenticator app to use it and offers no resend (TOTP path)', () => {
    request.mockReturnValue(of({ method: 'TOTP', maskedEmail: null } as CodeDelivery));
    const { fixture, dialog } = atCodeStep();
    expect(dialog.step()).toBe('code');
    expect(text(fixture)).toContain('Usá el código que muestra tu app de autenticación');
    expect(text(fixture)).not.toContain('Reenviar código');
  });

  it('tells a resolver without the authenticator app to turn it on, before asking for a code', () => {
    const { fixture, dialog } = atCodeStep({ requiresTotp: true });
    expect(text(fixture)).toContain('Necesitás la app de autenticación');
    expect(text(fixture)).toContain('Activar en Perfil → Seguridad');
    expect(text(fixture)).not.toContain('Reenviar código');
    dialog.code.set('123456');
    expect(dialog.ready()).toBe(false);
  });

  it('shows the way to turn the app on when the back end refuses for lack of it', () => {
    const { fixture } = atCodeStep();
    fixture.componentRef.setInput('totpMissing', true);
    fixture.componentRef.setInput(
      'error',
      'Para resolver pedidos necesitás la verificación en dos pasos.',
    );
    fixture.detectChanges();
    expect(text(fixture)).toContain('Activar en Perfil → Seguridad');
    expect(text(fixture)).not.toContain('Para resolver pedidos necesitás la verificación');
  });

  it('lets a resolver with the authenticator app go on', () => {
    request.mockReturnValue(of({ method: 'TOTP', maskedEmail: null } as CodeDelivery));
    const { dialog } = atCodeStep({ requiresTotp: true });
    dialog.code.set('123456');
    expect(dialog.ready()).toBe(true);
  });

  it('needs a full 6-digit code before it can send', () => {
    const { dialog } = atCodeStep();
    expect(dialog.ready()).toBe(false);
    dialog.code.set('12345');
    expect(dialog.ready()).toBe(false);
    dialog.code.set('123456');
    expect(dialog.ready()).toBe(true);
  });

  it('also needs the typed scope for an irreversible action, and sends it', () => {
    const { fixture, dialog } = atCodeStep({ scopeToType: 'DR-2026-000101' });
    const sent: StrongConfirmation[] = [];
    fixture.componentInstance.confirmed.subscribe(value => sent.push(value));
    dialog.code.set('123456');
    expect(dialog.ready()).toBe(false);
    dialog.typed.set('DR-2026-000100');
    expect(dialog.ready()).toBe(false);
    dialog.typed.set(' DR-2026-000101 ');
    expect(dialog.ready()).toBe(true);
    dialog.submit();
    expect(sent).toEqual([
      { password: 'secret', twoFactorCode: '123456', typedScope: 'DR-2026-000101' },
    ]);
  });

  it('asks for a fresh code after sending, because a code works once', () => {
    const { dialog } = atCodeStep();
    dialog.code.set('123456');
    dialog.submit();
    expect(dialog.ready()).toBe(false);
  });

  it('sends the code again with the same password', () => {
    const { dialog } = atCodeStep();
    dialog.code.set('123456');
    dialog.sendCode();
    expect(request).toHaveBeenCalledTimes(2);
    expect(request).toHaveBeenLastCalledWith('secret');
    expect(dialog.ready()).toBe(false);
  });

  it('stays at the password and says why when the code cannot be asked for', () => {
    for (const reason of ['wrongPassword', 'tooManyAttempts', 'notSent', 'generic'] as const) {
      request.mockReturnValue(throwError(() => new CodeRequestError(reason)));
      const fixture = open();
      const dialog = internals(fixture);
      dialog.password.set('bad');
      dialog.sendCode();
      expect(dialog.step()).toBe('password');
      expect(dialog.sendError()).toBe('privacy.confirm.errors.' + reason);
    }
  });

  it('treats an unknown failure as a generic one', () => {
    request.mockReturnValue(throwError(() => new Error('boom')));
    const fixture = open();
    const dialog = internals(fixture);
    dialog.password.set('secret');
    dialog.sendCode();
    expect(dialog.sendError()).toBe('privacy.confirm.errors.generic');
  });

  it('lets the person go back to correct the password', () => {
    const { dialog } = atCodeStep();
    dialog.back();
    expect(dialog.step()).toBe('password');
    expect(dialog.ready()).toBe(false);
  });

  it('refuses a code that is older than 5 minutes', () => {
    vi.useFakeTimers();
    try {
      const { fixture, dialog } = atCodeStep();
      dialog.code.set('123456');
      expect(dialog.ready()).toBe(true);
      vi.advanceTimersByTime((CODE_LIFETIME_MINUTES * 60 + 10) * 1000);
      fixture.detectChanges();
      expect(dialog.expired()).toBe(true);
      expect(dialog.ready()).toBe(false);
      expect(text(fixture)).toContain('El código venció');
    } finally {
      vi.useRealTimers();
    }
  });

  it('forgets the password and the code when it closes, and opens again at the password', () => {
    const { fixture, dialog } = atCodeStep();
    dialog.code.set('123456');
    fixture.componentRef.setInput('open', false);
    fixture.detectChanges();
    fixture.componentRef.setInput('open', true);
    fixture.detectChanges();
    expect(dialog.step()).toBe('password');
    expect(dialog.ready()).toBe(false);
  });

  it('does not send while a request is in flight', () => {
    const { fixture, dialog } = atCodeStep({ busy: true });
    const sent: StrongConfirmation[] = [];
    fixture.componentInstance.confirmed.subscribe(value => sent.push(value));
    dialog.code.set('123456');
    dialog.submit();
    expect(sent).toEqual([]);
  });
});
