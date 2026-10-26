import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';

import { PlanPromptEntry } from '../../data-access/grading-plan.models';
import { POLICY_ORIGINAL } from '../../data-access/llm-grading-prompt.policy';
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
      systemInstructions: POLICY_ORIGINAL.base,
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

  const render = (current: PlanPromptEntry | readonly PlanPromptEntry[]): void => {
    TestBed.configureTestingModule({ providers: [provideSpanishI18n()] });
    fixture = TestBed.createComponent(GradingPlanPromptComponent);
    fixture.componentRef.setInput('entries', Array.isArray(current) ? current : [current]);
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
  describe('with several AI items', () => {
    const criterion = (id: string, label: string): string =>
      JSON.stringify({
        criteria: [{ criterion_id: id, label, description: label + ' ok.', weight: 100 }],
        private_instruction_sections: [{ section_id: 's', title: 'Tone', content: 'Be kind.' }],
        submission: { language: '{{attempt.language}}' },
      });
    const pair = (): PlanPromptEntry[] => {
      const first = entry();
      const second = entry();
      return [
        {
          ...first,
          itemId: 'names',
          prompt: { ...first.prompt, inputJson: criterion('names', 'Nombres') },
        },
        {
          ...second,
          itemId: 'tone',
          prompt: { ...second.prompt, inputJson: criterion('tone', 'Tono') },
        },
      ];
    };

    it('reads them together, with the weight each one has in the plan and the rules once', () => {
      render(pair());
      fixture.componentRef.setInput(
        'weights',
        new Map([
          ['names', 60],
          ['tone', 40],
        ]),
      );
      fixture.detectChanges();

      const shown = text();
      expect(shown).toContain('1. **Nombres** (Peso 60 %): Nombres ok.');
      expect(shown).toContain('2. **Tono** (Peso 40 %): Tono ok.');
      expect(shown.split('# Reglas de la plataforma').length).toBe(2);
      expect(shown.split('## Tone').length).toBe(2);
      expect(shown).toContain('Cada criterio se corrige por separado');
    });

    it('approves only the prompts that wait, all at once', () => {
      const [names, tone] = pair();
      const done = { ...names, prompt: { ...names.prompt, approvalStatus: 'APPROVED' } };
      render([done, tone]);
      const approved: (readonly PlanPromptEntry[])[] = [];
      fixture.componentInstance.approve.subscribe(value => approved.push(value));

      (fixture.nativeElement as HTMLElement)
        .querySelector<HTMLButtonElement>('.foot button')
        ?.click();

      expect(approved).toEqual([[tone]]);
      expect(fixture.componentInstance.approved()).toBe(false);
    });

    it('shows as approved, without the button, once none waits', () => {
      const [names, tone] = pair();
      const approve = (value: PlanPromptEntry): PlanPromptEntry => ({
        ...value,
        prompt: { ...value.prompt, approvalStatus: 'APPROVED' },
      });
      render([approve(names), approve(tone)]);

      expect(fixture.componentInstance.approved()).toBe(true);
      expect((fixture.nativeElement as HTMLElement).querySelector('.foot button')).toBeNull();
    });
  });
});
