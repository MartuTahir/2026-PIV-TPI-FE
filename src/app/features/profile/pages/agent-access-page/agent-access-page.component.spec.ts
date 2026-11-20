import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Observable, of, throwError } from 'rxjs';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { ApiError, ProblemDetails } from '../../../../core/models/problem-details.model';
import { ToastService } from '../../../../core/services/toast.service';
import {
  AgentToken,
  CreateAgentTokenRequest,
  CreatedAgentToken,
} from '../../data-access/agent-access.models';
import { AgentAccessService } from '../../data-access/agent-access.service';
import { TotpApi } from '../../data-access/totp.api';
import { AgentAccessPageComponent } from './agent-access-page.component';

const TOKENS: AgentToken[] = [
  {
    id: 'pat-active',
    clientId: 'claude-code',
    name: 'Laptop',
    scopes: ['agent.read'],
    tokenHint: 'a1b2',
    createdAt: '2026-11-18T12:00:00Z',
    lastUsedAt: null,
    expiresAt: '2026-12-18T12:00:00Z',
    revokedAt: null,
    status: 'ACTIVE',
  },
  {
    id: 'pat-revoked',
    clientId: 'codex',
    name: 'Old',
    scopes: ['agent.read', 'agent.draft'],
    tokenHint: 'c3d4',
    createdAt: '2026-10-01T12:00:00Z',
    lastUsedAt: '2026-10-02T12:00:00Z',
    expiresAt: '2026-12-01T12:00:00Z',
    revokedAt: '2026-10-03T12:00:00Z',
    status: 'REVOKED',
  },
];

const REQUEST: CreateAgentTokenRequest = {
  name: 'Laptop',
  clientId: 'claude-code',
  scopes: ['agent.read'],
  expiresInDays: 30,
  currentPassword: 'pw',
};

const CREATED: CreatedAgentToken = {
  id: 'pat-new',
  token: 'tpi_agent_SECRET',
  clientId: 'claude-code',
  name: 'Laptop',
  scopes: ['agent.read'],
  createdAt: '2026-11-18T12:00:00Z',
  expiresAt: '2026-12-18T12:00:00Z',
};

/** Protected members of the page the tests read and drive. */
interface PageInternals {
  totpActive(): boolean | null;
  openCreate(): void;
  create(request: CreateAgentTokenRequest): void;
  closeDialog(): void;
  created(): CreatedAgentToken | null;
  dialogOpen(): boolean;
  createError(): string | null;
  creating(): boolean;
  askRevoke(id: unknown): void;
  confirmRevoke(): void;
  revokeOpen(): boolean;
}

function problem(slug: string, status = 400): ApiError {
  const body = { type: `https://tpi.utn.frc/errors/${slug}`, status } as ProblemDetails;
  return new ApiError(body, null);
}

describe('AgentAccessPageComponent', () => {
  let fixture: ComponentFixture<AgentAccessPageComponent>;
  let host: HTMLElement;
  let page: PageInternals;
  let create: ReturnType<typeof vi.fn>;
  let revoke: ReturnType<typeof vi.fn>;
  let reload: ReturnType<typeof vi.fn>;
  let toast: { success: ReturnType<typeof vi.fn>; error: ReturnType<typeof vi.fn> };
  let tokens: ReturnType<typeof signal<AgentToken[]>>;
  let totpEnabled: ReturnType<typeof signal<boolean>>;

  beforeEach(() => {
    create = vi.fn((): Observable<CreatedAgentToken> => of(CREATED));
    revoke = vi.fn((): Observable<void> => of(undefined));
    reload = vi.fn();
    toast = { success: vi.fn(), error: vi.fn() };
    tokens = signal(TOKENS);
    totpEnabled = signal(true);
    const resource = (value: () => unknown): object => ({
      value,
      isLoading: signal(false),
      hasValue: signal(true),
      error: signal(null),
      status: signal('resolved'),
      reload,
    });

    TestBed.configureTestingModule({
      imports: [AgentAccessPageComponent],
      providers: [
        provideRouter([]),
        provideSpanishI18n(),
        {
          provide: AgentAccessService,
          useValue: { tokensResource: (): object => resource(tokens), create, revoke },
        },
        {
          provide: TotpApi,
          useValue: { statusResource: (): object => resource(() => ({ enabled: totpEnabled() })) },
        },
        { provide: ToastService, useValue: toast },
      ],
    });
    fixture = TestBed.createComponent(AgentAccessPageComponent);
    host = fixture.nativeElement as HTMLElement;
    page = fixture.componentInstance as unknown as PageInternals;
    fixture.detectChanges();
  });

  it('lists the tokens with their status, last use and no secret', () => {
    expect(host.textContent).toContain('Laptop');
    expect(host.textContent).toContain('Activo');
    expect(host.textContent).toContain('Revocado');
    expect(host.textContent).toContain('Sin uso');
    expect(host.textContent).not.toContain('tpi_agent_');
  });

  it('shows the name with a middle dot and an ellipsis before the hint', () => {
    const cells = Array.from(host.querySelectorAll('td')).map(cell => cell.textContent?.trim());
    // Escapes, so the expectation does not depend on how this file is decoded.
    expect(cells).toContain('Laptop \u00b7 \u2026a1b2');
    expect(cells).toContain('Old \u00b7 \u2026c3d4');
  });

  it('names the revoke button after its token for screen readers only', () => {
    const button = Array.from(host.querySelectorAll('button')).find(b =>
      b.textContent?.includes('Revocar'),
    );
    expect(button?.querySelector('.tpi-sr-only')?.textContent).toBe('Laptop \u00b7 \u2026a1b2');
  });

  it('offers revoke only on active tokens', () => {
    const buttons = Array.from(host.querySelectorAll('button')).filter(b =>
      b.textContent?.includes('Revocar'),
    );
    expect(buttons).toHaveLength(1);
    expect(buttons[0].textContent).toContain('Laptop');
  });

  it('knows from the TOTP status whether the dialog asks for a code', () => {
    expect(page.totpActive()).toBe(true);
  });

  it('keeps the secret only while the show-once panel is open', () => {
    page.openCreate();
    page.create(REQUEST);
    expect(create).toHaveBeenCalledWith(REQUEST);
    expect(page.created()?.token).toBe('tpi_agent_SECRET');
    expect(reload).toHaveBeenCalled();

    page.closeDialog();
    expect(page.created()).toBeNull();
    expect(page.dialogOpen()).toBe(false);
  });

  it('never writes the secret to browser storage', () => {
    const local = vi.spyOn(Storage.prototype, 'setItem');
    page.create(REQUEST);
    expect(local).not.toHaveBeenCalled();
    local.mockRestore();
  });

  it.each([
    ['invalid-password', 'La contraseña no es correcta.'],
    ['invalid-code', 'El código no es correcto.'],
    ['agent-account-ineligible', 'Tu cuenta no puede crear tokens de agente.'],
    ['conflict', 'Llegaste al máximo de tokens activos. Revocá alguno para crear otro.'],
    ['too-many-attempts', 'Demasiados intentos. Esperá unos minutos y probá de nuevo.'],
  ])('shows the text of %s inside the dialog and keeps no secret', (slug, text) => {
    create.mockReturnValue(throwError(() => problem(slug)));
    page.create(REQUEST);
    expect(page.createError()).toBe(text);
    expect(page.created()).toBeNull();
    expect(page.creating()).toBe(false);
  });

  it('falls back to a generic text for an unknown failure', () => {
    create.mockReturnValue(throwError(() => new Error('boom')));
    page.create(REQUEST);
    expect(page.createError()).toContain('No se pudo crear el token');
  });

  it('revokes after the confirmation and refreshes the list', () => {
    page.askRevoke('pat-active');
    expect(page.revokeOpen()).toBe(true);
    page.confirmRevoke();
    expect(revoke).toHaveBeenCalledWith('pat-active');
    expect(toast.success).toHaveBeenCalled();
    expect(reload).toHaveBeenCalled();
    expect(page.revokeOpen()).toBe(false);
  });

  it('moves focus to the list once the revoked button leaves the row', () => {
    page.askRevoke('pat-active');
    page.confirmRevoke();
    TestBed.tick();
    expect(document.activeElement).toBe(host.querySelector('.list'));
  });

  it('does not ask to revoke a token that is already revoked', () => {
    page.askRevoke('pat-revoked');
    expect(page.revokeOpen()).toBe(false);
    expect(revoke).not.toHaveBeenCalled();
  });

  it('tells a failed revoke with a toast and reloads', () => {
    revoke.mockReturnValue(throwError(() => new Error('x')));
    page.askRevoke('pat-active');
    page.confirmRevoke();
    expect(toast.error).toHaveBeenCalled();
    expect(reload).toHaveBeenCalled();
  });
});
