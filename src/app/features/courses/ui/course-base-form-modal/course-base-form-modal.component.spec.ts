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

  it('closes right away when nothing was entered', () => {
    let cancelled = 0;
    component.cancelled.subscribe(() => cancelled++);

    component.requestClose();

    expect(cancelled).toBe(1);
    expect(component.discardConfirmOpen()).toBe(false);
  });

  it('asks before discarding what was entered, and keeps it when the person goes back', () => {
    let cancelled = 0;
    component.cancelled.subscribe(() => cancelled++);
    const input = (fixture.nativeElement as HTMLElement).querySelector('form input')!;
    input.dispatchEvent(new Event('input', { bubbles: true }));

    component.requestClose();
    fixture.detectChanges();

    expect(cancelled).toBe(0);
    expect(component.discardConfirmOpen()).toBe(true);
    expect(document.body.textContent).toContain('¿Descartar lo que cargaste?');

    component.discardConfirmOpen.set(false);
    expect(cancelled).toBe(0);

    component.requestClose();
    component.confirmDiscard();
    expect(cancelled).toBe(1);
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
});
