import { ComponentFixture, TestBed } from '@angular/core/testing';

import {
  CohortSettings,
  UpdateCohortConfigurationRequest,
} from '../../data-access/cohort-settings.models';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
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
    inputs: { settings?: CohortSettings; readOnly?: boolean; submitting?: boolean } = {},
  ): void {
    fixture.componentRef.setInput('settings', inputs.settings ?? savedSettings);
    fixture.componentRef.setInput('initialStartDate', '2026-04-01');
    fixture.componentRef.setInput('initialEndDate', '2026-07-31');
    fixture.componentRef.setInput('courseBaseName', 'Programación IV');
    fixture.componentRef.setInput('readOnly', inputs.readOnly ?? false);
    fixture.componentRef.setInput('submitting', inputs.submitting ?? false);
    fixture.detectChanges();
  }

  function submit(): void {
    component.submit(new Event('submit') as SubmitEvent);
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CohortSettingsFormComponent],
      providers: [provideSpanishI18n()],
    }).compileComponents();
    fixture = TestBed.createComponent(CohortSettingsFormComponent);
    component = fixture.componentInstance;
    emitted = [];
    component.saved.subscribe(changes => emitted.push(changes));
  });

  it('explains the enrollment and the invitations beside their legends', () => {
    render();
    const host = fixture.nativeElement as HTMLElement;
    const labels = [...host.querySelectorAll('legend app-help-hint button')].map(button =>
      button.getAttribute('aria-label'),
    );

    expect(labels).toEqual(['Ayuda: Inscripción', 'Ayuda: Invitaciones']);
  });

  it('names those fieldsets by their legend text only, without the help button', () => {
    render();
    const host = fixture.nativeElement as HTMLElement;
    const names = [...host.querySelectorAll('fieldset[aria-labelledby]')].map(fieldset =>
      host.querySelector(`#${fieldset.getAttribute('aria-labelledby')}`)?.textContent?.trim(),
    );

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

  it('edits and emits changes for gitOrganization', () => {
    render();
    component.gitOrganization.set('utn-frc-piv-nuevo');
    submit();

    expect(emitted).toEqual([
      {
        organization: 'utn-frc-piv-nuevo',
        gitOrganization: 'utn-frc-piv-nuevo',
        settings: { gitOrganization: 'utn-frc-piv-nuevo' },
      },
    ]);
  });
});
