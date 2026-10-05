import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';

import { TheoryQuestionViewComponent } from './theory-question-view.component';

describe('TheoryQuestionViewComponent', () => {
  describe('open answer (HU13)', () => {
    const render = (payload: unknown): HTMLElement => {
      const fixture = TestBed.createComponent(TheoryQuestionViewComponent);
      fixture.componentRef.setInput('statement', 'Explain dependency inversion');
      fixture.componentRef.setInput('type', 'OPEN_ANSWER');
      fixture.componentRef.setInput('payload', payload);
      fixture.detectChanges();
      return fixture.nativeElement as HTMLElement;
    };

    it('previews the instructions and a disabled free text field, as the student will see it', () => {
      const el = render({ instructions: 'Use an example of your own' });

      expect(el.querySelector('.open-answer-instructions')?.textContent).toContain(
        'Use an example of your own',
      );
      expect(el.querySelector('textarea')?.disabled).toBe(true);
      expect(el.textContent).toContain('Respuesta abierta');
    });

    it('still renders the field when the payload carries no instructions', () => {
      const el = render({});

      expect(el.querySelector('.open-answer-instructions')).toBeNull();
      expect(el.querySelector('textarea')).not.toBeNull();
    });
  });
});
