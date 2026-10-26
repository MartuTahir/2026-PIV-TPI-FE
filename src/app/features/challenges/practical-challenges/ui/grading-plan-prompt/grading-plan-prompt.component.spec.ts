import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';

import { PlanPromptEntry } from '../../data-access/grading-plan.models';
import { GradingPlanPromptComponent } from './grading-plan-prompt.component';

describe('GradingPlanPromptComponent', () => {
  let fixture: ComponentFixture<GradingPlanPromptComponent>;

  const entry = (overrides: Partial<PlanPromptEntry['prompt']> = {}): PlanPromptEntry => ({
    planVersionId: 'plan-1',
    itemId: 'item-1',
    prompt: {
      rubricVersionId: 'rubric-1',
      promptTemplateVersion: 'practical-grading-v1',
      previewSha256: 'abc',
      systemInstructions:
        'You evaluate repository programming solutions for Practical Challenges.\nFollow it.',
      inputJson: JSON.stringify({
        criteria: [
          { criterion_id: 'function', label: 'Funcionalidad', description: 'Anda.', weight: 100 },
        ],
        private_instruction_sections: [],
        submission: { language: '{{attempt.language}}' },
      }),
      outputSchemaJson: JSON.stringify({ required: ['criteria', 'summary'] }),
      approvalStatus: 'PENDING',
      approvedBy: null,
      approvedAt: null,
      ...overrides,
    },
  });

  const render = (current: PlanPromptEntry): void => {
    TestBed.configureTestingModule({ providers: [provideSpanishI18n()] });
    fixture = TestBed.createComponent(GradingPlanPromptComponent);
    fixture.componentRef.setInput('entry', current);
    fixture.detectChanges();
  };

  const text = (): string => (fixture.nativeElement as HTMLElement).textContent ?? '';

  it('shows the prompt as one Markdown text with the rules in Spanish and a note', () => {
    render(entry());

    expect(fixture.componentInstance.translated()).toBe(true);
    const shown = text();
    expect(shown).toContain('# Reglas de la plataforma');
    expect(shown).toContain('Evaluás soluciones de programación en repositorios');
    expect(shown).not.toContain('You evaluate repository programming solutions');
    expect(shown).toContain('1. **Funcionalidad** (Peso 100 %): Anda.');
    expect(shown).toContain('# Formato de la respuesta');
    expect(shown).toContain('el modelo recibe el texto original en inglés');
  });

  it('shows the rules as they came, without a note, when there is no translation', () => {
    render(entry({ promptTemplateVersion: 'practical-grading-v9' }));

    expect(fixture.componentInstance.translated()).toBe(false);
    expect(text()).toContain('You evaluate repository programming solutions');
    expect(text()).not.toContain('el modelo recibe el texto original en inglés');
  });
});
