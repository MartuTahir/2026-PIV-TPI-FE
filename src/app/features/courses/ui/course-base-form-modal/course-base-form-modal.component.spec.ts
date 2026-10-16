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

  it('does not submit descriptions longer than 150 and 1500 characters', () => {
    let emitted = false;
    component.submitted.subscribe(() => (emitted = true));
    component.name.set('Programación IV');
    component.shortDescription.set('a'.repeat(151));
    component.longDescription.set('a'.repeat(1501));

    component.submit(new Event('submit') as SubmitEvent);

    expect(emitted).toBe(false);
    expect(component.shortDescriptionError()).not.toBe('');
    expect(component.longDescriptionError()).not.toBe('');
  });

  it('warns as soon as a description reaches its limit, before submitting', () => {
    component.shortDescription.set('a'.repeat(150));
    component.longDescription.set('a'.repeat(1499));

    expect(component.shortDescriptionError()).toBe('El límite de caracteres es de 150.');
    expect(component.longDescriptionError()).toBe('');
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
});
