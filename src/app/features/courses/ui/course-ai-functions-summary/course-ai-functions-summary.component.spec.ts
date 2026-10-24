import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import {
  CourseAssignment,
  CourseDeployment,
} from '../../../admin/slices/10-llm-models/data-access/function-models.models';
import { CourseAiFunctionsSummaryComponent } from './course-ai-functions-summary.component';

const ASSIGNMENTS: CourseAssignment[] = [
  {
    function: 'TUTOR',
    source: 'GLOBAL',
    principalModelDeploymentId: 'g1',
    backups: [],
    activationState: 'ACTIVE',
  },
  {
    function: 'EVALUATOR',
    source: 'COURSE',
    principalModelDeploymentId: 'c1',
    backups: [],
    activationState: 'PENDING_CALIBRATION',
  },
];

const DEPLOYMENTS: CourseDeployment[] = [
  {
    id: 'g1',
    provider: 'openai-compatible',
    modelId: 'gpt-oss-120b',
    state: 'ENABLED',
    credentialName: 'Groq A',
  },
  { id: 'c1', provider: 'anthropic', modelId: 'claude-haiku-5-5', state: 'ENABLED' },
];

describe('CourseAiFunctionsSummaryComponent', () => {
  let fixture: ComponentFixture<CourseAiFunctionsSummaryComponent>;

  function render(): CourseAiFunctionsSummaryComponent {
    TestBed.configureTestingModule({
      imports: [CourseAiFunctionsSummaryComponent],
      providers: [provideSpanishI18n()],
    });
    fixture = TestBed.createComponent(CourseAiFunctionsSummaryComponent);
    fixture.componentRef.setInput('assignments', ASSIGNMENTS);
    fixture.componentRef.setInput('deployments', DEPLOYMENTS);
    fixture.detectChanges();
    return fixture.componentInstance;
  }

  it('saysWhereEachStudentFunctionComesFromAndWithWhichModel', () => {
    const summary = render();

    expect(summary.items().map(item => item.label)).toEqual([
      'Tutor',
      'Agente',
      'Clasificador del tutor',
      'Evaluador Tutor',
      'Evaluador Teórico',
      'Generador teóricos',
      'Generador prácticos',
      'Evaluador Práctico',
    ]);
    expect(summary.items().map(item => item.value)).toEqual([
      'Plataforma · Groq A · gpt-oss-120b',
      'Plataforma · Modelo de la plataforma',
      'Plataforma · Modelo de la plataforma',
      'Elegido para este curso · anthropic · claude-haiku-5-5 (Espera la calibración del curso)',
      'Plataforma · Modelo de la plataforma',
      'Plataforma · Modelo de la plataforma',
      'Plataforma · Modelo de la plataforma',
      'Plataforma · Modelo de la plataforma',
    ]);
  });

  it('aTutorWithATeachersPersonalKeySaysSo', () => {
    const summary = render();
    fixture.componentRef.setInput('personalTutor', {
      function: 'tutor',
      ownerUserId: 'u2',
      mine: false,
      status: 'ACTIVE',
      updatedAt: '2026-10-21T10:00:00Z',
    });
    fixture.detectChanges();

    expect(summary.items()[0].value).toContain('Key personal de un docente');
  });

  it('aFailedLoadOffersRetry', () => {
    const summary = render();
    let retried = 0;
    summary.retry.subscribe(() => retried++);
    fixture.componentRef.setInput('failed', true);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('No se pudieron cargar las funciones del curso.');
    host.querySelector<HTMLElement>('generic-button')!.click();
    expect(retried).toBe(1);
  });
});
