import { ComponentFixture, TestBed } from '@angular/core/testing';

import { SystemSettingsService } from '../../../../core/config/system-settings';
import {
  SystemSettingsStub,
  provideSystemSettingsTesting,
} from '../../../../core/config/system-settings/system-settings.testing';
import { provideEnglishI18n, provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import {
  CohortSettings,
  UpdateCohortConfigurationRequest,
  readCohortSettings,
} from '../../data-access/cohort-settings.models';
import { CourseBaseResponse } from '../../data-access/course-base.models';
import { CohortSettingsFormComponent } from './cohort-settings-form.component';

describe('CohortSettingsFormComponent', () => {
  let fixture: ComponentFixture<CohortSettingsFormComponent>;
  let component: CohortSettingsFormComponent;
  let emitted: UpdateCohortConfigurationRequest[];

  const savedSettings: CohortSettings = {
    displayName: 'Comisión 1',
    description: 'Martes y jueves',
    shortDescription: 'Martes y jueves',
    longDescription: 'Martes y jueves',
    generalLinks: [],
    color: '#3A86FF',
    modality: 'PRESENTIAL',
    startTime: '18:30',
    endTime: '22:30',
    classroom: 'Aula 304',
    enrollmentStartDate: '2026-03-01',
    enrollmentDeadline: '2026-03-20',
    maxStudents: 40,
    tags: ['frontend', 'angular'],
    visibility: 'PUBLIC',
    invitationLinkTtlHours: 168,
    registrationAlertDays: 7,
    gitOrganization: 'utn-frc-piv-2026',
  };

  function render(
    inputs: {
      settings?: CohortSettings;
      readOnly?: boolean;
      submitting?: boolean;
      aiEnabled?: boolean;
      authoringEnabled?: boolean;
    } = {},
  ): void {
    fixture.componentRef.setInput('settings', inputs.settings ?? savedSettings);
    fixture.componentRef.setInput('initialStartDate', '2026-04-01');
    fixture.componentRef.setInput('initialEndDate', '2026-07-31');
    fixture.componentRef.setInput('courseBaseName', 'Programación IV');
    fixture.componentRef.setInput('readOnly', inputs.readOnly ?? false);
    fixture.componentRef.setInput('submitting', inputs.submitting ?? false);
    if (inputs.aiEnabled !== undefined) {
      fixture.componentRef.setInput('aiEnabled', inputs.aiEnabled);
    }
    if (inputs.authoringEnabled !== undefined) {
      fixture.componentRef.setInput('authoringEnabled', inputs.authoringEnabled);
    }
    fixture.detectChanges();
  }

  function submit(): void {
    component.submit();
  }

  function saveStatus(): string {
    return (
      (fixture.nativeElement as HTMLElement)
        .querySelector('.save-status')
        ?.textContent?.replace(/\s+/g, ' ')
        .trim() ?? ''
    );
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CohortSettingsFormComponent],
      providers: [provideSpanishI18n(), provideSystemSettingsTesting()],
    }).compileComponents();
    fixture = TestBed.createComponent(CohortSettingsFormComponent);
    component = fixture.componentInstance;
    emitted = [];
    component.saved.subscribe(changes => emitted.push(changes));
  });

  it('explains the enrollment and the invitations inside their section', () => {
    render();
    const section = (fixture.nativeElement as HTMLElement).querySelector(
      '[data-section="enrollment"]',
    )!;
    const labels = [...section.querySelectorAll('.help-row app-help-hint button')].map(button =>
      button.getAttribute('aria-label'),
    );

    expect(labels).toEqual(['Ayuda: Inscripción', 'Ayuda: Invitaciones']);
  });

  it('shows each help next to the name of what it explains', () => {
    render();
    const names = [
      ...(fixture.nativeElement as HTMLElement).querySelectorAll('.help-row .legend-row'),
    ].map(row => row.firstChild?.textContent?.trim());

    expect(names).toEqual(['Inscripción', 'Invitaciones']);
  });

  it('starts with the saved configuration and no pending changes', () => {
    render();

    expect(component.displayName()).toBe('Comisión 1');
    expect(component.shortDescription()).toBe('Martes y jueves');
    expect(component.color()).toBe('#3A86FF');
    expect(component.startDate()).toBe('2026-04-01');
    expect(component.hasChanges()).toBe(false);
  });

  it('emits only the fields that changed, trimmed', () => {
    render();
    component.displayName.set('  Comisión 2  ');
    component.endDate.set('2026-08-15');

    submit();

    expect(emitted).toEqual([{ endDate: '2026-08-15', settings: { displayName: 'Comisión 2' } }]);
  });

  it('sends an emptied setting as null so the backend removes it', () => {
    render();
    component.shortDescription.set('   ');
    component.color.set('');

    submit();

    expect(emitted).toEqual([
      { settings: { description: null, shortDescription: null, color: null } },
    ]);
  });

  it('does not emit and explains why when nothing changed', () => {
    render();

    submit();

    expect(emitted).toEqual([]);
    expect(component.submitHint()).toBe('No hay cambios para guardar.');
  });

  it('blocks saving an end date before the start date', () => {
    render();
    component.endDate.set('2026-03-01');

    submit();

    expect(component.datesError()).toBe('La fecha de fin no puede ser anterior a la de inicio.');
    expect(emitted).toEqual([]);
    expect(component.submitHint()).toBe('Revisá los campos marcados antes de guardar.');
  });

  it('asks for both dates when one is cleared', () => {
    render();
    component.startDate.set('');

    expect(component.datesError()).toBe('Completá la fecha de inicio y la de fin.');
  });

  it('blocks a display name longer than the backend limit', () => {
    render();
    component.displayName.set('x'.repeat(101));

    submit();

    expect(component.displayNameError()).toBe('Usá como máximo 100 caracteres.');
    expect(emitted).toEqual([]);
  });

  it('limits the display name to 100 characters and shows how many are used', () => {
    render();
    const general = (fixture.nativeElement as HTMLElement).querySelector(
      '[data-section="general"]',
    )!;
    const input = general.querySelector<HTMLInputElement>('generic-input input')!;
    const count = general.querySelector('.name-foot .count')?.textContent ?? '';

    expect(input.maxLength).toBe(100);
    expect(input.placeholder).toBe('Ej. PROGRAMACION');
    expect(count).toContain('10/100');
    expect(count).toContain('10 de 100 caracteres');
  });

  it('never emits while read-only or saving', () => {
    render({ readOnly: true });
    component.displayName.set('Otra');
    submit();

    render({ submitting: true });
    submit();

    expect(component.locked()).toBe(true);
    expect(emitted).toEqual([]);
  });

  it('discards the pending changes', () => {
    render();
    component.displayName.set('Otra');
    component.startDate.set('2026-05-01');

    component.discard();

    expect(component.displayName()).toBe('Comisión 1');
    expect(component.startDate()).toBe('2026-04-01');
    expect(component.hasChanges()).toBe(false);
  });

  it('starts with the saved modality and enrollment rules', () => {
    render();

    expect(component.modality()).toBe('PRESENTIAL');
    expect(component.enrollmentStartDate()).toBe('2026-03-01');
    expect(component.enrollmentDeadline()).toBe('2026-03-20');
    expect(component.maxStudents()).toBe('40');
  });

  it('emits the modality and the enrollment rules that changed', () => {
    render();
    component.modality.set('HYBRID');
    component.enrollmentDeadline.set('2026-03-31');
    component.maxStudents.set('60');

    submit();

    expect(emitted).toEqual([
      { settings: { modality: 'HYBRID', enrollmentDeadline: '2026-03-31', maxStudents: 60 } },
    ]);
  });

  it('clears the enrollment period and the student limit with null', () => {
    render();
    component.enrollmentStartDate.set('');
    component.enrollmentDeadline.set('');
    component.maxStudents.set('  ');

    submit();

    expect(emitted).toEqual([
      { settings: { enrollmentStartDate: null, enrollmentDeadline: null, maxStudents: null } },
    ]);
  });

  it('shows the default invitation lifetime and alert days when the cohort stores none', () => {
    render({
      settings: { ...savedSettings, invitationLinkTtlHours: null, registrationAlertDays: null },
    });

    expect(component.invitationLinkTtlHours()).toBe('72');
    expect(component.registrationAlertDays()).toBe('7');
    expect(component.hasChanges()).toBe(false);
  });

  it('keeps the invitation defaults out of the payload when only other settings change', () => {
    render({
      settings: { ...savedSettings, invitationLinkTtlHours: null, registrationAlertDays: null },
    });
    component.shortDescription.set('Nueva descripción');

    submit();

    expect(emitted).toEqual([
      { settings: { description: 'Nueva descripción', shortDescription: 'Nueva descripción' } },
    ]);
  });

  it('emits the invitation lifetime and alert days when they change', () => {
    render();
    component.invitationLinkTtlHours.set('720');
    component.registrationAlertDays.set('10');

    submit();

    expect(emitted).toEqual([
      { settings: { invitationLinkTtlHours: 720, registrationAlertDays: 10 } },
    ]);
  });

  it('blocks an invitation lifetime out of the 1-720 range', () => {
    render();
    component.invitationLinkTtlHours.set('800');

    submit();

    expect(component.invitationLinkTtlError()).toBe('Ingresá un número entero entre 1 y 720.');
    expect(emitted).toEqual([]);
    expect(component.submitHint()).toBe('Revisá los campos marcados antes de guardar.');
  });

  it('blocks alert days out of the 1-60 range', () => {
    render();
    component.registrationAlertDays.set('90');

    submit();

    expect(component.registrationAlertDaysError()).toBe('Ingresá un número entero entre 1 y 60.');
    expect(emitted).toEqual([]);
  });

  it('discards the invitation fields back to the stored values', () => {
    render();
    component.invitationLinkTtlHours.set('24');
    component.registrationAlertDays.set('30');

    component.discard();

    expect(component.invitationLinkTtlHours()).toBe('168');
    expect(component.registrationAlertDays()).toBe('7');
    expect(component.hasChanges()).toBe(false);
  });

  it('blocks an enrollment period that closes before it opens', () => {
    render();
    component.enrollmentDeadline.set('2026-02-15');

    submit();

    expect(component.enrollmentDatesError()).toBe(
      'El cierre de la inscripción no puede ser anterior a su apertura.',
    );
    expect(emitted).toEqual([]);
  });

  it('blocks an enrollment period that closes after the cohort ends', () => {
    render();
    component.enrollmentDeadline.set('2026-08-01');

    submit();

    expect(component.enrollmentDatesError()).toBe(
      'La inscripción tiene que cerrar antes de que termine la cursada.',
    );
    expect(emitted).toEqual([]);
  });

  it('blocks a student limit that is not an integer between 1 and 350', () => {
    render();

    for (const value of ['0', '351', '12.5', 'abc']) {
      component.maxStudents.set(value);
      submit();

      expect(component.maxStudentsError()).toBe('Ingresá un número entero entre 1 y 350.');
    }
    expect(emitted).toEqual([]);
  });

  it('discards the pending enrollment changes', () => {
    render();
    component.modality.set('VIRTUAL');
    component.enrollmentStartDate.set('2026-02-01');
    component.maxStudents.set('10');

    component.discard();

    expect(component.modality()).toBe('PRESENTIAL');
    expect(component.enrollmentStartDate()).toBe('2026-03-01');
    expect(component.maxStudents()).toBe('40');
    expect(component.hasChanges()).toBe(false);
  });

  it('edits the schedule and the classroom saved at creation', () => {
    render();
    expect(component.startTime()).toBe('18:30');
    expect(component.classroom()).toBe('Aula 304');

    component.endTime.set('23:00');
    component.classroom.set('  Aula 101  ');
    submit();

    expect(emitted).toEqual([{ settings: { endTime: '23:00', classroom: 'Aula 101' } }]);
  });

  it('blocks a schedule that ends before it starts', () => {
    render();
    component.endTime.set('17:00');

    submit();

    expect(component.timesError()).toBe('El horario de fin tiene que ser posterior al de inicio.');
    expect(emitted).toEqual([]);
  });

  it('blocks a classroom longer than the backend limit', () => {
    render();
    component.classroom.set('x'.repeat(201));

    submit();

    expect(component.classroomError()).toBe('Usá como máximo 200 caracteres.');
    expect(emitted).toEqual([]);
  });

  it('initializes color from saved settings', () => {
    render({ settings: { ...savedSettings, color: '#123456' } });

    expect(component.color()).toBe('#123456');
  });

  it('shows both descriptions as textareas with a character counter', () => {
    render();

    const counters = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('generic-textarea .count'),
    ).map(counter => counter.textContent?.replace(/\s+/g, ' ').trim() ?? '');

    expect(counters.some(counter => counter.includes('/150'))).toBe(true);
    expect(counters.some(counter => counter.includes('/1500'))).toBe(true);
  });

  it('lets the long description be emptied without bringing the short one back', () => {
    render();
    component.longDescription.set('');

    submit();

    expect(emitted).toEqual([{ settings: { longDescription: null } }]);
  });

  it('edits and emits changes for shortDescription and longDescription', () => {
    render();
    component.shortDescription.set('Nueva desc corta');
    component.longDescription.set('Nueva desc larga');
    submit();

    expect(emitted[0].settings?.shortDescription).toBe('Nueva desc corta');
    expect(emitted[0].settings?.longDescription).toBe('Nueva desc larga');
  });

  it('starts with every section closed and keeps a single section open', () => {
    render();
    expect(component.openSection()).toBeNull();

    component.toggleSection('general', true);
    component.toggleSection('schedule', true);
    expect(component.openSection()).toBe('schedule');

    // The section that was replaced reports its close afterwards; it must not close the new one.
    component.toggleSection('general', false);
    expect(component.openSection()).toBe('schedule');

    component.toggleSection('schedule', false);
    expect(component.openSection()).toBeNull();
  });

  it('renders the nine sections in order', () => {
    render();
    const sections = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('app-cohort-settings-section'),
    ).map(section => section.getAttribute('data-section'));

    expect(sections).toEqual([
      'general',
      'appearance',
      'schedule',
      'enrollment',
      'links',
      'integrations',
      'ai',
      'advanced',
      'danger',
    ]);
  });

  it('summarizes each section with the values typed in the form', () => {
    fixture.componentRef.setInput('connectedGroups', 1);
    fixture.componentRef.setInput('gitConnected', true);
    render();

    expect(component.summaries().general).toBe(
      'Comisión 1 · Visible para: profesores y alumnos · 2 etiquetas',
    );
    expect(component.summaries().appearance).toBe('Color: Personalizado (#3A86FF)');
    expect(component.summaries().schedule).toBe(
      'Modalidad: Presencial · Fechas: 01/04/2026–31/07/2026 · Horario: 18:30–22:30',
    );
    expect(component.summaries().enrollment).toContain('Cupo: 40');
    expect(component.summaries().links).toBe('Sin enlaces configurados');
    expect(component.summaries().integrations).toBe('2 servicios conectados');
    expect(component.summaries().ai).toBe('IA: habilitada · Autoría: deshabilitada');

    component.modality.set('HYBRID');
    component.color.set('#f59e0b');

    expect(component.summaries().schedule).toContain('Modalidad: Híbrida');
    expect(component.summaries().appearance).toContain('Color: Oro Épico (#F59E0B)');
  });

  it('marks the sections that hold unsaved changes in their summary', () => {
    render();
    component.endDate.set('2026-08-15');

    expect([...component.changedSections()]).toEqual(['schedule']);
    expect(component.summaries().schedule).toMatch(/^Modificado · /);
    expect(component.summaries().general).not.toContain('Modificado');
  });

  it('opens the section holding an invalid field when saving', () => {
    render();
    component.registrationAlertDays.set('90');

    submit();

    expect(component.openSection()).toBe('advanced');
  });

  it('tells in the save bar that there are unsaved changes and only then enables saving', () => {
    const saveButton = (): HTMLButtonElement =>
      (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>(
        '.save-bar .actions button',
      )[1];
    render();
    expect(saveStatus()).toBe('Sin cambios');
    expect(saveButton().disabled).toBe(true);

    component.displayName.set('Otra');
    fixture.detectChanges();

    expect(saveStatus()).toBe('Tenés 1 cambio sin guardar');
    expect(saveButton().disabled).toBe(false);
  });

  it('shows the save result in the save bar and hides the bar when read-only', () => {
    fixture.componentRef.setInput('saveError', 'No tenés permiso para modificar este curso.');
    render();
    expect(saveStatus()).toBe('No tenés permiso para modificar este curso.');

    fixture.componentRef.setInput('saveError', '');
    fixture.componentRef.setInput('saveSuccess', true);
    fixture.detectChanges();
    expect(saveStatus()).toBe('Cambios guardados');

    render({ readOnly: true });
    expect((fixture.nativeElement as HTMLElement).querySelector('.save-bar')).toBeNull();
  });

  it('sends the AI switch with the save and only when it changed', () => {
    render();
    expect(component.aiSwitch()).toBe(true);

    component.aiSwitch.set(false);
    expect([...component.changedSections()]).toEqual(['ai']);
    expect(component.summaries().ai).toBe(
      'Modificado · IA: deshabilitada · Autoría: deshabilitada',
    );

    submit();

    expect(emitted).toEqual([{ aiEnabled: false }]);
  });

  describe('painless authoring preference', () => {
    function switchInputs(): HTMLInputElement[] {
      return [
        ...(fixture.nativeElement as HTMLElement).querySelectorAll<HTMLInputElement>(
          '[data-section="ai"] generic-switch input',
        ),
      ];
    }

    function authoringSwitchInput(): HTMLInputElement | undefined {
      return switchInputs()[1];
    }

    it('starts from the saved preference without turning it into a change', () => {
      render({ authoringEnabled: true });

      expect(component.authoringSwitch()).toBe(true);
      expect(component.summaries().ai).toBe('IA: habilitada · Autoría: habilitada');
      expect(component.hasChanges()).toBe(false);
    });

    it('emits only the authoring preference when that is the only change', () => {
      render();
      component.authoringSwitch.set(true);

      expect(component.changeCount()).toBe(1);
      expect(component.summaries().ai).toBe('Modificado · IA: habilitada · Autoría: habilitada');

      submit();

      expect(emitted).toEqual([{ authoringEnabled: true }]);
    });

    it('keeps authoring saved while AI is off and disables its switch', () => {
      render({ aiEnabled: false, authoringEnabled: true });

      expect(component.authoringSwitch()).toBe(true);
      expect(component.aiSwitch()).toBe(false);
      expect(authoringSwitchInput()?.disabled).toBe(true);
      expect(component.summaries().ai).toBe('IA: deshabilitada · Autoría: requiere IA');
      expect(component.authoringHint()).toBe(
        'La autoría quedó guardada; para usarla, activá la IA del curso.',
      );
      expect(component.hasChanges()).toBe(false);
    });

    it('disables authoring while AI is off and enables it when AI is on', () => {
      render({ aiEnabled: false, authoringEnabled: false });
      expect(authoringSwitchInput()?.disabled).toBe(true);

      authoringSwitchInput()?.click();
      fixture.detectChanges();
      expect(component.authoringSwitch()).toBe(false);
      expect(component.hasChanges()).toBe(false);

      render({ aiEnabled: true, authoringEnabled: false });
      expect(authoringSwitchInput()?.disabled).toBe(false);
    });

    it('does not reset the authoring preference when AI is turned off', () => {
      render({ aiEnabled: true, authoringEnabled: true });
      switchInputs()[0].click();
      fixture.detectChanges();

      expect(component.aiSwitch()).toBe(false);
      expect(component.authoringSwitch()).toBe(true);
      expect(authoringSwitchInput()?.disabled).toBe(true);
      expect(component.summaries().ai).toBe(
        'Modificado · IA: deshabilitada · Autoría: requiere IA',
      );

      submit();

      expect(emitted).toEqual([{ aiEnabled: false }]);
    });

    it('toggles the authoring lock with the visible AI switch', () => {
      render({ aiEnabled: false, authoringEnabled: true });
      expect(authoringSwitchInput()?.disabled).toBe(true);

      switchInputs()[0].click();
      fixture.detectChanges();
      expect(authoringSwitchInput()?.disabled).toBe(false);

      switchInputs()[0].click();
      fixture.detectChanges();
      expect(authoringSwitchInput()?.disabled).toBe(true);
      expect(component.authoringSwitch()).toBe(true);
      expect(component.hasChanges()).toBe(false);
    });

    it('discards the authoring change back to the saved preference', () => {
      render({ authoringEnabled: true });
      component.authoringSwitch.set(false);
      expect(component.hasChanges()).toBe(true);

      component.discard();

      expect(component.authoringSwitch()).toBe(true);
      expect(component.hasChanges()).toBe(false);
    });

    it('disables the authoring switch while the form is read-only or saving', () => {
      render({ readOnly: true });
      expect(authoringSwitchInput()?.disabled).toBe(true);

      render({ submitting: true });
      expect(authoringSwitchInput()?.disabled).toBe(true);
    });
  });

  it('lets AI be turned on without an approved calibration and shows the reminder', () => {
    fixture.componentRef.setInput('aiEnabled', false);
    fixture.componentRef.setInput(
      'aiCalibrationHint',
      'Para activar el curso, la calibración de la IA debe estar aprobada.',
    );
    render();
    const hint = (): string =>
      (fixture.nativeElement as HTMLElement).querySelector('[data-section="ai"]')?.textContent ??
      '';
    expect(hint()).not.toContain('la calibración de la IA debe estar aprobada');

    component.aiSwitch.set(true);
    fixture.detectChanges();

    expect(hint()).toContain('la calibración de la IA debe estar aprobada');
    submit();
    expect(emitted).toEqual([{ aiEnabled: true }]);
  });

  it('discards a pending AI change', () => {
    render();
    component.aiSwitch.set(false);

    component.discard();

    expect(component.aiSwitch()).toBe(true);
    expect(component.hasChanges()).toBe(false);
  });

  it('keeps the AI switch enabled in both directions: a missing calibration records a request', () => {
    const switchDisabled = (): boolean =>
      (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>(
        '[data-section="ai"] generic-switch input',
      )?.disabled ?? false;
    fixture.componentRef.setInput('aiEnabled', false);
    render();
    expect(switchDisabled()).toBe(false);

    fixture.componentRef.setInput('aiEnabled', true);
    fixture.detectChanges();
    expect(switchDisabled()).toBe(false);
  });

  it('never sends the legacy Git organization when another setting changes', () => {
    render();
    component.classroom.set('Aula 305');
    submit();

    expect(emitted).toEqual([{ settings: { classroom: 'Aula 305' } }]);
    expect(emitted[0].settings?.gitOrganization).toBeUndefined();
    expect((emitted[0] as Record<string, unknown>)['organization']).toBeUndefined();
  });

  it('counts the Git integration from the canonical linked input', () => {
    fixture.componentRef.setInput('gitConnected', true);
    render();

    expect(component.summaries().integrations).toBe('1 servicio conectado');
  });

  describe('change count', () => {
    it('starts at zero and says there are no changes', () => {
      render();

      expect(component.changeCount()).toBe(0);
      expect(saveStatus()).toBe('Sin cambios');
    });

    it('counts one change in singular and several in plural', () => {
      render();
      component.displayName.set('Otra');
      fixture.detectChanges();
      expect(component.changeCount()).toBe(1);
      expect(saveStatus()).toBe('Tenés 1 cambio sin guardar');

      component.endDate.set('2026-08-15');
      component.classroom.set('Aula 305');
      fixture.detectChanges();
      expect(component.changeCount()).toBe(3);
      expect(saveStatus()).toBe('Tenés 3 cambios sin guardar');
    });

    it('goes back to zero when a field is typed back to its saved value', () => {
      render();
      component.classroom.set('Aula 305');
      component.classroom.set('Aula 304');

      expect(component.changeCount()).toBe(0);
      expect(component.hasChanges()).toBe(false);
    });

    it('counts the short description once although its legacy copy is sent too', () => {
      render();
      component.shortDescription.set('Lunes y miércoles');

      expect(component.changes().settings?.shortDescription).toBe('Lunes y miércoles');
      expect(component.changeCount()).toBe(1);
    });

    it('counts the AI switch as a change', () => {
      render();
      component.aiSwitch.set(false);

      expect(component.changeCount()).toBe(1);
    });

    it('does not count the default invitation values the professor never touched', () => {
      render({
        settings: { ...savedSettings, invitationLinkTtlHours: null, registrationAlertDays: null },
      });

      expect(component.changeCount()).toBe(0);
    });

    it('ignores spaces around a value that did not change', () => {
      render();
      component.displayName.set('  Comisión 1  ');

      expect(component.changeCount()).toBe(0);
    });

    it('goes back to zero after discarding', () => {
      render();
      component.displayName.set('Otra');
      component.maxStudents.set('20');

      component.discard();
      fixture.detectChanges();

      expect(component.changeCount()).toBe(0);
      expect(saveStatus()).toBe('Sin cambios');
    });

    it('builds the plural label from the count', () => {
      render();
      component.displayName.set('Otra');
      component.classroom.set('Aula 305');

      expect(component.changeCountLabel()).toBe('Tenés 2 cambios sin guardar');
    });
  });

  describe('section indicators', () => {
    function section(id: string): HTMLElement {
      return (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(
        `app-cohort-settings-section[data-section="${id}"]`,
      )!;
    }

    it('marks only the section that holds the change', () => {
      render();
      component.classroom.set('Aula 305');
      fixture.detectChanges();

      expect(component.sectionState('schedule')).toBe('modified');
      expect(section('schedule').classList).toContain('is-modified');
      expect(section('general').classList).not.toContain('is-modified');
      expect(section('enrollment').classList).not.toContain('is-modified');
    });

    it('marks no section while nothing changed', () => {
      render();
      const marked = [
        ...(fixture.nativeElement as HTMLElement).querySelectorAll(
          'app-cohort-settings-section.is-modified, app-cohort-settings-section.is-invalid',
        ),
      ];

      expect(marked).toEqual([]);
    });

    it('shows an invalid field over a pending change in the same section', () => {
      render();
      component.maxStudents.set('999');
      fixture.detectChanges();

      expect(component.sectionState('enrollment')).toBe('invalid');
      expect(section('enrollment').classList).toContain('is-invalid');
      expect(section('enrollment').classList).not.toContain('is-modified');
      expect(component.summaries().enrollment).toMatch(/^Con errores · /);
    });

    it('clears the error mark once the field is fixed and keeps the change mark', () => {
      render();
      component.maxStudents.set('999');
      component.maxStudents.set('30');
      fixture.detectChanges();

      expect(component.sectionState('enrollment')).toBe('modified');
      expect(section('enrollment').classList).not.toContain('is-invalid');
    });

    it('marks an invalid field even when it holds no change', () => {
      render({ settings: { ...savedSettings, startTime: '22:30', endTime: '18:30' } });

      expect(component.changeCount()).toBe(0);
      expect(component.sectionState('schedule')).toBe('invalid');
    });

    it('marks every section that holds an error', () => {
      render();
      component.displayName.set('x'.repeat(101));
      component.registrationAlertDays.set('0');

      expect([...component.invalidSections()]).toEqual(['general', 'advanced']);
    });

    it('draws the danger zone in its own tone and never marks it', () => {
      render();
      component.displayName.set('x'.repeat(101));
      fixture.detectChanges();

      expect(section('danger').classList).toContain('is-danger');
      expect(section('danger').classList).not.toContain('is-invalid');
      expect(section('danger').classList).not.toContain('is-modified');
    });
  });

  describe('saving with invalid fields', () => {
    it('opens the first invalid section in display order and does not emit', () => {
      render();
      component.registrationAlertDays.set('90');
      component.maxStudents.set('0');

      submit();

      expect(component.openSection()).toBe('enrollment');
      expect(emitted).toEqual([]);
      expect(component.submitHint()).not.toBe('');
    });

    it('moves from the open section to the one with the error', () => {
      render();
      component.toggleSection('appearance', true);
      component.displayName.set('x'.repeat(101));

      submit();

      expect(component.openSection()).toBe('general');
    });

    it('never opens the danger zone when saving fails', () => {
      render();
      component.toggleSection('danger', true);
      component.endTime.set('17:00');

      submit();

      expect(component.openSection()).toBe('schedule');
    });

    it('focuses the invalid field inside the opened section', async () => {
      render();
      document.body.appendChild(fixture.nativeElement as HTMLElement);
      component.maxStudents.set('abc');
      fixture.detectChanges();

      submit();
      fixture.detectChanges();
      await fixture.whenStable();

      const active = document.activeElement as HTMLElement | null;
      expect(active?.closest('[data-section="enrollment"]')).toBeTruthy();
      (fixture.nativeElement as HTMLElement).remove();
    });

    it('saves normally once the errors are fixed', () => {
      render();
      component.maxStudents.set('0');
      submit();
      component.maxStudents.set('25');

      submit();

      expect(emitted).toEqual([{ settings: { maxStudents: 25 } }]);
      expect(component.submitHint()).toBe('');
    });
  });

  describe('save bar buttons', () => {
    function buttons(): HTMLButtonElement[] {
      return [
        ...(fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>(
          '.save-bar .actions button',
        ),
      ];
    }

    it('disables discard and save without changes', () => {
      render();

      expect(buttons().map(button => button.disabled)).toEqual([true, true]);
    });

    it('shows save filled with the accent and discard as secondary', () => {
      render();
      component.displayName.set('Otra');
      fixture.detectChanges();
      const [discard, save] = buttons();

      expect(discard.disabled).toBe(false);
      expect(save.disabled).toBe(false);
      expect(save.className).toContain('primary');
      expect(discard.className).toContain('ghost');
    });

    it('disables both buttons while saving even with changes', () => {
      render();
      component.displayName.set('Otra');
      render({ submitting: true });

      expect(buttons().map(button => button.disabled)).toEqual([true, true]);
      expect(buttons()[1].textContent).toContain('Guardando');
    });

    it('prefers the save error over the change count', () => {
      fixture.componentRef.setInput('saveError', 'No se pudo guardar.');
      render();
      component.displayName.set('Otra');
      fixture.detectChanges();

      expect(saveStatus()).toBe('No se pudo guardar.');
    });
  });

  describe('labeled summaries', () => {
    it('tells who can see a private course', () => {
      render({ settings: { ...savedSettings, visibility: 'PRIVATE', tags: [] } });

      expect(component.summaries().general).toBe('Comisión 1 · Visible para: profesores');
    });

    it('falls back to the course name when the display name is empty', () => {
      render({ settings: { ...savedSettings, displayName: '', tags: [] } });

      expect(component.summaries().general).toBe(
        'Programación IV · Visible para: profesores y alumnos',
      );
    });

    it('says the color is not customized when there is none', () => {
      render({ settings: { ...savedSettings, color: '' } });

      expect(component.summaries().appearance).toBe('Color: sin personalizar');
    });

    it('leaves out the schedule parts that are not loaded', () => {
      render({ settings: { ...savedSettings, modality: '', startTime: '', endTime: '' } });

      expect(component.summaries().schedule).toBe('Fechas: 01/04/2026–31/07/2026');
    });

    it('follows the date pattern the admin configures, without shifting the day by zone', () => {
      render({ settings: { ...savedSettings, modality: '', startTime: '', endTime: '' } });
      const settings = TestBed.inject(SystemSettingsService) as unknown as SystemSettingsStub;

      settings.settings.update(current => ({
        ...current,
        dateTimeFormat: 'yyyy-MM-dd HH:mm',
        timeZone: 'Pacific/Kiritimati',
      }));

      expect(component.summaries().schedule).toBe('Fechas: 2026-04-01–2026-07-31');
    });

    it('labels the enrollment status and the capacity', () => {
      render({
        settings: { ...savedSettings, enrollmentStartDate: '', enrollmentDeadline: '' },
      });

      expect(component.summaries().enrollment).toBe('Inscripción: abierta · Cupo: 40');
    });

    it('leaves the capacity out while it is not a valid number', () => {
      render({
        settings: { ...savedSettings, enrollmentStartDate: '', enrollmentDeadline: '' },
      });
      component.maxStudents.set('abc');

      expect(component.summaries().enrollment).toBe('Con errores · Inscripción: abierta');
    });

    it('labels the closed enrollment', () => {
      render({
        settings: {
          ...savedSettings,
          enrollmentStartDate: '2020-01-01',
          enrollmentDeadline: '2020-02-01',
        },
      });

      expect(component.summaries().enrollment).toContain('Inscripción: cerrada');
    });

    it('labels the AI usage and the advanced alert', () => {
      render();
      component.aiSwitch.set(false);

      expect(component.summaries().ai).toBe(
        'Modificado · IA: deshabilitada · Autoría: deshabilitada',
      );
      expect(component.summaries().advanced).toBe('Alerta de inscripción: a los 7 días');
    });
  });
});

describe('CohortSettingsFormComponent in English', () => {
  it('labels the summaries and the save bar in English', async () => {
    await TestBed.configureTestingModule({
      imports: [CohortSettingsFormComponent],
      providers: [provideEnglishI18n(), provideSystemSettingsTesting()],
    }).compileComponents();
    const fixture = TestBed.createComponent(CohortSettingsFormComponent);
    const component = fixture.componentInstance;
    fixture.componentRef.setInput('settings', {
      ...readCohortSettings({
        displayName: 'Section 1',
        visibility: 'PRIVATE',
        modality: 'VIRTUAL',
      }),
    });
    fixture.componentRef.setInput('initialStartDate', '2026-04-01');
    fixture.componentRef.setInput('initialEndDate', '2026-07-31');
    fixture.detectChanges();

    expect(component.summaries().general).toBe('Section 1 · Visible to: professors');
    expect(component.summaries().schedule).toContain('Modality: ');
    expect(component.summaries().ai).toBe('AI: enabled · Authoring: disabled');
    expect(component.changeCountLabel()).toBe('You have 0 unsaved changes');

    component.displayName.set('Section 2');
    fixture.detectChanges();

    expect(component.summaries().general).toMatch(/^Modified · /);
    expect(component.changeCountLabel()).toBe('You have 1 unsaved change');

    component.authoringSwitch.set(true);
    fixture.detectChanges();

    expect(component.summaries().ai).toContain('Authoring: enabled');
  });
});

describe('CohortSettingsFormComponent subject', () => {
  let fixture: ComponentFixture<CohortSettingsFormComponent>;
  let component: CohortSettingsFormComponent;
  let emitted: UpdateCohortConfigurationRequest[];

  const subjects: CourseBaseResponse[] = [
    { id: 'base-prog', institutionId: 'inst-1', name: 'Programación IV', createdAt: '2026-01-01' },
    { id: 'base-eng', institutionId: 'inst-1', name: 'Inglés I', createdAt: '2026-01-01' },
    { id: 'base-arq', institutionId: 'inst-1', name: 'Arquitectura', createdAt: '2026-01-01' },
  ];

  function render(
    inputs: {
      courseBases?: CourseBaseResponse[];
      currentId?: string;
      currentName?: string;
      displayName?: string;
      readOnly?: boolean;
      unavailable?: boolean;
    } = {},
  ): void {
    fixture.componentRef.setInput(
      'settings',
      readCohortSettings({ displayName: inputs.displayName ?? '' }),
    );
    fixture.componentRef.setInput('initialStartDate', '2026-04-01');
    fixture.componentRef.setInput('initialEndDate', '2026-07-31');
    fixture.componentRef.setInput('courseBaseName', inputs.currentName ?? 'Programación IV');
    fixture.componentRef.setInput('initialCourseBaseId', inputs.currentId ?? 'base-prog');
    fixture.componentRef.setInput('courseBases', inputs.courseBases ?? subjects);
    fixture.componentRef.setInput('courseBasesUnavailable', inputs.unavailable ?? false);
    fixture.componentRef.setInput('readOnly', inputs.readOnly ?? false);
    fixture.detectChanges();
  }

  function subjectSelect(): HTMLSelectElement {
    return (fixture.nativeElement as HTMLElement).querySelector('.subject-select select')!;
  }

  function subjectField(): string {
    return (
      (fixture.nativeElement as HTMLElement)
        .querySelector('.subject-select')
        ?.textContent?.replace(/\s+/g, ' ')
        .trim() ?? ''
    );
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CohortSettingsFormComponent],
      providers: [provideSpanishI18n(), provideSystemSettingsTesting()],
    }).compileComponents();
    fixture = TestBed.createComponent(CohortSettingsFormComponent);
    component = fixture.componentInstance;
    emitted = [];
    component.saved.subscribe(changes => emitted.push(changes));
  });

  it('offers the active subjects sorted by name, starting on the current one', () => {
    render();

    expect(component.subjectOptions().map(option => option.label)).toEqual([
      'Arquitectura',
      'Inglés I',
      'Programación IV',
    ]);
    expect(component.courseBaseId()).toBe('base-prog');
    expect(component.hasChanges()).toBe(false);
  });

  it('keeps a deactivated current subject as the first option', () => {
    render({ currentId: 'base-old', currentName: 'Programación III' });

    expect(component.subjectOptions()[0]).toEqual({
      value: 'base-old',
      label: 'Programación III',
    });
    expect(component.subjectOptions().length).toBe(4);
    expect(component.hasChanges()).toBe(false);
  });

  it('sends the new subject and marks the general section as modified', () => {
    render();
    component.courseBaseId.set('base-eng');
    fixture.detectChanges();

    expect(component.sectionState('general')).toBe('modified');
    expect(component.changeCount()).toBe(1);

    component.submit();

    expect(emitted).toEqual([{ courseBaseId: 'base-eng' }]);
  });

  it('sends the subject together with the other changes', () => {
    render();
    component.courseBaseId.set('base-arq');
    component.endDate.set('2026-08-15');

    component.submit();

    expect(emitted).toEqual([{ courseBaseId: 'base-arq', endDate: '2026-08-15' }]);
  });

  it('sends nothing when the current subject is picked again', () => {
    render();
    component.courseBaseId.set('base-eng');
    component.courseBaseId.set('base-prog');

    expect(component.hasChanges()).toBe(false);
    expect(component.changes()).toEqual({});
  });

  it('tells what moving the course keeps, naming the subject picked', () => {
    render();

    expect(subjectField()).toContain('Materia');
    expect(subjectField()).toContain('Se mantienen sus alumnos, profesores y contenido.');

    component.courseBaseId.set('base-eng');
    fixture.detectChanges();

    expect(subjectField()).toContain('el curso pasa a «Inglés I»');
  });

  it('uses the subject picked in the summary when the course has no display name', () => {
    render();
    component.courseBaseId.set('base-eng');
    fixture.detectChanges();

    expect(component.subjectName()).toBe('Inglés I');
    expect(component.summaries().general).toContain('Inglés I');
  });

  it('keeps the display name in the summary when the course has one', () => {
    render({ displayName: 'Comisión 1' });
    component.courseBaseId.set('base-eng');
    fixture.detectChanges();

    expect(component.summaries().general).toContain('Comisión 1');
    expect(component.summaries().general).not.toContain('Inglés I');
  });

  it('restores the saved subject when the changes are discarded', () => {
    render();
    component.courseBaseId.set('base-eng');

    component.discard();

    expect(component.courseBaseId()).toBe('base-prog');
    expect(component.hasChanges()).toBe(false);
  });

  it('cannot be changed while the course is read only', () => {
    render({ readOnly: true });

    expect(subjectSelect().disabled).toBe(true);
  });

  it('explains that only the current subject is offered when the list could not be read', () => {
    render({ courseBases: [], unavailable: true });

    expect(component.subjectOptions()).toEqual([{ value: 'base-prog', label: 'Programación IV' }]);
    expect(subjectSelect().disabled).toBe(true);
    expect(subjectField()).toContain('No pudimos cargar las materias.');
  });

  it('is enabled when there is another subject to pick', () => {
    render();

    expect(subjectSelect().disabled).toBe(false);
  });
});
