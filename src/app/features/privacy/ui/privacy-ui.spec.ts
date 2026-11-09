import { ComponentFixture, TestBed } from '@angular/core/testing';

import { beforeEach, describe, expect, it } from 'vitest';

import { provideSpanishI18n } from '../../../core/i18n/i18n-testing';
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
  'privacy.legend.registration': 'Inscripción en la AAIP',
  'privacy.legend.title': 'Quién cuida tus datos',
  'privacy.confirm.subtitle': 'Confirmá que sos vos',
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
    expect(text(fixture)).toContain('RNBD-123');
    expect(text(fixture)).not.toContain('trámite pendiente');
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
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideSpanishI18n(spanish)] }));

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
    password: { set(value: string): void };
    code: { set(value: string): void };
    typed: { set(value: string): void };
    ready(): boolean;
    submit(): void;
  }
  const internals = (fixture: ComponentFixture<StrongConfirmationDialogComponent>): Internals =>
    fixture.componentInstance as unknown as Internals;

  it('needs the password and a full 6-digit code before it can send', () => {
    const fixture = open();
    const dialog = internals(fixture);
    expect(dialog.ready()).toBe(false);
    dialog.password.set('secret');
    expect(dialog.ready()).toBe(false);
    dialog.code.set('12345');
    expect(dialog.ready()).toBe(false);
    dialog.code.set('123456');
    expect(dialog.ready()).toBe(true);
  });

  it('also needs the typed scope for an irreversible action, and sends it', () => {
    const fixture = open({ scopeToType: 'DR-2026-000101' });
    const dialog = internals(fixture);
    const sent: StrongConfirmation[] = [];
    fixture.componentInstance.confirmed.subscribe(value => sent.push(value));
    dialog.password.set('secret');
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
    const fixture = open();
    const dialog = internals(fixture);
    dialog.password.set('secret');
    dialog.code.set('123456');
    dialog.submit();
    expect(dialog.ready()).toBe(false);
  });

  it('forgets the password and the code when it closes', () => {
    const fixture = open();
    const dialog = internals(fixture);
    dialog.password.set('secret');
    dialog.code.set('123456');
    fixture.componentRef.setInput('open', false);
    fixture.detectChanges();
    expect(dialog.ready()).toBe(false);
    fixture.componentRef.setInput('open', true);
    fixture.detectChanges();
    expect(dialog.ready()).toBe(false);
  });

  it('does not send while a request is in flight', () => {
    const fixture = open({ busy: true });
    const dialog = internals(fixture);
    const sent: StrongConfirmation[] = [];
    fixture.componentInstance.confirmed.subscribe(value => sent.push(value));
    dialog.password.set('secret');
    dialog.code.set('123456');
    dialog.submit();
    expect(sent).toEqual([]);
  });
});
