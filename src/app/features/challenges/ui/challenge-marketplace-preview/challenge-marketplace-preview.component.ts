import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';

import {
  GenericBadge,
  GenericCallout,
  GenericDisclosure,
  GenericEmptyState,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { HelpHintComponent } from '../../../../core/ui/help-hint/help-hint.component';

import { CHALLENGES_HELP_TOPICS } from '../../help-topics';
import { MarketplacePreview } from '../../types/challenge-marketplace';

const QUESTION_TYPES = new Set([
  'SINGLE_CHOICE',
  'MULTIPLE_CHOICE',
  'TRUE_FALSE',
  'MATCHING',
  'ORDERING',
  'SHORT_ANSWER',
  'NUMERIC',
  'MISSING_WORD',
  'RANDOM_MATCHING',
  'OPEN_ANSWER',
]);

type PreviewEnum = 'correction' | 'quizMode' | 'presentationMode' | 'navigation' | 'levelKind';

const PREVIEW_ENUMS: Record<PreviewEnum, ReadonlySet<string>> = {
  correction: new Set(['IMMEDIATE', 'DEFERRED']),
  quizMode: new Set(['STANDARD', 'WIZARD']),
  presentationMode: new Set(['CLASSIC', 'ARCADE']),
  navigation: new Set(['FREE', 'FORWARD_ONLY']),
  levelKind: new Set(['WALKWAY', 'TOWER']),
};

/** Read-only presentation of the student-visible portion of a published challenge. */
@Component({
  selector: 'app-challenge-marketplace-preview',
  imports: [
    TPipe,
    GenericBadge,
    GenericCallout,
    GenericDisclosure,
    GenericEmptyState,
    GenericTitle,
    HelpHintComponent,
  ],
  templateUrl: './challenge-marketplace-preview.component.html',
  styleUrl: './challenge-marketplace-preview.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChallengeMarketplacePreviewComponent {
  protected readonly help = CHALLENGES_HELP_TOPICS;

  private readonly i18n = inject(I18nPort);

  /** Current shared challenge descriptor returned by the engine. */
  readonly preview = input.required<MarketplacePreview>();
  /** Difficulty translated by the containing catalog page. */
  readonly difficultyLabel = input.required<string>();
  /** Publication date formatted for the current language. */
  readonly sharedAtText = input.required<string>();
  /** Resolved author name; falls back to the preview authorId when missing. */
  readonly authorName = input<string>();
  /** Display author: resolved author name or raw authorId. */
  readonly displayAuthor = computed(() => this.authorName()?.trim() ?? this.preview().authorId);
  /** Null question arrays are treated as an empty preview. */
  readonly questions = computed(() => this.preview().questions ?? []);
  /** The configuration is secondary to the student-visible questions but starts expanded. */
  readonly settingsOpen = signal(true);

  /**
   * Localizes a question type known to the shared question editor. The label
   * lives in the myQuiz dictionary, which another slice owns: when it drops a
   * key, the preview degrades to the unavailable text instead of a raw key.
   */
  questionType(type: string): string {
    const key = `myQuiz.types.${type}`;
    return QUESTION_TYPES.has(type) && this.i18n.has(key)
      ? this.i18n.t(key)
      : this.i18n.t('challengeMarketplace.preview.unknownQuestionType');
  }

  /** Exposes the same safe payload narrowing used by the focused unit tests. */
  visibleOptions(payload: unknown): string[] {
    return previewOptions(payload);
  }

  /** Formats optional points without assuming a fixed locale or decimal precision. */
  formatPoints(points: number | null): string {
    if (points === null || !Number.isFinite(points)) {
      return this.i18n.t('challengeMarketplace.unavailable');
    }
    const locale = this.i18n.lang() === 'es' ? 'es-AR' : 'en-GB';
    return new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(points);
  }

  /** Localizes a contract enum and degrades safely if the engine adds a value later. */
  previewEnum(group: PreviewEnum, value: string | null): string {
    if (!value || !PREVIEW_ENUMS[group].has(value)) {
      return this.i18n.t('challengeMarketplace.unavailable');
    }
    return this.i18n.t(`challengeMarketplace.preview.${group}.${value}`);
  }
}

/** Reads only a string array from the open-ended payload; no arbitrary JSON is rendered as HTML. */
export function previewOptions(payload: unknown): string[] {
  if (typeof payload !== 'object' || payload === null || !('options' in payload)) {
    return [];
  }
  const options = payload.options;
  return Array.isArray(options)
    ? options.filter((option): option is string => typeof option === 'string')
    : [];
}
