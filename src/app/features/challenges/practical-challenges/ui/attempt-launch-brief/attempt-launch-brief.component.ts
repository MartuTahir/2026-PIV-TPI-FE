import { ChangeDetectionStrategy, Component, input } from '@angular/core';

import { GenericBadge, GenericCallout, GenericCard, GenericSkeleton } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../core/i18n';
import {
  Difficulty,
  PracticalChallengeDetail,
} from '../../data-access/practical-challenges.models';
import { MarkdownViewerComponent } from '../markdown-viewer/markdown-viewer.component';

/** One fact about the challenge, shown as a chip. */
export interface LaunchBriefChip {
  readonly label: string;
  readonly tone: 'neutral' | 'success' | 'gold' | 'danger';
}

const DIFFICULTY_TONES: Record<Difficulty, LaunchBriefChip['tone']> = {
  [Difficulty.Basic]: 'success',
  [Difficulty.Medium]: 'gold',
  [Difficulty.Advanced]: 'danger',
};

/**
 * Language, difficulty and modality of a challenge as brief chips. Shared by the preparing and the
 * attempt launch pages, so both describe the challenge the same way.
 * @param i18n translator of the page
 * @param challenge the challenge, once read
 * @param languageLabel display label of the challenge language, from the language catalog
 * @returns the chips, in display order
 */
export function challengeBriefChips(
  i18n: I18nPort,
  challenge: PracticalChallengeDetail,
  languageLabel: string,
): readonly LaunchBriefChip[] {
  const labelOrKey = (key: string, fallback: string): string =>
    i18n.has(key) ? i18n.t(key) : fallback;
  const chips: LaunchBriefChip[] = [
    {
      label: languageLabel,
      tone: 'neutral',
    },
  ];
  if (challenge.difficulty) {
    chips.push({
      label: i18n.t('attemptLaunch.difficultyChip', {
        level: labelOrKey(
          `practicalLabels.difficulty.${challenge.difficulty}`,
          challenge.difficulty,
        ),
      }),
      tone: DIFFICULTY_TONES[challenge.difficulty] ?? 'neutral',
    });
  }
  chips.push({
    label: labelOrKey(`practicalLabels.modality.${challenge.type}`, challenge.type),
    tone: 'neutral',
  });
  return chips;
}

/**
 * Presentational summary of what the student has to solve: the facts of the challenge as chips,
 * the deadline as a sentence and the full statement. The statement is plain text shown whole, never
 * truncated, unless the challenge type authors it as Markdown, which is then rendered. While it loads a skeleton stands in, and when it could not be read a non-blocking
 * notice takes its place, because the launch flow must work without it.
 */
@Component({
  selector: 'app-attempt-launch-brief',
  imports: [
    GenericBadge,
    GenericCallout,
    GenericCard,
    GenericSkeleton,
    MarkdownViewerComponent,
    TPipe,
  ],
  template: `
    <generic-card>
      <section class="brief" aria-labelledby="launch-brief-title">
        @if (chipsLoading() || chips().length > 0 || deadlineText()) {
          <div class="brief__meta">
            @if (chipsLoading()) {
              <ul class="brief__chips" aria-busy="true" data-testid="chips-loading">
                @for (placeholder of chipPlaceholders; track placeholder) {
                  <li class="brief__chip-skeleton"><generic-skeleton variant="text" /></li>
                }
              </ul>
            } @else if (chips().length > 0) {
              <ul class="brief__chips" [attr.aria-label]="'attemptLaunch.briefChipsLabel' | t">
                @for (chip of chips(); track chip.label) {
                  <li>
                    <generic-badge [tone]="chip.tone">{{ chip.label }}</generic-badge>
                  </li>
                }
              </ul>
            }
            @if (deadlineText(); as deadline) {
              <!-- Plain text on purpose: it is never inside a live region. -->
              <p class="brief__deadline" data-testid="deadline">{{ deadline }}</p>
            }
          </div>
        }

        <h2 id="launch-brief-title" class="brief__title">
          {{ 'practicalLabels.contextTitle' | t }}
        </h2>
        @if (loading()) {
          <div aria-busy="true" data-testid="statement-loading">
            <generic-skeleton variant="text" [lines]="4" />
          </div>
        } @else if (failed()) {
          <generic-callout tone="warning" [title]="'attemptLaunch.statementErrorTitle' | t">
            <p>{{ 'attemptLaunch.statementErrorBody' | t }}</p>
          </generic-callout>
        } @else if (statement()) {
          @if (markdown()) {
            <app-markdown-viewer
              class="brief__statement brief__statement--markdown"
              data-testid="statement"
              [source]="statement() ?? ''"
            />
          } @else {
            <p class="brief__statement" data-testid="statement">{{ statement() }}</p>
          }
        }
      </section>
    </generic-card>
  `,
  styles: [
    `
      :host {
        display: block;
        min-width: 0;
      }

      .brief {
        display: flex;
        flex-direction: column;
        gap: 0.875rem;
        min-width: 0;
      }

      .brief__meta {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 0.625rem 1.25rem;
      }

      .brief__chips {
        display: flex;
        flex-wrap: wrap;
        gap: 0.375rem;
        margin: 0;
        padding: 0;
        list-style: none;
      }

      .brief__chip-skeleton {
        width: 5.5rem;
      }

      .brief__deadline {
        margin: 0;
        font-size: 0.875rem;
        font-variant-numeric: tabular-nums;
        color: var(--tpi-text-secondary);
      }

      .brief__title {
        margin: 0;
        font-size: 1.125rem;
      }

      .brief__statement {
        margin: 0;
        max-width: 72ch;
        line-height: 1.65;
        white-space: pre-wrap;
        overflow-wrap: anywhere;
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AttemptLaunchBriefComponent {
  /** Facts of the challenge (language, difficulty, modality); empty while they are unknown. */
  readonly chips = input<readonly LaunchBriefChip[]>([]);
  /** The deadline as a sentence, or null without a deadline. */
  readonly deadlineText = input<string | null>(null);
  /** Statement of the challenge, plain text unless `markdown` is set. */
  readonly statement = input<string | null>(null);
  /** The statement is Markdown (with Mermaid diagrams) and is rendered instead of shown as typed. */
  readonly markdown = input(false);
  /** The statement is still loading. */
  readonly loading = input(false);
  /** The statement could not be read. */
  readonly failed = input(false);
  /** The facts of the challenge are loading; once they fail the chips are simply omitted. */
  readonly chipsLoading = input(false);

  protected readonly chipPlaceholders = [0, 1, 2];
}
