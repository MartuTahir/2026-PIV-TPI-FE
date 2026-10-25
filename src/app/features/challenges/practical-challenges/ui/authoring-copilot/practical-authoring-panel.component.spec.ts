import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';

import { describe, expect, it } from 'vitest';

import { GenericButtonStyle } from '@2026-p4-fe/ui';

import { provideEnglishI18n, provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';

import { AuthoringFileChange } from './practical-authoring-acceptance';
import {
  AuthoringCopilotPhase,
  AuthoringPanelProposal,
  PracticalAuthoringPanelComponent,
} from './practical-authoring-panel.component';

const CHANGES: readonly AuthoringFileChange[] = [
  {
    path: 'src/main/Main.java',
    operation: 'MODIFY',
    beforeSha256: 'a'.repeat(64),
    afterContent: 'class Main { int value; }',
  },
  {
    path: 'src/main/a_B.java',
    operation: 'CREATE',
    beforeSha256: null,
    afterContent: 'class Nueva {}',
  },
];

const PROPOSAL: AuthoringPanelProposal = {
  proposalId: 'proposal-1',
  operationId: 'operation-1',
  challengeId: 'challenge-1',
  status: 'PENDING_REVIEW',
  summary: 'Agrega una validación y un archivo nuevo.',
  operations: CHANGES,
};

describe('PracticalAuthoringPanelComponent', () => {
  let fixture: ComponentFixture<PracticalAuthoringPanelComponent>;

  function setup(
    phase: AuthoringCopilotPhase = 'idle',
    overrides: {
      enabled?: boolean;
      proposal?: AuthoringPanelProposal | null;
      english?: boolean;
    } = {},
  ): void {
    TestBed.configureTestingModule({
      imports: [PracticalAuthoringPanelComponent],
      providers: [overrides.english ? provideEnglishI18n() : provideSpanishI18n()],
    });
    fixture = TestBed.createComponent(PracticalAuthoringPanelComponent);
    fixture.componentRef.setInput('open', true);
    fixture.componentRef.setInput('enabled', overrides.enabled ?? true);
    fixture.componentRef.setInput('phase', phase);
    fixture.componentRef.setInput('proposal', overrides.proposal ?? null);
    fixture.detectChanges();
  }

  function host(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  function phaseBadgeText(): string {
    return host().querySelector('.panel-header generic-badge')?.textContent?.trim() ?? '';
  }

  function control(testId: string): HTMLButtonElement {
    const element = host().querySelector<HTMLElement>(`[data-testid="${testId}"]`);
    const button = element?.querySelector<HTMLButtonElement>('button');
    if (!button) throw new Error(`No button for ${testId}`);
    return button;
  }

  function checkboxes(): HTMLInputElement[] {
    return Array.from(host().querySelectorAll<HTMLInputElement>('generic-checkbox input'));
  }

  function instructionField(): HTMLTextAreaElement {
    const field = host().querySelector<HTMLTextAreaElement>(
      '[data-testid="copilot-instruction"] textarea',
    );
    if (!field) throw new Error('No native instruction textarea');
    return field;
  }

  it('opens from the activator and shows why it is disabled', () => {
    setup('idle', { enabled: false });
    fixture.componentRef.setInput('open', false);
    fixture.componentRef.setInput('disabledReason', 'Falta una revisión guardada.');
    fixture.detectChanges();

    expect(control('copilot-activator').disabled).toBe(false);
    expect(host().querySelector('.disabled-reason')?.textContent).toContain(
      'Falta una revisión guardada.',
    );

    control('copilot-activator').click();
    fixture.detectChanges();

    expect(fixture.componentInstance.open()).toBe(true);
    expect(host().querySelector('[data-testid="copilot-panel"]')).not.toBeNull();
  });

  it('hides its activator when the page hosts the side-panel trigger', () => {
    setup('idle');
    fixture.componentRef.setInput('showActivator', false);
    fixture.detectChanges();

    expect(host().querySelector('[data-testid="copilot-activator"]')).toBeNull();
    expect(host().querySelector('[data-testid="copilot-panel"]')).not.toBeNull();
  });

  it('keeps the panel title at level 2 and the section headings at level 3', () => {
    setup('ready', { proposal: PROPOSAL });

    const levels = Array.from(host().querySelectorAll<HTMLElement>('[role="heading"]')).map(
      heading => heading.getAttribute('aria-level'),
    );
    expect(levels).toEqual(['2', '3', '3']);
  });

  it('requires an instruction and emits it trimmed', () => {
    setup('idle');
    const instructions: string[] = [];
    fixture.componentInstance.generate.subscribe(value => instructions.push(value));

    expect(control('copilot-generate').disabled).toBe(true);
    fixture.componentInstance.instruction.set('  agregá validación  ');
    fixture.detectChanges();
    expect(control('copilot-generate').disabled).toBe(false);

    control('copilot-generate').click();

    expect(instructions).toEqual(['agregá validación']);
  });

  it('disables the native instruction and generate, and emits nothing, while disabled', () => {
    setup('idle', { enabled: false });
    const generated: string[] = [];
    fixture.componentInstance.generate.subscribe(value => generated.push(value));
    fixture.componentInstance.instruction.set('agregá validación');
    fixture.detectChanges();

    expect(instructionField().disabled).toBe(true);
    expect(control('copilot-generate').disabled).toBe(true);

    host()
      .querySelector('form')
      ?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));

    expect(generated).toEqual([]);
  });

  it('re-enables the instruction when the copilot is enabled and not busy', () => {
    setup('idle', { enabled: true });
    expect(instructionField().disabled).toBe(false);
    expect(control('copilot-generate').disabled).toBe(true);

    fixture.componentInstance.instruction.set('agregá validación');
    fixture.detectChanges();
    expect(control('copilot-generate').disabled).toBe(false);

    fixture.componentRef.setInput('enabled', false);
    fixture.detectChanges();
    expect(instructionField().disabled).toBe(true);
    expect(control('copilot-generate').disabled).toBe(true);

    fixture.componentRef.setInput('enabled', true);
    fixture.componentRef.setInput('phase', 'starting');
    fixture.detectChanges();
    expect(host().querySelector('[data-testid="copilot-instruction"]')).toBeNull();
    expect(host().querySelector('[data-testid="copilot-generate"]')).toBeNull();

    fixture.componentRef.setInput('phase', 'idle');
    fixture.detectChanges();
    expect(instructionField().disabled).toBe(false);
  });

  it('starts with every proposed file selected and accepts the chosen subset', () => {
    setup('ready', { proposal: PROPOSAL });
    const accepted: (readonly string[])[] = [];
    fixture.componentInstance.accept.subscribe(paths => accepted.push(paths));

    expect(checkboxes().map(box => box.checked)).toEqual([true, true]);
    expect(host().textContent).toContain('Agrega una validación y un archivo nuevo.');
    expect(host().textContent).toContain('Nuevo');
    expect(host().textContent).toContain('Modificado');

    checkboxes()[1].click();
    fixture.detectChanges();
    control('copilot-accept').click();

    expect(accepted).toEqual([['src/main/Main.java']]);
  });

  it('blocks accepting an empty selection and explains it', () => {
    setup('ready', { proposal: PROPOSAL });

    control('copilot-clear-selection').click();
    fixture.detectChanges();

    expect(control('copilot-accept').disabled).toBe(true);
    expect(host().querySelector('.selection-warning')?.textContent).toContain(
      'Seleccioná al menos un archivo',
    );
  });

  it('emits reject without touching the proposal', () => {
    setup('ready', { proposal: PROPOSAL });
    let rejected = 0;
    fixture.componentInstance.reject.subscribe(() => (rejected += 1));

    control('copilot-reject').click();

    expect(rejected).toBe(1);
    expect(fixture.componentInstance.proposal()).toBe(PROPOSAL);
  });

  it('previews a file without coupling the preview to the acceptance subset', () => {
    setup('ready', { proposal: PROPOSAL });
    const accepted: (readonly string[])[] = [];
    fixture.componentInstance.accept.subscribe(paths => accepted.push(paths));

    expect(fixture.componentInstance.previewPath()).toBe('src/main/Main.java');
    const previews = Array.from(
      host().querySelectorAll<HTMLButtonElement>('[data-testid="copilot-changes"] button'),
    ).filter(button => button.textContent?.includes('Vista previa'));
    previews[1].click();
    fixture.detectChanges();
    expect(fixture.componentInstance.previewPath()).toBe('src/main/a_B.java');

    checkboxes()[1].click();
    fixture.detectChanges();
    expect(fixture.componentInstance.previewPath()).toBe('src/main/a_B.java');
    control('copilot-accept').click();

    expect(accepted).toEqual([['src/main/Main.java']]);
  });

  it('styles the preview action with the installed kit button directive', () => {
    setup('ready', { proposal: PROPOSAL });
    const preview = fixture.debugElement.query(By.directive(GenericButtonStyle));

    expect(preview).not.toBeNull();
    const button = preview.nativeElement as HTMLButtonElement;
    expect(button.classList).toContain('tpi-btn');
    expect(button.classList).toContain('tpi-btn-ghost');
    expect(button.classList).toContain('tpi-btn-sm');
  });

  it('keeps the proposal visible and disables decisions while deciding', () => {
    setup('deciding', { proposal: PROPOSAL });

    expect(control('copilot-accept').disabled).toBe(true);
    expect(control('copilot-reject').disabled).toBe(true);
    expect(host().textContent).toContain('Aceptando…');
  });

  it('offers a retry when the reload recovery check failed', () => {
    setup('idle');
    let retries = 0;
    fixture.componentInstance.retryRecovery.subscribe(() => (retries += 1));
    fixture.componentRef.setInput('recoveryFailed', true);
    fixture.detectChanges();

    expect(host().textContent).toContain('Comprobación pendiente');
    expect(control('copilot-retry-recovery').textContent).toContain('Volver a comprobar');
    control('copilot-retry-recovery').click();

    expect(retries).toBe(1);
  });

  it('offers a manual status check after an uncertain decision', () => {
    setup('uncertain');
    let consulted = 0;
    fixture.componentInstance.consultStatus.subscribe(() => (consulted += 1));

    expect(host().textContent).toContain('Estado de la decisión');
    expect(host().textContent).not.toContain('No pudimos confirmar la decisión');
    expect(phaseBadgeText()).toBe('Sin aplicar');
    control('copilot-consult').click();

    expect(consulted).toBe(1);
    expect(host().querySelector('[data-testid="copilot-generate"]')).toBeNull();
  });

  it.each([
    {
      status: 'PENDING_REVIEW',
      statusText: 'La propuesta sigue pendiente de decisión.',
    },
    {
      status: 'ACCEPTED',
      statusText:
        'El servidor registró la aceptación, pero esta lectura muestra la propuesta original y no el subconjunto aceptado.',
    },
    {
      status: 'REJECTED',
      statusText: 'El servidor registró el rechazo. El borrador no cambió.',
    },
  ])('does not contradict a definitive consulted status ($status)', ({ status, statusText }) => {
    setup('uncertain', { proposal: { ...PROPOSAL, status } });
    fixture.componentRef.setInput('confirmed', false);
    fixture.componentRef.setInput('statusMessage', statusText);
    fixture.detectChanges();

    expect(host().textContent).toContain(statusText);
    expect(host().textContent).toContain('Estado de la decisión');
    expect(host().textContent).not.toContain('No pudimos confirmar la decisión');
    expect(phaseBadgeText()).toBe('Sin aplicar');
    expect(host().querySelector('[data-testid="copilot-accept"]')).toBeNull();
    expect(checkboxes().every(box => box.disabled)).toBe(true);
  });

  it('uses the neutral uncertain callout in English too', () => {
    setup('uncertain', { english: true });
    fixture.componentRef.setInput('statusMessage', 'The proposal is still pending a decision.');
    fixture.detectChanges();

    expect(host().textContent).toContain('Decision status');
    expect(host().textContent).toContain('The proposal is still pending a decision.');
    expect(host().textContent).not.toContain('We could not confirm the decision');
    expect(host().textContent).not.toContain('The acceptance was confirmed on the server');
    expect(phaseBadgeText()).toBe('Not applied');
  });

  it('keeps the confirmed English copy instead of the neutral uncertain title', () => {
    setup('uncertain', { english: true, proposal: PROPOSAL });
    fixture.componentRef.setInput('confirmed', true);
    fixture.detectChanges();

    expect(host().textContent).toContain('The acceptance was confirmed on the server');
    expect(host().textContent).toContain('Content confirmed by the server');
    expect(host().textContent).not.toContain('Decision status');
    expect(phaseBadgeText()).toBe('Not applied');
  });

  it('explains a confirmed acceptance that could not be applied, read-only', () => {
    setup('uncertain', { proposal: PROPOSAL });
    fixture.componentRef.setInput('confirmed', true);
    fixture.detectChanges();

    expect(host().textContent).toContain('La aceptación quedó confirmada en el servidor');
    expect(host().textContent).toContain('Contenido confirmado por el servidor');
    expect(phaseBadgeText()).toBe('Sin aplicar');
    expect(host().querySelector('[data-testid="copilot-accept"]')).toBeNull();
  });

  it('does not present an unconfirmed proposal as server-confirmed content', () => {
    setup('uncertain', { proposal: PROPOSAL });
    fixture.componentRef.setInput('confirmed', false);
    fixture.detectChanges();

    expect(host().textContent).not.toContain('Contenido confirmado por el servidor');
    expect(host().textContent).toContain('propuesta original');
    expect(host().querySelector('[data-testid="copilot-accept"]')).toBeNull();
    expect(checkboxes().every(box => box.disabled)).toBe(true);
  });

  it('keeps a consulted original change set read-only without claiming it is the accepted subset', () => {
    setup('uncertain', { proposal: { ...PROPOSAL, status: 'ACCEPTED' } });
    fixture.componentRef.setInput('confirmed', false);
    fixture.componentRef.setInput(
      'statusMessage',
      'El servidor registró la aceptación, pero esta lectura muestra la propuesta original y no el subconjunto aceptado. No se aplicó nada al borrador; no la apliques automáticamente.',
    );
    fixture.detectChanges();

    expect(host().textContent).not.toContain('Contenido confirmado por el servidor');
    expect(host().textContent).toContain('no el subconjunto aceptado');
    expect(host().querySelector('[data-testid="copilot-accept"]')).toBeNull();
    expect(checkboxes().every(box => box.disabled)).toBe(true);
  });

  it('shows the accepted outcome and keeps generation blocked while the draft is dirty', () => {
    setup('accepted', { enabled: false });
    fixture.componentRef.setInput(
      'statusMessage',
      'Propuesta aceptada. Los cambios quedaron en el borrador local.',
    );
    fixture.detectChanges();

    expect(host().textContent).toContain('Propuesta aceptada');
    expect(control('copilot-generate').disabled).toBe(true);
  });

  it('renders a translated error without a stack trace', () => {
    setup('failed');
    fixture.componentRef.setInput('errorMessage', 'El archivo cambió desde la propuesta.');
    fixture.detectChanges();

    expect(host().textContent).toContain('No se pudo completar la operación');
    expect(host().textContent).toContain('El archivo cambió desde la propuesta.');
  });
});
