import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Observable, of, throwError } from 'rxjs';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { AssistantKeyFacade } from '../../data-access/assistant-key.facade';
import { AssistantKeyItem, AssistantKeyOverview } from '../../data-access/assistant-key.models';
import { AssistantKeyService } from '../../data-access/assistant-key.service';
import { AssistantKeyPageComponent } from './assistant-key-page.component';

const SECRET = 'sk-test-secret-value-1234567890';

function storedKey(overrides: Partial<AssistantKeyItem> = {}): AssistantKeyItem {
  return {
    provider: 'openai',
    maskedKey: 'sk-...7890',
    status: 'ACTIVE',
    lastFailureReason: null,
    lastFailureAt: null,
    consentVersion: 'byok-v1',
    createdAt: '2026-11-01T10:00:00Z',
    rotatedAt: null,
    lastUsedAt: '2026-11-10T10:00:00Z',
    ...overrides,
  };
}

function overview(keys: AssistantKeyItem[] = []): AssistantKeyOverview {
  return {
    admittedProviders: [
      { provider: 'openai', label: 'OpenAI' },
      { provider: 'gemini', label: 'Google Gemini' },
    ],
    consentVersion: 'byok-v1',
    keys,
  };
}

function failure(status: number, reason: string): Observable<never> {
  return throwError(() => new HttpErrorResponse({ status, error: { reason } }));
}

describe('AssistantKeyPageComponent', () => {
  let fixture: ComponentFixture<AssistantKeyPageComponent>;
  let host: HTMLElement;
  let service: {
    load: ReturnType<typeof vi.fn>;
    save: ReturnType<typeof vi.fn>;
    remove: ReturnType<typeof vi.fn>;
    test: ReturnType<typeof vi.fn>;
  };

  function render(initial: Observable<AssistantKeyOverview>): void {
    service.load.mockReturnValue(initial);
    fixture = TestBed.createComponent(AssistantKeyPageComponent);
    host = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
  }

  function keyInput(): HTMLInputElement {
    return host.querySelector<HTMLInputElement>('generic-input input')!;
  }

  function consentInput(): HTMLInputElement {
    return host.querySelector<HTMLInputElement>('generic-checkbox input')!;
  }

  function button(label: string): HTMLButtonElement {
    const found = Array.from(host.querySelectorAll<HTMLButtonElement>('button')).find(candidate =>
      (candidate.textContent ?? '').includes(label),
    );
    if (!found) throw new Error(`No button "${label}"`);
    return found;
  }

  function type(value: string): void {
    const input = keyInput();
    input.value = value;
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  function acceptConsent(): void {
    consentInput().click();
    fixture.detectChanges();
  }

  beforeEach(() => {
    service = { load: vi.fn(), save: vi.fn(), remove: vi.fn(), test: vi.fn() };
    TestBed.configureTestingModule({
      imports: [AssistantKeyPageComponent],
      providers: [provideSpanishI18n(), { provide: AssistantKeyService, useValue: service }],
    });
  });

  it('asks for the key in a password input that never autocompletes nor comes prefilled', () => {
    render(of(overview([storedKey()])));

    const input = keyInput();
    expect(input.type).toBe('password');
    expect(input.getAttribute('autocomplete')).toBe('off');
    expect(input.value).toBe('');
  });

  it('keeps Save disabled until the consent is accepted', () => {
    render(of(overview()));
    type(SECRET);

    expect(button('Guardar key').disabled).toBe(true);

    acceptConsent();

    expect(button('Guardar key').disabled).toBe(false);
  });

  it('saves with the consent version of the GET and clears the key right away', () => {
    service.save.mockReturnValue(of(storedKey()));
    render(of(overview()));
    type(SECRET);
    acceptConsent();

    button('Guardar key').click();
    fixture.detectChanges();

    expect(service.save).toHaveBeenCalledWith('openai', SECRET, 'byok-v1');
    expect(keyInput().value).toBe('');
    expect(host.textContent).toContain('sk-...7890');
  });

  it('never keeps the typed key in the facade state', () => {
    service.save.mockReturnValue(of(storedKey()));
    render(of(overview()));
    type(SECRET);
    acceptConsent();
    button('Guardar key').click();
    fixture.detectChanges();

    const facade = fixture.debugElement.injector.get(AssistantKeyFacade);
    const state = JSON.stringify([facade.overview(), facade.feedback(), facade.status()]);
    expect(state).not.toContain(SECRET);
    expect(host.innerHTML).not.toContain(SECRET);
  });

  it('shows the mask, the status and the reason of a failing key', () => {
    render(
      of(overview([storedKey({ status: 'FAILING', lastFailureReason: 'STUDENT_KEY_QUOTA' })])),
    );

    expect(host.textContent).toContain('sk-...7890');
    expect(host.textContent).toContain('Con fallas');
    expect(host.textContent).toContain('no tiene cuota o saldo');
  });

  it('shows the active status of a working key', () => {
    render(of(overview([storedKey()])));

    expect(host.textContent).toContain('Activa');
  });

  it('deletes through the in-app confirmation, not window.confirm', () => {
    const nativeConfirm = vi.spyOn(window, 'confirm');
    service.remove.mockReturnValue(of(undefined));
    render(of(overview([storedKey()])));

    button('Eliminar').click();
    fixture.detectChanges();
    const modal = fixture.debugElement.query(el => el.name === 'generic-confirm-modal');
    expect(service.remove).not.toHaveBeenCalled();
    modal.triggerEventHandler('confirmed', undefined);
    fixture.detectChanges();

    expect(service.remove).toHaveBeenCalledWith('openai');
    expect(nativeConfirm).not.toHaveBeenCalled();
    expect(host.textContent).not.toContain('sk-...7890');
  });

  it('tests the stored key without sending any key', () => {
    service.test.mockReturnValue(of({ ok: true, latencyMs: 120 }));
    render(of(overview([storedKey()])));

    button('Probar conexión').click();
    fixture.detectChanges();

    expect(service.test).toHaveBeenCalledWith('openai', undefined);
    expect(host.textContent).toContain('Conexión correcta (120 ms)');
  });

  it('tests the typed key and clears it', () => {
    service.test.mockReturnValue(of({ ok: true, latencyMs: 80 }));
    render(of(overview()));
    type(SECRET);

    button('Probar conexión').click();
    fixture.detectChanges();

    expect(service.test).toHaveBeenCalledWith('openai', SECRET);
    expect(keyInput().value).toBe('');
  });

  it('tells the provider rejection by its reason when the key is not stored (424)', () => {
    service.save.mockReturnValue(failure(424, 'STUDENT_KEY_INVALID'));
    render(of(overview()));
    type(SECRET);
    acceptConsent();

    button('Guardar key').click();
    fixture.detectChanges();

    expect(host.textContent).toContain('Tu proveedor rechazó la key. No se guardó nada.');
    expect(keyInput().value).toBe('');
  });

  it('tells a missing consent (422) by its reason', () => {
    service.save.mockReturnValue(failure(422, 'STUDENT_KEY_CONSENT_REQUIRED'));
    render(of(overview()));
    type(SECRET);
    acceptConsent();

    button('Guardar key').click();
    fixture.detectChanges();

    expect(host.textContent).toContain('Tenés que aceptar el uso de tu propia key');
  });

  it('shows a load error on a network failure', () => {
    render(throwError(() => new HttpErrorResponse({ status: 0 })));
    expect(host.querySelector('section.page')).not.toBeNull();
    expect(host.querySelector('generic-callout[tone="danger"]')).not.toBeNull();
  });

  it('hides the page when the endpoint returns 404', () => {
    render(throwError(() => new HttpErrorResponse({ status: 404 })));

    expect(host.querySelector('section.page')).toBeNull();
    expect(host.querySelector('input')).toBeNull();
  });
});
