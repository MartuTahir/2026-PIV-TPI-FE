import { ComponentFixture, TestBed } from '@angular/core/testing';

import { AttemptTutorPanelComponent } from './attempt-tutor-panel.component';

describe('AttemptTutorPanelComponent', () => {
  let fixture: ComponentFixture<AttemptTutorPanelComponent>;

  const nativeText = (): string => (fixture.nativeElement as HTMLElement).textContent ?? '';

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [AttemptTutorPanelComponent] });
    fixture = TestBed.createComponent(AttemptTutorPanelComponent);
  });

  it('renders the conversation through the generic chat component', () => {
    fixture.componentRef.setInput('messages', [
      { id: 'welcome', text: '¿En qué parte estás trabado?', from: 'them' },
      { id: 'question', text: 'No entiendo los casos límite.', from: 'me' },
    ]);
    fixture.detectChanges();

    expect(nativeText()).toContain('Tutor IA');
    expect(nativeText()).toContain('¿En qué parte estás trabado?');
    expect(nativeText()).toContain('No entiendo los casos límite.');
  });

  it('emits a trimmed question and clears the composer', () => {
    let submitted: string | undefined;
    fixture.componentInstance.questionSubmitted.subscribe(value => (submitted = value));
    fixture.componentInstance.draft.set('  ¿Qué caso límite debería considerar?  ');

    fixture.componentInstance.submitQuestion();

    expect(submitted).toBe('¿Qué caso límite debería considerar?');
    expect(fixture.componentInstance.draft()).toBe('');
  });

  it('does not emit an empty question', () => {
    let submitted: string | undefined;
    fixture.componentInstance.questionSubmitted.subscribe(value => (submitted = value));
    fixture.componentInstance.draft.set('   ');

    fixture.componentInstance.submitQuestion();

    expect(submitted).toBeUndefined();
  });

  it('keeps the composer disabled after the attempt is submitted', () => {
    let submitted: string | undefined;
    fixture.componentInstance.questionSubmitted.subscribe(value => (submitted = value));
    fixture.componentRef.setInput('disabled', true);
    fixture.componentInstance.draft.set('Quiero hacer otra consulta');
    fixture.detectChanges();

    fixture.componentInstance.submitQuestion();

    expect(fixture.componentInstance.canSubmit()).toBe(false);
    expect(submitted).toBeUndefined();
    expect(nativeText()).toContain('modo lectura');
  });

  it('renders a tutor submission error inside the panel', () => {
    fixture.componentRef.setInput(
      'error',
      'La sesión del tutor todavía no está disponible para este intento.',
    );
    fixture.detectChanges();

    const panel = (fixture.nativeElement as HTMLElement).querySelector('.tutor-panel');
    const callout = panel?.querySelector('generic-callout');

    expect(callout).not.toBeNull();
    expect(callout?.textContent).toContain('No se pudo enviar la consulta');
    expect(callout?.textContent).toContain('La sesión del tutor');
  });

  it('shows the usage limit as a warning and disables only new questions', () => {
    let submitted: string | undefined;
    fixture.componentInstance.questionSubmitted.subscribe(value => (submitted = value));
    fixture.componentRef.setInput('usageLimitReached', true);
    fixture.componentInstance.draft.set('Quiero hacer otra consulta');
    fixture.detectChanges();

    fixture.componentInstance.submitQuestion();

    const warning = (fixture.nativeElement as HTMLElement).querySelector(
      '.tutor-panel__limit generic-callout',
    );
    expect(warning).not.toBeNull();
    expect(warning?.textContent).toContain('Límite de consultas alcanzado');
    expect(warning?.textContent).toContain('continuar resolviendo');
    expect(fixture.componentInstance.canSubmit()).toBe(false);
    expect(submitted).toBeUndefined();
    expect(nativeText()).toContain('límite del tutor');
  });

  it('asks the container to close the panel', () => {
    let closed = false;
    fixture.componentInstance.closed.subscribe(() => (closed = true));

    fixture.componentInstance.closed.emit();

    expect(closed).toBe(true);
  });
});
