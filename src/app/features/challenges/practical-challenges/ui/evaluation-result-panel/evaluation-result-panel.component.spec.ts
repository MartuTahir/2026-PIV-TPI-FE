import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';

import { EvaluationStatus, EvaluationVerdict } from '../../data-access/practical-challenges.models';
import { EvaluationResultPanelComponent } from './evaluation-result-panel.component';

describe('EvaluationResultPanelComponent', () => {
  let fixture: ComponentFixture<EvaluationResultPanelComponent>;

  const nativeText = (): string => (fixture.nativeElement as HTMLElement).textContent ?? '';

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [EvaluationResultPanelComponent],
      providers: [provideSpanishI18n()],
    });
    fixture = TestBed.createComponent(EvaluationResultPanelComponent);
  });

  it('shows the evaluating state while the result is pending', () => {
    fixture.componentRef.setInput('state', 'evaluating');
    fixture.detectChanges();

    expect(nativeText()).toContain('Evaluando tu entrega');
  });

  it('shows the passed verdict when the evaluation is complete', () => {
    fixture.componentRef.setInput('state', 'evaluated');
    fixture.componentRef.setInput('verdict', EvaluationVerdict.Passed);
    fixture.detectChanges();

    expect(nativeText()).toContain('Aprobado');
  });

  it('shows the not-passed verdict when the evaluation is complete', () => {
    fixture.componentRef.setInput('state', 'evaluated');
    fixture.componentRef.setInput('verdict', EvaluationVerdict.NotPassed);
    fixture.detectChanges();

    expect(nativeText()).toContain('No aprobado');
  });

  it('shows the grade and the feedback when the evaluation is complete', () => {
    fixture.componentRef.setInput('state', 'evaluated');
    fixture.componentRef.setInput('verdict', EvaluationVerdict.Passed);
    fixture.componentRef.setInput('quality', 87.5);
    fixture.componentRef.setInput('feedback', ['Reduce the nesting', 'Rename the variable']);
    fixture.detectChanges();

    const content = nativeText();
    expect(content).toContain('Nota: 87.50 / 100');
    expect(content).toContain('Reduce the nesting');
    expect(content).toContain('Rename the variable');
  });

  it('shows the compile failure when the delivery does not compile', () => {
    fixture.componentRef.setInput('state', 'evaluated');
    fixture.componentRef.setInput('status', EvaluationStatus.NoCompile);
    fixture.detectChanges();

    expect(nativeText()).toContain('La entrega no compila');
  });

  it('shows the evaluation error when the runner could not evaluate', () => {
    fixture.componentRef.setInput('state', 'evaluated');
    fixture.componentRef.setInput('status', EvaluationStatus.Error);
    fixture.detectChanges();

    expect(nativeText()).toContain('No se pudo evaluar la entrega');
  });

  it('shows an unavailable message when the result cannot be read and none is known', () => {
    fixture.componentRef.setInput('state', 'unavailable');
    fixture.detectChanges();

    expect(nativeText()).toContain('No pudimos obtener el resultado');
    expect(nativeText()).toContain('Tu entrega fue recibida y continúa en procesamiento');
  });

  it('renders nothing while the evaluation result is idle', () => {
    fixture.componentRef.setInput('state', 'idle');
    fixture.detectChanges();

    expect(nativeText().trim()).toBe('');
  });
});
