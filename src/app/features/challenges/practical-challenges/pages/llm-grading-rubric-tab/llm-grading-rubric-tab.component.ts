import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  input,
  linkedSignal,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericInput,
  GenericSkeleton,
  GenericTextarea,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../core/i18n';
import { ToastService } from '../../../../../core/services/toast.service';

import {
  LLM_RUBRIC_WEIGHT_TOTAL,
  LlmGradingRubric,
  LlmGradingRubricRequest,
  LlmRubricDraft,
  LlmRubricIssue,
  criterionIdFrom,
  draftOf,
  requestOf,
  uniqueCriterionId,
  uniqueSectionId,
  validateLlmRubric,
  weightsTotal,
} from '../../data-access/llm-grading-rubric.models';
import {
  LlmGradingRubricService,
  LlmRubricWriteError,
} from '../../data-access/llm-grading-rubric.service';
import { WriteHttpError } from '../../data-access/write-http-error';

/**
 * Editor of the challenge-owned LLM grading rubric: public criteria with weights and private
 * instruction sections. It only mounts when the course has AI enabled and the challenge evaluator
 * is `LLM`, so the internal rubric editor keeps its own flow untouched.
 *
 * A `204` from the backend means "no rubric selected yet": the tab starts from the editable
 * template instead of reporting an error. Weights must add up to exactly 100 before the save is
 * enabled, and the private sections never leave the teacher's read.
 */
@Component({
  selector: 'app-llm-grading-rubric-tab',
  imports: [
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericInput,
    GenericSkeleton,
    GenericTextarea,
    TPipe,
  ],
  template: `
    <section class="llm-rubric" [attr.aria-busy]="loading()">
      <header class="llm-heading">
        <h2>{{ 'llmGradingRubric.title' | t }}</h2>
        <p>{{ 'llmGradingRubric.intro' | t }}</p>
        @if (savedRubric(); as saved) {
          <p class="version">
            <generic-badge tone="success" size="sm">
              {{ 'llmGradingRubric.version' | t: { version: saved.rubricVersion } }}
            </generic-badge>
            <span class="muted">
              {{ 'llmGradingRubric.templateVersion' | t: { version: saved.promptTemplateVersion } }}
            </span>
          </p>
        }
      </header>

      @if (loading()) {
        <generic-skeleton variant="card" [lines]="6" />
      } @else if (loadFailed()) {
        <generic-callout tone="danger" [title]="'llmGradingRubric.errors.load' | t">
          <p>{{ 'llmGradingRubric.errors.loadBody' | t }}</p>
          <generic-button action variant="secondary" size="sm" (click)="reload()">
            {{ 'llmGradingRubric.errors.retry' | t }}
          </generic-button>
        </generic-callout>
      } @else if (draft(); as form) {
        @if (!configured()) {
          <generic-callout tone="info" [title]="'llmGradingRubric.notConfiguredTitle' | t">
            {{ 'llmGradingRubric.notConfiguredBody' | t }}
          </generic-callout>
        }

        <form class="llm-form" novalidate (submit)="save($event)">
          <fieldset class="criteria" [disabled]="saving()">
            <legend>{{ 'llmGradingRubric.criteria.title' | t }}</legend>
            <p class="hint">{{ 'llmGradingRubric.criteria.hint' | t }}</p>

            @if (form.criteria.length === 0) {
              <p class="muted">{{ 'llmGradingRubric.criteria.empty' | t }}</p>
            }

            @for (criterion of form.criteria; track criterion.criterionId; let index = $index) {
              <article class="criterion" [attr.data-criterion]="criterion.criterionId">
                <div class="criterion-grid">
                  <generic-input
                    [label]="'llmGradingRubric.criteria.label' | t"
                    [placeholder]="'llmGradingRubric.criteria.labelPlaceholder' | t"
                    [value]="criterion.label"
                    [disabled]="saving()"
                    [required]="true"
                    [error]="messageFor('criteria', index)"
                    (valueChange)="changeLabel(index, $event)"
                  />
                  <generic-input
                    type="number"
                    inputmode="decimal"
                    [label]="'llmGradingRubric.criteria.weight' | t"
                    [hint]="'llmGradingRubric.criteria.weightHint' | t"
                    [value]="criterion.weight"
                    [step]="0.01"
                    [min]="0.01"
                    [max]="100"
                    [disabled]="saving()"
                    [required]="true"
                    [error]="messageFor('weights', index)"
                    (valueChange)="changeWeight(index, $event)"
                  />
                </div>
                <generic-textarea
                  [label]="'llmGradingRubric.criteria.description' | t"
                  [placeholder]="'llmGradingRubric.criteria.descriptionPlaceholder' | t"
                  [hint]="'llmGradingRubric.criteria.descriptionHint' | t"
                  [value]="criterion.description"
                  [rows]="2"
                  [disabled]="saving()"
                  [required]="true"
                  (valueChange)="changeDescription(index, $event)"
                />
                <div class="criterion-footer">
                  <span class="criterion-id">
                    {{ 'llmGradingRubric.criteria.id' | t: { id: criterion.criterionId } }}
                  </span>
                  <generic-button
                    variant="quiet"
                    size="sm"
                    [disabled]="saving()"
                    (click)="removeCriterion(index)"
                  >
                    {{ 'llmGradingRubric.criteria.remove' | t }}
                  </generic-button>
                </div>
              </article>
            }

            <generic-button
              variant="secondary"
              size="sm"
              [disabled]="saving()"
              (click)="addCriterion()"
            >
              {{ 'llmGradingRubric.criteria.add' | t }}
            </generic-button>

            <p class="total" [class.total-wrong]="total() !== weightTotal">
              {{ 'llmGradingRubric.weights.total' | t: { total: total(), expected: weightTotal } }}
            </p>
            @if (weightIssue(); as issue) {
              <generic-callout tone="warning" density="compact" [title]="messageOf(issue)" />
            }
          </fieldset>

          <fieldset class="sections" [disabled]="saving()">
            <legend>{{ 'llmGradingRubric.sections.title' | t }}</legend>
            <p class="hint">{{ 'llmGradingRubric.sections.hint' | t }}</p>
            <generic-badge tone="gold" size="sm" appearance="outline">
              {{ 'llmGradingRubric.sections.private' | t }}
            </generic-badge>

            @if (form.sections.length === 0) {
              <p class="muted">{{ 'llmGradingRubric.sections.empty' | t }}</p>
            }

            @for (section of form.sections; track section.sectionId; let index = $index) {
              <article class="section" [attr.data-section]="section.sectionId">
                <generic-input
                  [label]="'llmGradingRubric.sections.titleLabel' | t"
                  [placeholder]="'llmGradingRubric.sections.titlePlaceholder' | t"
                  [value]="section.title"
                  [disabled]="saving()"
                  [required]="true"
                  [error]="messageFor('sections', index)"
                  (valueChange)="changeSectionTitle(index, $event)"
                />
                <generic-textarea
                  [label]="'llmGradingRubric.sections.content' | t"
                  [placeholder]="'llmGradingRubric.sections.contentPlaceholder' | t"
                  [value]="section.content"
                  [rows]="4"
                  [disabled]="saving()"
                  [required]="true"
                  (valueChange)="changeSectionContent(index, $event)"
                />
                <div class="section-footer">
                  <span class="criterion-id">
                    {{ 'llmGradingRubric.sections.id' | t: { id: section.sectionId } }}
                  </span>
                  <generic-button
                    variant="quiet"
                    size="sm"
                    [disabled]="saving()"
                    (click)="removeSection(index)"
                  >
                    {{ 'llmGradingRubric.sections.remove' | t }}
                  </generic-button>
                </div>
              </article>
            }

            <generic-button
              variant="secondary"
              size="sm"
              [disabled]="saving()"
              (click)="addSection()"
            >
              {{ 'llmGradingRubric.sections.add' | t }}
            </generic-button>
          </fieldset>

          <footer class="llm-actions">
            <p class="pending">
              @if (pendingChanges() > 0) {
                {{ 'llmGradingRubric.pendingChanges' | t: { count: pendingChanges() } }}
              } @else {
                {{ 'llmGradingRubric.noChanges' | t }}
              }
            </p>
            <div class="buttons">
              <generic-button
                variant="ghost"
                [disabled]="saving() || pendingChanges() === 0"
                (click)="reset()"
              >
                {{ 'llmGradingRubric.discard' | t }}
              </generic-button>
              <generic-button type="submit" variant="primary" [disabled]="!canSave()">
                {{ (saving() ? 'llmGradingRubric.saving' : 'llmGradingRubric.save') | t }}
              </generic-button>
            </div>
          </footer>
        </form>
      }
    </section>
  `,
  styles: `
    :host {
      display: block;
      min-width: 0;
    }

    .llm-heading h2 {
      margin: 0 0 0.25rem;
    }

    .llm-heading p {
      margin: 0 0 0.75rem;
      color: var(--tpi-text-secondary);
    }

    .version {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      flex-wrap: wrap;
    }

    .llm-form {
      display: grid;
      gap: 1.25rem;
      margin-top: 1rem;
    }

    fieldset {
      display: grid;
      gap: 0.85rem;
      margin: 0;
      padding: 1rem;
      border: 1px solid var(--tpi-border);
      border-radius: var(--tpi-radius-md);
    }

    legend {
      padding: 0 0.35rem;
      font-weight: 600;
    }

    .hint,
    .muted,
    .criterion-id {
      margin: 0;
      color: var(--tpi-text-secondary);
    }

    .criterion,
    .section {
      display: grid;
      gap: 0.65rem;
      padding: 0.85rem;
      border: 1px solid var(--tpi-border);
      border-radius: var(--tpi-radius-sm);
      background: var(--tpi-surface-subtle);
    }

    .criterion-grid {
      display: grid;
      grid-template-columns: minmax(0, 2fr) minmax(8rem, 1fr);
      gap: 0.75rem;
    }

    .criterion-footer,
    .section-footer {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.5rem;
      flex-wrap: wrap;
    }

    .total {
      margin: 0;
      font-weight: 600;
    }

    .total-wrong {
      color: var(--tpi-danger-text);
    }

    .llm-actions {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 1rem;
      flex-wrap: wrap;
    }

    .pending {
      margin: 0;
      color: var(--tpi-text-secondary);
    }

    .buttons {
      display: flex;
      gap: 0.5rem;
    }

    @media (max-width: 48rem) {
      .criterion-grid {
        grid-template-columns: minmax(0, 1fr);
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LlmGradingRubricTabComponent {
  readonly challengeId = input.required<string>();

  private readonly service = inject(LlmGradingRubricService);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nPort);
  private readonly destroyRef = inject(DestroyRef);

  readonly weightTotal = LLM_RUBRIC_WEIGHT_TOTAL;

  readonly rubric = this.service.rubric(() => this.challengeId());
  /** Only a challenge without a stored rubric (a 204) needs the template to start from. */
  readonly template = this.service.templateResource(
    () => this.rubric.hasValue() && this.rubric.value() === null,
  );

  readonly loading = computed(() => {
    if (this.rubric.error() || this.template.error()) return false;
    if (!this.rubric.hasValue()) return true;
    // A 204 starts from the template, so the screen waits for it before showing the form.
    return this.rubric.value() === null && !this.template.hasValue();
  });
  readonly loadFailed = computed(() => !!this.rubric.error() || !!this.template.error());
  /** A 204 means "not configured": it is a valid state, not a failure. */
  readonly configured = computed(() => this.rubric.hasValue() && this.rubric.value() !== null);
  readonly savedRubric = computed(() => (this.rubric.hasValue() ? this.rubric.value() : null));

  /** Stored content, or the editable default when the challenge has none yet. */
  private readonly base = computed(() => {
    if (!this.rubric.hasValue()) return null;
    const stored = this.rubric.value();
    if (stored) return stored;
    return this.template.hasValue() ? this.template.value() : null;
  });

  readonly draft = linkedSignal<
    LlmGradingRubric | LlmGradingRubricRequest | null,
    LlmRubricDraft | null
  >({
    source: () => this.base(),
    computation: (base, previous) => (base ? draftOf(base) : (previous?.value ?? null)),
  });

  readonly saving = signal(false);

  readonly total = computed(() => weightsTotal(this.draft()?.criteria ?? []));

  private readonly issues = computed<readonly LlmRubricIssue[]>(() => {
    const draft = this.draft();
    return draft ? validateLlmRubric(draft) : [];
  });

  /** The issue that explains the running total, if any. */
  readonly weightIssue = computed(
    () => this.issues().find(issue => issue.field === 'weights' && issue.index === null) ?? null,
  );

  /** How many fields differ from the stored (or template) rubric. */
  readonly pendingChanges = computed(() => {
    const base = this.base();
    const draft = this.draft();
    if (!base || !draft) return 0;
    const stored = draftOf(base);
    let changed = 0;

    const byId = new Map(stored.criteria.map(criterion => [criterion.criterionId, criterion]));
    for (const criterion of draft.criteria) {
      const original = byId.get(criterion.criterionId);
      if (!original) {
        changed++;
        continue;
      }
      byId.delete(criterion.criterionId);
      if (original.label !== criterion.label) changed++;
      if (original.description !== criterion.description) changed++;
      if (original.weight !== criterion.weight) changed++;
    }
    changed += byId.size;

    const sectionsById = new Map(stored.sections.map(section => [section.sectionId, section]));
    for (const section of draft.sections) {
      const original = sectionsById.get(section.sectionId);
      if (!original) {
        changed++;
        continue;
      }
      sectionsById.delete(section.sectionId);
      if (original.title !== section.title) changed++;
      if (original.content !== section.content) changed++;
    }
    changed += sectionsById.size;

    return changed;
  });

  /** An unconfigured challenge may store the template exactly as it comes. */
  readonly canSave = computed(
    () =>
      !this.saving() &&
      (this.pendingChanges() > 0 || !this.configured()) &&
      this.issues().length === 0,
  );

  /** Message of the first issue of a row, shown as the field error. */
  messageFor(field: LlmRubricIssue['field'], index: number): string {
    const issue = this.issues().find(item => item.field === field && item.index === index);
    return issue ? this.messageOf(issue) : '';
  }

  messageOf(issue: LlmRubricIssue): string {
    return this.i18n.t(`llmGradingRubric.validation.${issue.key}`, issue.params);
  }

  addCriterion(): void {
    const draft = this.draft();
    if (!draft || this.saving()) return;
    const used = draft.criteria.map(criterion => criterion.criterionId);
    this.patch({
      criteria: [
        ...draft.criteria,
        {
          criterionId: uniqueCriterionId(criterionIdFrom(''), used),
          label: '',
          description: '',
          weight: '0',
        },
      ],
    });
  }

  removeCriterion(index: number): void {
    const draft = this.draft();
    if (!draft || this.saving()) return;
    this.patch({ criteria: draft.criteria.filter((_, position) => position !== index) });
  }

  changeLabel(index: number, label: string): void {
    const draft = this.draft();
    if (!draft) return;
    // The identifier is what the backend stores and the feedback refers to: renaming the visible
    // label keeps it, so editing a label never breaks a criterion already published.
    this.replaceCriterion(index, { ...draft.criteria[index], label });
  }

  changeDescription(index: number, description: string): void {
    const draft = this.draft();
    if (!draft) return;
    this.replaceCriterion(index, { ...draft.criteria[index], description });
  }

  changeWeight(index: number, weight: string): void {
    const draft = this.draft();
    if (!draft) return;
    this.replaceCriterion(index, { ...draft.criteria[index], weight });
  }

  addSection(): void {
    const draft = this.draft();
    if (!draft || this.saving()) return;
    const used = draft.sections.map(section => section.sectionId);
    this.patch({
      sections: [
        ...draft.sections,
        {
          sectionId: uniqueSectionId('section_new', used),
          title: '',
          content: '',
        },
      ],
    });
  }

  removeSection(index: number): void {
    const draft = this.draft();
    if (!draft || this.saving()) return;
    this.patch({ sections: draft.sections.filter((_, position) => position !== index) });
  }

  changeSectionTitle(index: number, title: string): void {
    const draft = this.draft();
    if (!draft) return;
    this.replaceSection(index, { ...draft.sections[index], title });
  }

  changeSectionContent(index: number, content: string): void {
    const draft = this.draft();
    if (!draft) return;
    this.replaceSection(index, { ...draft.sections[index], content });
  }

  reload(): void {
    this.rubric.reload();
    this.template.reload();
  }

  /** Goes back to the stored rubric, or to the template when there is none. */
  reset(): void {
    if (this.saving()) return;
    const base = this.base();
    this.draft.set(base ? draftOf(base) : null);
  }

  save(event?: Event): void {
    event?.preventDefault();
    const draft = this.draft();
    if (!draft || !this.canSave()) return;

    this.saving.set(true);
    this.service
      .save(this.challengeId(), requestOf(draft))
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: saved => {
          this.saving.set(false);
          this.rubric.set(saved);
          this.toast.success(this.i18n.t('llmGradingRubric.saved'));
        },
        error: (failure: unknown) => {
          this.saving.set(false);
          this.toast.error(
            this.i18n.t(
              failure instanceof LlmRubricWriteError && failure.status === 403
                ? 'llmGradingRubric.errors.forbidden'
                : 'llmGradingRubric.errors.save',
            ),
            failure instanceof WriteHttpError && failure.status === 400
              ? failure.detail
              : undefined,
          );
        },
      });
  }

  private replaceCriterion(index: number, criterion: LlmRubricDraft['criteria'][number]): void {
    const draft = this.draft();
    if (!draft) return;
    this.patch({
      criteria: draft.criteria.map((item, position) => (position === index ? criterion : item)),
    });
  }

  private replaceSection(index: number, section: LlmRubricDraft['sections'][number]): void {
    const draft = this.draft();
    if (!draft) return;
    this.patch({
      sections: draft.sections.map((item, position) => (position === index ? section : item)),
    });
  }

  private patch(change: Partial<LlmRubricDraft>): void {
    const draft = this.draft();
    if (draft) this.draft.set({ ...draft, ...change });
  }
}
