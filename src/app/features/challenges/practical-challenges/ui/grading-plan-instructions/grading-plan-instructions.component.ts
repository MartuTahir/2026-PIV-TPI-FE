import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';

import { GenericBadge, GenericButton, GenericInput, GenericTextarea } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../core/i18n';

import { PlanIssue } from '../../data-access/grading-plan-draft';
import { planIssueText } from '../../data-access/grading-plan-issue-text';
import { PLAN_MAX_SECTIONS } from '../../data-access/grading-plan.models';
import {
  LlmGradingInstructionSection,
  uniqueIdentifier,
} from '../../data-access/llm-grading-rubric.models';

/**
 * "Instrucciones para la IA": the private sections that guide the AI items. They never reach a
 * student. Presentational: it hands the whole list back on every edit.
 */
@Component({
  selector: 'app-grading-plan-instructions',
  imports: [GenericBadge, GenericButton, GenericInput, GenericTextarea, TPipe],
  template: `
    <section class="panel" [attr.aria-label]="'rubricAuthoring.plan.instructions' | t">
      <header class="head">
        <generic-badge size="sm" appearance="outline">
          {{ 'rubricAuthoring.plan.groupAi' | t }}
        </generic-badge>
        <h2 class="name">{{ 'rubricAuthoring.plan.instructions' | t }}</h2>
        <p class="desc">{{ 'llmGradingRubric.sections.hint' | t }}</p>
        <generic-badge tone="gold" size="sm" appearance="outline">
          {{ 'llmGradingRubric.sections.private' | t }}
        </generic-badge>
      </header>

      @if (sections().length === 0) {
        <p class="desc">{{ 'llmGradingRubric.sections.empty' | t }}</p>
      }

      @for (section of sections(); track section.sectionId; let index = $index) {
        <article class="section" [attr.data-section]="section.sectionId">
          <generic-input
            [label]="'llmGradingRubric.sections.titleLabel' | t"
            [placeholder]="'llmGradingRubric.sections.titlePlaceholder' | t"
            [value]="section.title"
            [disabled]="disabled()"
            [required]="true"
            [error]="errorOf(index, 'title')"
            (valueChange)="replace(index, { title: $event })"
          />
          <generic-textarea
            [label]="'llmGradingRubric.sections.content' | t"
            [placeholder]="'llmGradingRubric.sections.contentPlaceholder' | t"
            [value]="section.content"
            [rows]="4"
            [disabled]="disabled()"
            [required]="true"
            [error]="errorOf(index, 'content')"
            (valueChange)="replace(index, { content: $event })"
          />
          <div class="foot">
            <span class="desc">
              {{ 'llmGradingRubric.sections.id' | t: { id: section.sectionId } }}
            </span>
            <generic-button
              type="button"
              variant="quiet"
              size="sm"
              [disabled]="disabled()"
              (click)="remove(index)"
            >
              {{ 'llmGradingRubric.sections.remove' | t }}
            </generic-button>
          </div>
        </article>
      }

      <div>
        <generic-button
          type="button"
          variant="secondary"
          size="sm"
          [disabled]="disabled() || sections().length >= maxSections"
          (click)="add()"
        >
          {{ 'llmGradingRubric.sections.add' | t }}
        </generic-button>
      </div>
    </section>
  `,
  styleUrl: './grading-plan-instructions.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GradingPlanInstructionsComponent {
  private readonly i18n = inject(I18nPort);

  readonly sections = input.required<readonly LlmGradingInstructionSection[]>();
  /** Issues of the sections (`target: 'section'`). */
  readonly issues = input<readonly PlanIssue[]>([]);
  readonly disabled = input(false);

  /** The whole list after an edit. */
  readonly sectionsChange = output<readonly LlmGradingInstructionSection[]>();

  protected readonly maxSections = PLAN_MAX_SECTIONS;
  protected readonly ids = computed(() => this.sections().map(section => section.sectionId));

  protected errorOf(index: number, field: string): string {
    const issue = this.issues().find(
      candidate => candidate.index === index && candidate.field === field,
    );
    return issue ? planIssueText(this.i18n, issue) : '';
  }

  protected add(): void {
    const sectionId = uniqueIdentifier('section_new', this.ids());
    this.sectionsChange.emit([...this.sections(), { sectionId, title: '', content: '' }]);
  }

  protected remove(index: number): void {
    this.sectionsChange.emit(this.sections().filter((_, position) => position !== index));
  }

  protected replace(index: number, change: Partial<LlmGradingInstructionSection>): void {
    this.sectionsChange.emit(
      this.sections().map((section, position) =>
        position === index ? { ...section, ...change } : section,
      ),
    );
  }
}
