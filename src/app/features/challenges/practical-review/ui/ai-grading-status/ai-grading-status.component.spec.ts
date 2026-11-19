import { ComponentFixture, TestBed } from '@angular/core/testing';

import { beforeEach, describe, expect, it } from 'vitest';

import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';
import { GradedWith } from '../../data-access/code-review.models';
import { AiGradingStatusComponent } from './ai-grading-status.component';

describe('AiGradingStatusComponent', () => {
  let fixture: ComponentFixture<AiGradingStatusComponent>;

  const host = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const render = (inputs: {
    gradedWith?: GradedWith | null;
    canRetry?: boolean;
    busy?: boolean;
    state?: 'idle' | 'done' | 'error';
  }): void => {
    fixture.componentRef.setInput('gradedWith', inputs.gradedWith ?? null);
    fixture.componentRef.setInput('canRetry', inputs.canRetry ?? false);
    fixture.componentRef.setInput('busy', inputs.busy ?? false);
    fixture.componentRef.setInput('state', inputs.state ?? 'idle');
    fixture.detectChanges();
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AiGradingStatusComponent],
      providers: [provideSpanishI18n()],
    }).compileComponents();
    fixture = TestBed.createComponent(AiGradingStatusComponent);
  });

  it('tells the teacher the personal key graded', () => {
    render({ gradedWith: { credentialScope: 'PERSONAL', modelId: 'glm-5' } });

    expect(host().textContent).toContain('Corrigió: tu key (glm-5)');
  });

  it('tells the teacher the organization key graded after a fallback', () => {
    render({
      gradedWith: {
        credentialScope: 'ORGANIZATION',
        modelId: 'glm-5',
        fallbackReason: 'TEACHER_KEY_REJECTED',
      },
    });

    expect(host().textContent).toContain(
      'Corrigió: key de la organización (glm-5) · tu key no respondió',
    );
  });

  it('says the organization key graded when the teacher has no key', () => {
    render({ gradedWith: { credentialScope: 'ORGANIZATION', modelId: 'glm-5' } });

    expect(host().textContent).toContain('Corrigió: key de la organización (glm-5)');
    expect(host().textContent).not.toContain('tu key no respondió');
  });

  it.each([
    'TEACHER_KEY_REJECTED',
    'TEACHER_KEY_UNAVAILABLE',
    'TEACHER_KEY_SUSPENDED',
    'TEACHER_KEY_NOT_ALLOWED',
  ])('tells the teacher key did not respond for %s', fallbackReason => {
    render({ gradedWith: { credentialScope: 'ORGANIZATION', modelId: 'glm-5', fallbackReason } });

    expect(host().textContent).toContain('tu key no respondió');
  });

  it('does not call a course without a teacher key a fallback', () => {
    render({
      gradedWith: {
        credentialScope: 'ORGANIZATION',
        modelId: 'glm-5',
        fallbackReason: 'NO_TEACHER_KEY',
      },
    });

    expect(host().textContent).toContain('Corrigió: key de la organización (glm-5)');
    expect(host().textContent).not.toContain('tu key no respondió');
  });

  it('draws nothing without a key to tell or a retry to offer', () => {
    render({});

    expect(host().querySelector('.status')).toBeNull();
  });

  it('asks to retry the AI now only while something is pending', () => {
    let retries = 0;
    fixture.componentInstance.retry.subscribe(() => retries++);
    render({ canRetry: true });

    const button = host().querySelector<HTMLButtonElement>('generic-button button');
    expect(button?.textContent).toContain('Reintentar IA ahora');
    button?.click();
    expect(retries).toBe(1);
  });

  it('confirms the request and tells a failure', () => {
    render({ canRetry: true, state: 'done' });
    expect(host().querySelector('[role="status"]')?.textContent).toContain('Pedido enviado');

    render({ canRetry: true, state: 'error' });
    expect(host().textContent).toContain('No se pudo pedir el reintento de la IA');
  });
});
