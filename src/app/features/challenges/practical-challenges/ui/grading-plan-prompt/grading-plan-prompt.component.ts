import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericIcon,
  GenericSkeleton,
  GenericTextarea,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../core/i18n';

import { PlanPromptEntry } from '../../data-access/grading-plan.models';
import { promptsMarkdownParts } from '../../data-access/llm-grading-prompt.markdown';
import { normalizePromptInstructions } from '../../data-access/llm-grading-prompt.models';
import { POLICY_ORIGINAL } from '../../data-access/llm-grading-prompt.policy';

/** Whitespace does not make the rules different from the platform's. */
const collapse = (text: string): string => text.replace(/\s+/g, ' ').trim();

/** Longest text of the rules the backend accepts. */
export const PROMPT_INSTRUCTIONS_MAX_LENGTH = 8000;

/** One AI criterion of the plan as the prompt document lists it. */
export interface PlanPromptCriterion {
  readonly itemId: string;
  readonly label: string;
  readonly description: string;
  readonly weight: number;
}

/**
 * The prompt the AI items of a plan will send, as one document. The platform rules are the teacher's
 * to rewrite (Edit); the criteria, the data of each correction and the shape of the answer are
 * completed by the system and stay locked, because the model's answer is read against them. The
 * action that approves is open at any time: on an unsaved or edited prompt it saves the plan and
 * approves it in one step, and approving is explicit and final until the prompt changes again.
 */
@Component({
  selector: 'app-grading-plan-prompt',
  imports: [
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericIcon,
    GenericSkeleton,
    GenericTextarea,
    TPipe,
  ],
  template: `
    <section
      class="prompt"
      data-testid="prompt-panel"
      [attr.aria-label]="'rubricAuthoring.gradingPlan.prompt.title' | t"
    >
      <header class="head">
        @if (showTitle()) {
          <h3 class="title">{{ 'rubricAuthoring.gradingPlan.prompt.title' | t }}</h3>
        }
        <generic-badge size="sm" [tone]="draft() ? 'neutral' : approved() ? 'success' : 'gold'">
          {{
            (draft()
              ? 'rubricAuthoring.gradingPlan.prompt.draft'
              : approved()
                ? 'rubricAuthoring.gradingPlan.prompt.approved'
                : 'rubricAuthoring.gradingPlan.prompt.pending'
            ) | t
          }}
        </generic-badge>
        @if (custom()) {
          <generic-badge size="sm" tone="gold" appearance="outline">
            {{ 'rubricAuthoring.gradingPlan.prompt.custom' | t }}
          </generic-badge>
        }
      </header>

      @if (!first() && loading()) {
        <generic-skeleton variant="card" [lines]="3" />
      } @else if (!first() && failed()) {
        <generic-callout tone="danger" density="compact">
          <p>{{ 'rubricAuthoring.gradingPlan.prompt.loadFailed' | t }}</p>
          <generic-button action variant="secondary" size="sm" (click)="retry.emit()">
            {{ 'rubricAuthoring.retry' | t }}
          </generic-button>
        </generic-callout>
      } @else if (first(); as current) {
        @if (failed()) {
          <!-- The text on screen is the last one that could be read: the editor never goes away. -->
          <generic-callout tone="warning" density="compact">
            <p>{{ 'rubricAuthoring.gradingPlan.prompt.loadFailed' | t }}</p>
            <generic-button action variant="secondary" size="sm" (click)="retry.emit()">
              {{ 'rubricAuthoring.retry' | t }}
            </generic-button>
          </generic-callout>
        }
        <p class="note">
          {{
            (draft()
              ? 'rubricAuthoring.gradingPlan.prompt.draftNote'
              : 'rubricAuthoring.gradingPlan.prompt.note'
            ) | t
          }}
        </p>
        @if (shown().length > 1) {
          <p class="note">{{ 'rubricAuthoring.gradingPlan.prompt.perItemNote' | t }}</p>
        }
        @if (translated() && !custom()) {
          <p class="note">{{ 'llmPromptApproval.policy.note' | t }}</p>
        }

        <div
          class="frame"
          role="region"
          tabindex="0"
          [attr.aria-label]="'llmPromptApproval.document.label' | t"
        >
          @if (editing()) {
            <generic-textarea
              class="rules-editor"
              [label]="'rubricAuthoring.gradingPlan.prompt.editRules' | t"
              [hint]="'rubricAuthoring.gradingPlan.prompt.editRulesHint' | t"
              [rows]="4"
              [maxLength]="maxLength"
              [showCount]="true"
              [value]="typed()"
              (valueChange)="type($event)"
            />
          } @else {
            <div class="text rules" [textContent]="rulesView()"></div>
          }
          @if (draft()) {
            @if (criteria().length > 0) {
              <div
                class="locked"
                [attr.aria-label]="'rubricAuthoring.gradingPlan.prompt.criteriaTitle' | t"
              >
                <p class="locked-note">
                  <generic-icon name="bot" [size]="14" />
                  {{ 'rubricAuthoring.gradingPlan.prompt.criteriaTitle' | t }}
                </p>
                <div class="text" [textContent]="draftCriteriaView()"></div>
                <p class="note">{{ 'rubricAuthoring.gradingPlan.prompt.guidanceNote' | t }}</p>
              </div>
            }
          } @else {
            <div
              class="locked"
              [attr.aria-label]="'rubricAuthoring.gradingPlan.prompt.criteriaTitle' | t"
            >
              <p class="locked-note">
                <generic-icon name="bot" [size]="14" />
                {{ 'rubricAuthoring.gradingPlan.prompt.criteriaTitle' | t }}
              </p>
              <div class="text" [textContent]="parts().rest"></div>
              <p class="note">{{ 'rubricAuthoring.gradingPlan.prompt.guidanceNote' | t }}</p>
            </div>
          }
        </div>

        <footer class="foot">
          <span class="meta">
            {{
              'rubricAuthoring.gradingPlan.prompt.template'
                | t: { version: current.prompt.promptTemplateVersion }
            }}
            @if (approved() && current.prompt.approvedBy) {
              ·
              {{
                'rubricAuthoring.gradingPlan.prompt.approvedBy'
                  | t: { by: current.prompt.approvedBy }
              }}
            }
          </span>
          <span class="actions">
            @if (editing() && custom()) {
              <generic-button type="button" variant="ghost" size="sm" (click)="restore()">
                {{ 'rubricAuthoring.gradingPlan.prompt.restore' | t }}
              </generic-button>
            }
            <generic-button
              type="button"
              variant="secondary"
              size="sm"
              data-testid="prompt-edit"
              [disabled]="approving()"
              (click)="toggleEditing()"
            >
              {{
                (editing()
                  ? 'rubricAuthoring.gradingPlan.prompt.doneEditing'
                  : 'rubricAuthoring.gradingPlan.prompt.edit'
                ) | t
              }}
            </generic-button>
            @if (!approved()) {
              <generic-button
                type="button"
                variant="primary"
                size="sm"
                data-testid="prompt-approve"
                [disabled]="!canApprove() || approving() || confirmOpen()"
                (click)="askApprove()"
              >
                {{
                  (approving()
                    ? 'rubricAuthoring.gradingPlan.prompt.approving'
                    : 'rubricAuthoring.gradingPlan.prompt.approve'
                  ) | t
                }}
              </generic-button>
            }
          </span>
        </footer>
        @if (!approved() && !canApprove()) {
          <p class="note" data-testid="prompt-approve-hint">
            {{ 'rubricAuthoring.gradingPlan.prompt.approveAfterSave' | t }}
          </p>
        }
      }

      @if (confirmOpen()) {
        <!-- Inline: the prompt already lives in a drawer, and overlays are never stacked. -->
        <generic-callout
          tone="warning"
          density="compact"
          data-testid="prompt-approve-confirm"
          [title]="'rubricAuthoring.gradingPlan.prompt.confirmTitle' | t"
        >
          <p>{{ 'rubricAuthoring.gradingPlan.prompt.confirmBody' | t }}</p>
          <div action class="confirm-actions">
            <generic-button
              type="button"
              variant="ghost"
              size="sm"
              data-testid="prompt-approve-cancel"
              (click)="cancelApprove()"
            >
              {{ 'rubricAuthoring.gradingPlan.prompt.confirmNo' | t }}
            </generic-button>
            <generic-button
              type="button"
              variant="primary"
              size="sm"
              data-testid="prompt-approve-yes"
              (click)="approveNow()"
            >
              {{ 'rubricAuthoring.gradingPlan.prompt.confirmYes' | t }}
            </generic-button>
          </div>
        </generic-callout>
      }
    </section>
  `,
  host: {
    '[class.revealing]': 'revealing()',
    tabindex: '-1',
  },
  styleUrl: './grading-plan-prompt.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GradingPlanPromptComponent {
  /** The prompts of every AI item of the plan, in the order of the plan; empty while not loaded. */
  readonly entries = input<readonly PlanPromptEntry[]>([]);
  /** The weight each AI item has in the plan, by item id. */
  readonly weights = input<ReadonlyMap<string, number>>(new Map());
  readonly loading = input(false);
  readonly failed = input(false);
  /** The approval of the pending prompts is in flight. */
  readonly approving = input(false);
  /** The prompt is a live preview of the unsaved plan: approving it saves the plan and approves in one step. */
  readonly draft = input(false);
  /** The base rules the teacher wrote for this plan; null keeps the platform's. */
  readonly instructions = input<string | null>(null);
  /** The AI criteria of the plan, to show them while the prompt is still a draft preview. */
  readonly criteria = input<readonly PlanPromptCriterion[]>([]);
  /** Shows the title; off when a drawer already titles the prompt. */
  readonly showTitle = input(true);

  /** The prompts that still wait for approval, which the button approves together. */
  readonly approve = output<readonly PlanPromptEntry[]>();
  /** The base rules after an edit; null when they went back to the platform's. */
  readonly instructionsChange = output<string | null>();
  readonly retry = output<void>();

  private readonly i18n = inject(I18nPort);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly maxLength = PROMPT_INSTRUCTIONS_MAX_LENGTH;
  readonly editing = signal(false);
  readonly confirmOpen = signal(false);
  /** The panel is being revealed after the teacher followed the prompt action: it flashes once. */
  readonly revealing = signal(false);
  /** The text in the editor while it is open, so a half-written text is never replaced under the cursor. */
  readonly typed = signal('');
  private revealTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    this.destroyRef.onDestroy(() => {
      if (this.revealTimer) clearTimeout(this.revealTimer);
    });
    effect(() => {
      const current = this.entries();
      if (current.length > 0) this.lastEntries.set(current);
    });
    // The editor is exactly as tall as its text: no blank space under it and no scroll of its own.
    effect(() => {
      this.typed();
      if (!this.editing()) return;
      afterNextRender(() => this.fitEditor(), { injector: this.injector });
    });
  }

  /**
   * Brings this panel into view and moves the focus to it, with a short highlight. Used when the
   * teacher follows the prompt action from the blocked exit: the destination is obvious.
   */
  revealNow(): void {
    const element = this.host.nativeElement;
    const reduceMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
    element.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'center' });
    element.focus({ preventScroll: true });
    this.revealing.set(true);
    if (this.revealTimer) clearTimeout(this.revealTimer);
    this.revealTimer = setTimeout(() => this.revealing.set(false), 1600);
  }

  /** Sizes the editor to its content. */
  private fitEditor(): void {
    const field =
      this.host.nativeElement.querySelector<HTMLTextAreaElement>('.rules-editor textarea');
    if (!field) return;
    field.style.height = 'auto';
    field.style.height = `${field.scrollHeight}px`;
  }

  /** The last prompts that could be read, kept while a refresh is on its way or fails. */
  private readonly lastEntries = signal<readonly PlanPromptEntry[]>([]);
  /** What the document shows: the current prompts, or the last ones while there are none. */
  readonly shown = computed(() =>
    this.entries().length > 0 ? this.entries() : this.lastEntries(),
  );

  readonly first = computed(() => this.shown()[0] ?? null);
  readonly pending = computed(() =>
    this.entries().filter(entry => entry.prompt.approvalStatus !== 'APPROVED'),
  );
  readonly approved = computed(() => this.entries().length > 0 && this.pending().length === 0);
  /** Approving is open for any prompt still pending; on a draft it saves the plan first, in the same request. */
  readonly canApprove = computed(() => this.pending().length > 0);
  /** The teacher rewrote the rules, whether the draft carries them or they come from the saved plan. */
  readonly custom = computed(() => {
    if (this.instructions() !== null) return true;
    if (this.draft()) return false;
    const current = this.first();
    const saved = current?.editableInstructions ?? current?.prompt.editableInstructions;
    // `knownDefault` says the platform default is the one this screen knows; it does not say the
    // saved text is that default. Compare the text in force with the default itself.
    return !!saved && collapse(saved) !== collapse(this.originalDefault());
  });

  /**
   * The rules the backend ships, in the language the model receives them in. It never falls back to
   * `systemInstructions`: that text also carries the fixed contract, which is not the teacher's to
   * edit or approve as their own rules.
   */
  private readonly originalDefault = computed(
    () =>
      this.first()?.defaultInstructions ??
      this.first()?.prompt.defaultInstructions ??
      (this.knownDefault() ? POLICY_ORIGINAL.editable : ''),
  );
  /**
   * Whether the platform rules are the ones this screen has a translation of. The saved prompt of a
   * plan carries the whole text, so it is known by the platform text it matches.
   */
  private readonly knownDefault = computed(() => {
    const current = this.first();
    if (!current) return false;
    const defaults = current.defaultInstructions ?? current.prompt.defaultInstructions;
    if (defaults !== undefined) {
      return collapse(defaults) === collapse(POLICY_ORIGINAL.editable);
    }
    return collapse(current.prompt.systemInstructions) === collapse(POLICY_ORIGINAL.base);
  });
  /** The platform rules as the teacher reads them: in the language of the screen when it is translated. */
  private readonly defaultText = computed(() => {
    this.i18n.lang();
    return this.knownDefault()
      ? this.i18n.t('llmPromptApproval.policy.editable').trim()
      : this.originalDefault().trim();
  });
  /**
   * The rules in force, which the editor opens with: the teacher's own text, the exact rules the
   * backend saved, or the platform's. A saved plan answers its editable rules separately, so the
   * editor never reconstructs them from the full prompt.
   */
  readonly editableText = computed(() => {
    const own = this.instructions();
    if (own !== null) return own;
    const current = this.first();
    const saved = current?.editableInstructions ?? current?.prompt.editableInstructions;
    if (!this.draft() && saved) return saved;
    return this.defaultText();
  });

  /**
   * The prompt as text, in the language of the screen: the criteria the AI reads, without the fixed
   * contract or the private guidance. What the teacher approves is the rules plus those criteria.
   */
  readonly parts = computed(() => {
    this.i18n.lang();
    const entries = this.shown();
    return promptsMarkdownParts(
      entries.map(entry => entry.prompt),
      (key, params) => this.i18n.t(key, params),
      index => this.weights().get(entries[index].itemId) ?? null,
      { hideContract: true, hideGuidance: true },
    );
  });

  /** The criteria of the draft, in the same order and shape the saved prompt document uses. */
  readonly draftCriteriaView = computed(() => {
    this.i18n.lang();
    const criteria = this.criteria();
    return (
      '# ' +
      this.i18n.t('llmPromptApproval.document.criteria') +
      '\n\n' +
      criteria
        .map(
          (criterion, index) =>
            `${index + 1}. **${criterion.label}** (${this.i18n.t(
              'llmPromptApproval.criteria.weight',
              {
                weight: criterion.weight,
              },
            )}): ${criterion.description}`,
        )
        .join('\n')
    );
  });

  /** The rules as one read-only block of the document. */
  readonly rulesView = computed(() => {
    this.i18n.lang();
    return '# ' + this.i18n.t('llmPromptApproval.document.rules') + '\n\n' + this.editableText();
  });

  /** The rules on screen are a translation: the model receives the original in English unless they are the teacher's. */
  readonly translated = computed(() => this.knownDefault());

  toggleEditing(): void {
    if (!this.editing()) this.typed.set(this.editableText());
    this.editing.update(open => !open);
  }

  /** An edit of the rules: nothing, or the platform's own text, means the platform's. */
  type(text: string): void {
    this.typed.set(text);
    // Send exactly what the backend stores (`\r\n` to `\n`, outer blanks removed); otherwise the
    // save answers a normalized text and the post-save guard reports it as not stored.
    const normalized = normalizePromptInstructions(text);
    const same = (other: string): boolean => collapse(normalized) === collapse(other);
    this.instructionsChange.emit(
      normalized === '' || same(this.defaultText()) || same(this.originalDefault())
        ? null
        : normalized,
    );
  }

  restore(): void {
    this.typed.set(this.defaultText());
    this.instructionsChange.emit(null);
  }

  /** Shows the inline confirmation and moves the focus to its safe answer. */
  askApprove(): void {
    this.confirmOpen.set(true);
    afterNextRender(
      () =>
        this.host.nativeElement
          .querySelector<HTMLButtonElement>('[data-testid="prompt-approve-cancel"] button')
          ?.focus(),
      { injector: this.injector },
    );
  }

  /** Drops the confirmation without approving anything. */
  cancelApprove(): void {
    this.confirmOpen.set(false);
  }

  approveNow(): void {
    this.confirmOpen.set(false);
    if (this.canApprove()) this.approve.emit(this.pending());
  }
}
