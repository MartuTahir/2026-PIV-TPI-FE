import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { describe, expect, it } from 'vitest';

import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';
import { NotebookFailure } from '../notebook.state';
import { NotebookChatComponent } from './notebook-chat.component';

function render(failure: NotebookFailure, inputs: Record<string, unknown> = {}): string {
  TestBed.configureTestingModule({
    imports: [NotebookChatComponent],
    providers: [provideRouter([]), provideSpanishI18n()],
  });
  const fixture = TestBed.createComponent(NotebookChatComponent);
  fixture.componentRef.setInput('messages', []);
  fixture.componentRef.setInput('failure', failure);
  for (const [name, value] of Object.entries(inputs)) fixture.componentRef.setInput(name, value);
  fixture.detectChanges();
  return (fixture.nativeElement as HTMLElement).querySelector('.notices')?.textContent ?? '';
}

describe('NotebookChatComponent notices', () => {
  it('tells the neutral message of a policy cut instead of nothing', () => {
    expect(render('policy', { policyMessageKey: 'courses.aiPolicy.student.off' })).toContain(
      'Esta función de IA está apagada por ahora.',
    );
  });

  it('falls back to "not available" when a policy cut comes without its message', () => {
    expect(render('policy')).toContain('El cuaderno no está disponible ahora.');
  });

  it('shows the backend explanation of a blocked question', () => {
    expect(
      render('blocked', { failureDetail: 'Estás enviando consultas demasiado rápido' }),
    ).toContain('Estás enviando consultas demasiado rápido');
  });
});
