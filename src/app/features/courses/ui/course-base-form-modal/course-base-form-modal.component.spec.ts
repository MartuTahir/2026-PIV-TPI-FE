import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { CreateCourseBaseRequest } from '../../data-access/course-base.models';
import { CourseBaseFormModalComponent } from './course-base-form-modal.component';

describe('CourseBaseFormModalComponent', () => {
  let component: CourseBaseFormModalComponent;
  let fixture: ComponentFixture<CourseBaseFormModalComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      providers: [provideSpanishI18n()],
      imports: [CourseBaseFormModalComponent],
    }).compileComponents();
    fixture = TestBed.createComponent(CourseBaseFormModalComponent);
    fixture.componentRef.setInput('institutionId', 'institution-1');
    fixture.detectChanges();
    component = fixture.componentInstance;
  });

  it('does not submit an empty name', () => {
    let emitted = false;
    component.submitted.subscribe(() => (emitted = true));

    component.submit(new Event('submit') as SubmitEvent);

    expect(emitted).toBe(false);
    expect(component.nameError()).toBe('El nombre es obligatorio.');
  });

  it('accepts descriptions of exactly 150 and 1500 characters', () => {
    let emitted = false;
    component.submitted.subscribe(() => (emitted = true));
    component.name.set('Programación IV');
    component.shortDescription.set('a'.repeat(150));
    component.longDescription.set('a'.repeat(1500));

    component.submit(new Event('submit') as SubmitEvent);

    expect(emitted).toBe(true);
  });

  it('emits a trimmed payload with its internal institution id', () => {
    let payload: CreateCourseBaseRequest | undefined;
    component.submitted.subscribe(value => (payload = value));
    component.name.set('  Programación IV  ');
    component.shortDescription.set('  Resumen anual  ');
    component.longDescription.set('  Curso anual completo  ');

    component.submit(new Event('submit') as SubmitEvent);

    expect(payload).toEqual({
      institutionId: 'institution-1',
      name: 'Programación IV',
      shortDescription: 'Resumen anual',
      longDescription: 'Curso anual completo',
    });
  });

  it('disables submit button when required name is empty', () => {
    component.name.set('');
    expect(component.isSubmitDisabled()).toBe(true);
  });

  it('enables submit button when required name is valid', () => {
    component.name.set('Programación IV');
    expect(component.isSubmitDisabled()).toBe(false);
  });

  it('disables submit button when name exceeds max length or shortName exceeds max length', () => {
    component.name.set('a'.repeat(201));
    expect(component.isSubmitDisabled()).toBe(true);

    component.name.set('Programación IV');
    component.shortName.set('a'.repeat(51));
    expect(component.isSubmitDisabled()).toBe(true);

    component.shortName.set('a'.repeat(50));
    expect(component.isSubmitDisabled()).toBe(false);
  });
});
