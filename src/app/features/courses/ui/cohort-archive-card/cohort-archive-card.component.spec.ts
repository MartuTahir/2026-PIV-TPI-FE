import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { CohortStatus } from '../../data-access/course-cohort.models';
import { CohortArchiveCardComponent } from './cohort-archive-card.component';

describe('CohortArchiveCardComponent', () => {
  let fixture: ComponentFixture<CohortArchiveCardComponent>;
  let component: CohortArchiveCardComponent;

  function render(inputs: {
    status?: CohortStatus;
    canWrite?: boolean;
    endsInFuture?: boolean;
    archiving?: boolean;
  }): void {
    fixture.componentRef.setInput('status', inputs.status ?? 'ACTIVE');
    fixture.componentRef.setInput('canWrite', inputs.canWrite ?? true);
    fixture.componentRef.setInput('endsInFuture', inputs.endsInFuture ?? false);
    fixture.componentRef.setInput('archiving', inputs.archiving ?? false);
    fixture.componentRef.setInput('cohortName', 'Comisión 1');
    fixture.componentRef.setInput('endDate', '2026-07-31');
    fixture.detectChanges();
  }

  function text(): string {
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      providers: [provideSpanishI18n()],
      imports: [CohortArchiveCardComponent],
    }).compileComponents();
    fixture = TestBed.createComponent(CohortArchiveCardComponent);
    component = fixture.componentInstance;
  });

  it('explains what archiving means next to the card title, not inside it', () => {
    render({});
    const host = fixture.nativeElement as HTMLElement;
    const labels = [...host.querySelectorAll('.card-title app-help-hint button')].map(button =>
      button.getAttribute('aria-label'),
    );

    expect(labels).toEqual(['Ayuda: Archivar curso']);
    expect(host.querySelector('h3 app-help-hint')).toBeNull();
  });

  it('lets a user with write access archive an active cohort', () => {
    render({});

    expect(component.archiveDisabled()).toBe(false);
    component.openConfirmation();

    expect(component.confirmationOpen()).toBe(true);
    expect(component.confirmDisabled()).toBe(false);
  });

  it('lists every requirement checked by the backend, one per line', () => {
    render({});
    const items = (fixture.nativeElement as HTMLElement).querySelectorAll('.requirements li');

    expect(Array.from(items, item => item.textContent?.trim())).toEqual([
      'El curso debe estar activo.',
      'Sin solicitudes de matrícula pendientes.',
      'Todos los alumnos con situación académica final.',
      'Todos los alumnos entregaron los cuestionarios bloqueantes.',
      'Ningún desafío tiene intentos abiertos o sin calificar.',
      'El evaluador de IA no tiene intentos esperando nota.',
    ]);
  });

  it('does not let a read-only user archive', () => {
    render({ canWrite: false });

    component.openConfirmation();

    expect(component.archiveDisabled()).toBe(true);
    expect(component.confirmationOpen()).toBe(false);
    expect(text()).toContain('Solo un Gestor o un profesor con permiso de edición');
  });

  const closedStatuses: readonly (readonly [CohortStatus, string])[] = [
    ['DRAFT', 'Solo se puede archivar un curso activo.'],
    ['ARCHIVED', 'El curso ya está archivado.'],
  ];

  for (const [status, hint] of closedStatuses) {
    it(`does not archive a ${status} cohort`, () => {
      render({ status });

      expect(component.archiveDisabled()).toBe(true);
      expect(text()).toContain(hint);
    });
  }

  it('asks for an extra acknowledgement while the course has not ended (CA5)', () => {
    render({ endsInFuture: true });
    component.openConfirmation();
    fixture.detectChanges();

    expect(document.body.textContent).toContain('La cursada todavía no terminó');
    expect(component.earlyArchiveWarning()).toBe(
      'La fecha de fin es el 31/07/2026. Si archivás ahora, el curso se cierra antes de tiempo.',
    );
    expect(component.confirmDisabled()).toBe(true);

    component.earlyArchiveAcknowledged.set(true);

    expect(component.confirmDisabled()).toBe(false);
  });

  it('names the cohort in the confirmation, or falls back when it has no name', () => {
    render({});
    expect(component.confirmationQuestion()).toBe('¿Confirmás que querés archivar «Comisión 1»?');

    fixture.componentRef.setInput('cohortName', '');
    expect(component.confirmationQuestion()).toBe('¿Confirmás que querés archivar este curso?');

    fixture.componentRef.setInput('cohortName', null);
    expect(component.confirmationQuestion()).toBe('¿Confirmás que querés archivar este curso?');
  });

  it('resets the acknowledgement every time the confirmation opens', () => {
    render({ endsInFuture: true });
    component.openConfirmation();
    component.earlyArchiveAcknowledged.set(true);
    component.closeConfirmation();

    component.openConfirmation();

    expect(component.confirmDisabled()).toBe(true);
  });

  it('emits the archive and keeps the confirmation open while it is in flight', () => {
    render({});
    const emitted: unknown[] = [];
    component.archive.subscribe(() => emitted.push(true));
    component.openConfirmation();
    fixture.detectChanges();

    document.body
      .querySelector<HTMLButtonElement>('generic-button[aria-label="Confirmar archivado"] button')
      ?.click();
    expect(emitted.length).toBe(1);

    fixture.componentRef.setInput('archiving', true);
    component.closeConfirmation();

    expect(component.confirmationOpen()).toBe(true);
    expect(component.confirmDisabled()).toBe(true);
  });
});
