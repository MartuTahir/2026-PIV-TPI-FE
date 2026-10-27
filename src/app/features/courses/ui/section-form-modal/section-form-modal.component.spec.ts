import { ComponentFixture, TestBed } from '@angular/core/testing';

import {
  DEFAULT_SECTION_SETTINGS_RESPONSE,
  SectionResponse,
} from '../../data-access/section.models';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { SectionFormModalComponent, SectionFormValue } from './section-form-modal.component';

describe('SectionFormModalComponent', () => {
  let fixture: ComponentFixture<SectionFormModalComponent>;
  let component: SectionFormModalComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      providers: [provideSpanishI18n()],
      imports: [SectionFormModalComponent],
    }).compileComponents();
    fixture = TestBed.createComponent(SectionFormModalComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  function submit(): SectionFormValue | undefined {
    let emitted: SectionFormValue | undefined;
    component.submitted.subscribe(value => (emitted = value));
    component.submit(new Event('submit') as SubmitEvent);
    return emitted;
  }

  it('offers only the title for an own roadmap unit, which keeps nothing else', () => {
    fixture.componentRef.setInput('titleOnly', true);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('generic-input')).not.toBeNull();
    expect(host.querySelector('generic-textarea')).toBeNull();
    expect(host.querySelector('generic-switch')).toBeNull();
  });

  it('closes at once when nothing changed, and asks first when something did', () => {
    let cancelled = 0;
    component.cancelled.subscribe(() => cancelled++);

    component.requestClose();
    expect(cancelled).toBe(1);

    component.title.set('Unidad 3');
    component.requestClose();
    expect(cancelled).toBe(1);
    expect(component.discardConfirmOpen()).toBe(true);

    component.confirmDiscard();
    expect(cancelled).toBe(2);
  });

  it('defaults to create mode with hidden visibility', () => {
    expect(component.modalTitle()).toBe('Nueva sección');
    expect(component.submitLabel()).toBe('Crear sección');
    expect(component.isVisible()).toBe(false);
  });

  it('adapts the create copy for a subsection', () => {
    fixture.componentRef.setInput('entityKind', 'subsection');
    fixture.detectChanges();

    expect(component.modalTitle()).toBe('Nueva subsección');
    expect(component.modalSubtitle()).toContain('dentro de la sección seleccionada');
    expect(component.submitLabel()).toBe('Crear subsección');
  });

  it('requires a non-empty trimmed title', () => {
    component.title.set('   ');
    const emitted = submit();
    expect(component.titleError()).toBe('El título es obligatorio.');
    expect(emitted).toBeUndefined();
  });

  it('rejects a title longer than 200 characters', () => {
    component.title.set('a'.repeat(201));
    submit();
    expect(component.titleError()).toContain('200');
  });

  it('rejects a description longer than 1000 characters', () => {
    component.title.set('Válido');
    component.description.set('d'.repeat(1001));
    submit();
    expect(component.descriptionError()).toContain('1000');
  });

  it('emits a normalized (trimmed) value on a valid submit', () => {
    component.title.set('  Unidad 1  ');
    component.description.set('  desc  ');
    component.isVisible.set(true);

    const emitted = submit();
    expect(emitted).toEqual({ title: 'Unidad 1', description: 'desc', isVisible: true });
  });

  it('seeds the form from the section input in edit mode (linkedSignal)', () => {
    const existing: SectionResponse = {
      id: 's1',
      courseCohortId: 'c1',
      title: 'Existente',
      description: 'Desc previa',
      orderIndex: 0,
      isVisible: true,
      isActive: true,
      activeActivityCount: 0,
      settings: DEFAULT_SECTION_SETTINGS_RESPONSE,
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    };
    fixture.componentRef.setInput('mode', 'edit');
    fixture.componentRef.setInput('section', existing);
    fixture.detectChanges();

    expect(component.title()).toBe('Existente');
    expect(component.description()).toBe('Desc previa');
    expect(component.isVisible()).toBe(true);
    expect(component.modalTitle()).toBe('Editar sección');
    expect(component.submitLabel()).toBe('Guardar cambios');
  });

  it('shows in-progress labels while submitting', () => {
    fixture.componentRef.setInput('submitting', true);
    fixture.detectChanges();
    expect(component.submitLabel()).toBe('Creando...');

    fixture.componentRef.setInput('mode', 'edit');
    fixture.detectChanges();
    expect(component.submitLabel()).toBe('Guardando...');
  });
});
