import { OutputEmitterRef, WritableSignal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { beforeEach, describe, expect, it } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { CreateAgentTokenRequest } from '../../data-access/agent-access.models';
import { AgentTokenDialogComponent } from './agent-token-dialog.component';

/** Protected members of the dialog the tests read and drive. */
interface DialogInternals {
  scopes: readonly string[];
  name: WritableSignal<string>;
  password: WritableSignal<string>;
  code: WritableSignal<string>;
  clientId: WritableSignal<string>;
  expiresInDays: WritableSignal<string>;
  saved: WritableSignal<boolean>;
  submitted: OutputEmitterRef<CreateAgentTokenRequest>;
  canSubmit(): boolean;
  dismissable(): boolean;
  toggle(scope: string, on: boolean): void;
  updateCode(value: string): void;
  submit(): void;
}

describe('AgentTokenDialogComponent', () => {
  let fixture: ComponentFixture<AgentTokenDialogComponent>;
  let dialog: DialogInternals;
  let submitted: CreateAgentTokenRequest[];

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [AgentTokenDialogComponent],
      providers: [provideSpanishI18n()],
    });
    fixture = TestBed.createComponent(AgentTokenDialogComponent);
    fixture.componentRef.setInput('open', true);
    dialog = fixture.componentInstance as unknown as DialogInternals;
    submitted = [];
    dialog.submitted.subscribe((request: CreateAgentTokenRequest) => submitted.push(request));
    fixture.detectChanges();
  });

  function fill(): void {
    dialog.name.set(' Laptop ');
    dialog.password.set('pw');
  }

  it('offers only read and draft scopes, never rubric write', () => {
    expect(dialog.scopes).toEqual(['agent.read', 'agent.draft']);
  });

  it('needs a name, a password and a scope before it can submit', () => {
    fixture.componentRef.setInput('totpActive', false);
    expect(dialog.canSubmit()).toBe(false);
    fill();
    expect(dialog.canSubmit()).toBe(true);
    dialog.toggle('agent.read', false);
    expect(dialog.canSubmit()).toBe(false);
  });

  it('rejects a lifetime out of range and a malformed client id', () => {
    fixture.componentRef.setInput('totpActive', false);
    fill();
    dialog.expiresInDays.set('91');
    expect(dialog.canSubmit()).toBe(false);
    dialog.expiresInDays.set('0');
    expect(dialog.canSubmit()).toBe(false);
    dialog.expiresInDays.set('30');
    dialog.clientId.set('Bad Client');
    expect(dialog.canSubmit()).toBe(false);
  });

  it('requires the code when the account has TOTP and sends it tidy', () => {
    fixture.componentRef.setInput('totpActive', true);
    fill();
    expect(dialog.canSubmit()).toBe(false);
    dialog.updateCode(' 123 456 ');
    dialog.submit();
    expect(submitted).toEqual([
      {
        name: 'Laptop',
        clientId: 'claude-code',
        scopes: ['agent.read'],
        expiresInDays: 30,
        currentPassword: 'pw',
        code: '123456',
      },
    ]);
  });

  it('hides the code and sends none when the account has no TOTP', () => {
    fixture.componentRef.setInput('totpActive', false);
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).textContent).not.toContain(
      'Código de verificación',
    );
    fill();
    dialog.code.set('999999');
    dialog.submit();
    expect(submitted[0]).not.toHaveProperty('code');
  });

  it('shows the token once with a warning and cannot close until it is saved', () => {
    fixture.componentRef.setInput('created', {
      id: 'p',
      token: 'tpi_agent_SECRET',
      clientId: 'claude-code',
      name: 'Laptop',
      scopes: ['agent.read'],
      createdAt: 'a',
      expiresAt: 'b',
    });
    fixture.detectChanges();
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('tpi_agent_SECRET');
    expect(text).toContain('No se vuelve a mostrar');
    expect(dialog.dismissable()).toBe(false);
    dialog.saved.set(true);
    expect(dialog.dismissable()).toBe(true);
  });

  it('drops the typed password once the token is created', () => {
    fill();
    fixture.componentRef.setInput('created', {
      id: 'p',
      token: 't',
      clientId: 'c',
      name: 'n',
      scopes: [],
      createdAt: 'a',
      expiresAt: 'b',
    });
    fixture.detectChanges();
    expect(dialog.password()).toBe('');
  });
});
