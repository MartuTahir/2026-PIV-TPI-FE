import { ComponentFixture, TestBed } from '@angular/core/testing';

import { beforeEach, describe, expect, it } from 'vitest';

import { provideSpanishI18n } from '../../../../../../core/i18n/i18n-testing';
import { ByokModel } from '../../data-access/byok-models.models';
import { ByokModelRowComponent } from './byok-model-row.component';

const GROQ: ByokModel = {
  deploymentId: 'dep-groq',
  provider: 'api-groq-com',
  modelId: 'llama-3.3-70b',
  displayName: 'llama-3.3-70b',
  tutorEnabled: true,
  codeAgentEnabled: false,
  providerLabel: 'Groq',
  host: 'api.groq.com',
  retentionClass: 'UNKNOWN',
  acceptedForAssistedLevels: false,
  acceptedBy: null,
  acceptedAt: null,
  probeMode: 'MODELS',
};

describe('ByokModelRowComponent', () => {
  let fixture: ComponentFixture<ByokModelRowComponent>;
  let host: HTMLElement;

  function render(model: ByokModel, disabled = false): void {
    fixture = TestBed.createComponent(ByokModelRowComponent);
    fixture.componentRef.setInput('model', model);
    fixture.componentRef.setInput('disabled', disabled);
    host = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
  }

  function selectOf(label: string): HTMLSelectElement {
    const field = Array.from(host.querySelectorAll('generic-select')).find(candidate =>
      (candidate.textContent ?? '').includes(label),
    );
    const select = field?.querySelector('select');
    if (!select) throw new Error(`No select ${label}`);
    return select;
  }

  function choose(select: HTMLSelectElement, value: string): void {
    select.value = value;
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [ByokModelRowComponent],
      providers: [provideSpanishI18n()],
    });
  });

  it('shows the provider label, the host and the retention of the model', () => {
    render(GROQ);

    const text = host.textContent ?? '';
    expect(text).toContain('Groq');
    expect(text).toContain('api.groq.com');
    expect(selectOf('Retención del proveedor').value).toBe('UNKNOWN');
    expect(text).toContain('No sabemos cómo lo retiene');
  });

  it('falls back to the provider id when the backend sends no label', () => {
    render({ ...GROQ, providerLabel: undefined, host: undefined });

    expect(host.querySelector('.provider')?.textContent).toContain('api-groq-com');
    expect(host.querySelector('.host')).toBeNull();
  });

  it('shows the acceptance text of the contract with the provider name', () => {
    render(GROQ);

    expect(host.textContent).toContain(
      'Acepto que este modelo reciba el código y las consultas de los alumnos en los niveles Asistido y Agente. El proveedor Groq no documenta que no guarde ni muestre ese contenido a quien tiene la key.',
    );
    expect(host.textContent).toContain('solo se usa con la key del alumno en el tutor socrático');
  });

  it('emits the retention, the probe mode and the acceptance the admin picks', () => {
    render(GROQ);
    const retention: string[] = [];
    const probe: string[] = [];
    const accepted: boolean[] = [];
    fixture.componentInstance.retentionChange.subscribe(value => retention.push(value));
    fixture.componentInstance.probeModeChange.subscribe(value => probe.push(value));
    fixture.componentInstance.acceptedChange.subscribe(value => accepted.push(value));

    choose(selectOf('Retención del proveedor'), 'NOT_VISIBLE_TO_OWNER');
    choose(selectOf('Prueba de la key del alumno'), 'CHAT_1_TOKEN');
    const acceptance = Array.from(host.querySelectorAll('generic-checkbox')).find(item =>
      (item.textContent ?? '').includes('Aceptado para los niveles'),
    )!;
    acceptance.querySelector('input')!.click();

    expect(retention).toEqual(['NOT_VISIBLE_TO_OWNER']);
    expect(probe).toEqual(['CHAT_1_TOKEN']);
    expect(accepted).toEqual([true]);
  });

  it('shows who accepted it and when, when the backend names a person', () => {
    render({
      ...GROQ,
      acceptedForAssistedLevels: true,
      acceptedBy: 'Ana Admin',
      acceptedAt: '2026-11-16T12:00:00Z',
    });

    expect(host.querySelector('.accepted')?.textContent).toContain('Aceptado por Ana Admin el');
    expect(host.textContent).not.toContain('solo se usa con la key del alumno en el tutor');
  });

  it('shows only when it was accepted, never a bare id', () => {
    render({
      ...GROQ,
      acceptedForAssistedLevels: true,
      acceptedBy: '3f2c1a9e-5b7d-4c1e-8a6f-0d9e1b2c3a4f',
      acceptedAt: '2026-11-16T12:00:00Z',
    });

    const text = host.querySelector('.accepted')?.textContent ?? '';
    expect(text).toContain('Aceptado el');
    expect(text).not.toContain('3f2c1a9e');
  });

  it('does not say the model is limited to the tutor when its provider does not store anything', () => {
    render({ ...GROQ, retentionClass: 'FORCED_NO_STORE' });

    expect(host.textContent).not.toContain('Sin esta aceptación');
  });

  it('disables every control while a save runs or the catalog is read only', () => {
    render(GROQ, true);

    const controls = Array.from(
      host.querySelectorAll<HTMLInputElement | HTMLSelectElement>('input, select'),
    );
    expect(controls.length).toBeGreaterThanOrEqual(5);
    expect(controls.every(control => control.disabled)).toBe(true);
  });

  it('shows only the function marks the screen asks for', () => {
    fixture = TestBed.createComponent(ByokModelRowComponent);
    fixture.componentRef.setInput('model', GROQ);
    fixture.componentRef.setInput('marks', ['tutorEnabled']);
    host = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();

    const text = host.querySelector('.functions')?.textContent ?? '';
    expect(text).toContain('Tutor socrático');
    expect(text).not.toContain('Ask/Agent');
  });
});
