import { ComponentFixture, TestBed } from '@angular/core/testing';

import {
  CohortSettings,
  UpdateCohortConfigurationRequest,
} from '../../data-access/cohort-settings.models';
import { CohortSettingsFormComponent } from './cohort-settings-form.component';

describe('CohortSettingsFormComponent', () => {
  let fixture: ComponentFixture<CohortSettingsFormComponent>;
  let component: CohortSettingsFormComponent;
  let emitted: UpdateCohortConfigurationRequest[];

  const savedSettings: CohortSettings = {
    displayName: 'Comisión 1',
    description: 'Martes y jueves',
    color: '#3A86FF',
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
    }).compileComponents();
    fixture = TestBed.createComponent(CohortSettingsFormComponent);
    component = fixture.componentInstance;
    emitted = [];
    component.saved.subscribe(changes => emitted.push(changes));
  });

  it('starts with the saved configuration and no pending changes', () => {
    render();

    expect(component.displayName()).toBe('Comisión 1');
    expect(component.description()).toBe('Martes y jueves');
    expect(component.color()).toBe('#3A86FF');
    expect(component.startDate()).toBe('2026-04-01');
    expect(component.hasChanges()).toBe(false);
  });

  it('emits only the fields that changed, trimmed', () => {
    render();
    component.displayName.set('  Comisión 2  ');
    component.endDate.set('2026-08-15');

    submit();

    expect(emitted).toEqual([{ displayName: 'Comisión 2', endDate: '2026-08-15' }]);
  });

  it('emits an empty text to clear a setting', () => {
    render();
    component.description.set('   ');
    component.color.set('');

    submit();

    expect(emitted).toEqual([{ description: '', color: '' }]);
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

  it('offers a stored color that is not in the palette as a custom option', () => {
    render({ settings: { ...savedSettings, color: '#123456' } });

    const custom = component.colorOptions().find(option => option.value === '#123456');
    expect(custom?.label).toBe('Personalizado (#123456)');
  });

  it('uses the palette as is when the stored color belongs to it', () => {
    render();

    expect(component.colorOptions().some(option => option.label.startsWith('Personalizado'))).toBe(
      false,
    );
  });
});
