import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';

import { I18nPort, TPipe } from '../../../../../core/i18n';

import {
  ChallengeType,
  Difficulty,
  PROGRAMMING_LANGUAGE_LABELS,
  ProgrammingLanguage,
} from '../../data-access/practical-challenges.models';
import { AttemptMandatoryCondition } from '../../data-access/practical-challenges.models';
import { AttemptRequirementNoticeComponent } from '../attempt-requirement-notice/attempt-requirement-notice.component';
import { MarkdownViewerComponent } from '../markdown-viewer/markdown-viewer.component';

/**
 * Presentational panel with the statement, modality, language and the workspace
 * resources enabled for the student. It never renders correction-reserved
 * content nor the challenge repository references, because none of them is part
 * of its inputs.
 */
@Component({
  selector: 'app-attempt-context-panel',
  imports: [AttemptRequirementNoticeComponent, MarkdownViewerComponent, TPipe],
  template: `
    <section class="context-panel">
      <h2 class="context-panel__title">{{ 'practicalLabels.contextTitle' | t }}</h2>
      <app-markdown-viewer class="context-panel__statement" [source]="statement()" />

      @if (mandatoryCondition(); as condition) {
        <app-attempt-requirement-notice
          [kind]="condition.kind"
          [keepsPassingTests]="keepsPassingTests()"
        />
      }

      <dl class="context-panel__meta">
        <div class="context-panel__item">
          <dt>{{ 'practicalLabels.modalityTerm' | t }}</dt>
          <dd>{{ modalityLabel() }}</dd>
        </div>
        <div class="context-panel__item">
          <dt>{{ 'practicalLabels.languageTerm' | t }}</dt>
          <dd>{{ languageLabel() }}</dd>
        </div>
        @if (difficulty(); as challengeDifficulty) {
          <div class="context-panel__item">
            <dt>{{ 'practicalLabels.difficultyTerm' | t }}</dt>
            <dd>{{ difficultyLabel(challengeDifficulty) }}</dd>
          </div>
        }
      </dl>

      <h3 class="context-panel__subtitle">{{ 'practicalLabels.resources' | t }}</h3>
      @if (hasResources()) {
        <ul class="context-panel__resources">
          @for (resource of resources(); track resource) {
            <li>{{ resource }}</li>
          }
        </ul>
      } @else {
        <p class="context-panel__empty">{{ 'practicalLabels.noResources' | t }}</p>
      }
    </section>
  `,
  styles: [
    `
      :host {
        display: block;
      }

      .context-panel {
        display: grid;
        gap: 1rem;
        padding: 1rem;
        border: 1px solid var(--tpi-border, #e5e7eb);
        border-radius: var(--tpi-radius-md);
        background: var(--tpi-surface, #ffffff);
      }

      .context-panel__title,
      .context-panel__subtitle {
        margin: 0;
      }

      .context-panel__meta {
        display: flex;
        flex-wrap: wrap;
        gap: 1.5rem;
        margin: 0;
      }

      .context-panel__item dt {
        font-size: 0.75rem;
        text-transform: uppercase;
        color: var(--tpi-text-secondary, #4b5563);
      }

      .context-panel__item dd {
        margin: 0;
        font-weight: 600;
      }

      .context-panel__resources {
        display: grid;
        gap: 0.5rem;
        margin: 0;
        padding-left: 1.25rem;
        word-break: break-all;
      }

      .context-panel__empty {
        margin: 0;
        color: var(--tpi-text-secondary, #4b5563);
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AttemptContextPanelComponent {
  private readonly i18n = inject(I18nPort);

  /**
   * Statement of the challenge being solved.
   */
  readonly statement = input.required<string>();

  /**
   * Practical modality configured for the challenge.
   */
  readonly modality = input.required<ChallengeType>();

  /**
   * Programming language of the challenge.
   */
  readonly language = input.required<ProgrammingLanguage | string>();

  /**
   * Difficulty of the challenge, when available.
   */
  readonly difficulty = input<Difficulty | undefined>();

  /**
   * Paths of the workspace files the student is enabled to see, in the same
   * order they were loaded. They are the only resources exposed here: the
   * challenge repository references stay hidden from the student.
   */
  readonly resources = input<readonly string[]>([]);

  /**
   * The mandatory condition the attempt was pinned to when it started, so the student reads the requirement that
   * will really be applied. Absent for every other type.
   */
  readonly mandatoryCondition = input<AttemptMandatoryCondition | null>(null);

  /**
   * Whether the tests that already passed must keep passing. A bug-fixing attempt without a pinned rule version
   * follows the historical rule and is only asked to fix the failing tests.
   */
  readonly keepsPassingTests = computed(() => {
    const condition = this.mandatoryCondition();
    return condition?.kind !== 'BUG_FIXING' || (condition.ruleVersion ?? 0) >= 1;
  });

  /**
   * Human-readable label for the modality.
   */
  readonly modalityLabel = computed(() => {
    this.i18n.lang();
    const key = `practicalLabels.modality.${this.modality()}`;
    return this.i18n.has(key) ? this.i18n.t(key) : this.modality();
  });

  /**
   * Human-readable label for the language.
   */
  readonly languageLabel = computed(
    () => PROGRAMMING_LANGUAGE_LABELS[this.language()] ?? this.language(),
  );

  /**
   * Whether any enabled resource is available to display.
   */
  readonly hasResources = computed(() => this.resources().length > 0);

  /**
   * Human-readable label for a difficulty value.
   * @param difficulty difficulty to label
   * @returns the localized label
   */
  difficultyLabel(difficulty: Difficulty): string {
    this.i18n.lang();
    const key = `practicalLabels.difficulty.${difficulty}`;
    return this.i18n.has(key) ? this.i18n.t(key) : difficulty;
  }
}
