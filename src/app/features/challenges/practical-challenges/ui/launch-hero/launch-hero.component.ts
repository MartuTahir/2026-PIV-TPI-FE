import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';

import {
  GenericBadge,
  GenericBreadcrumb,
  type GenericBreadcrumbItem,
  GenericIcon,
  GenericSkeleton,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../core/i18n';
import {
  Difficulty,
  PracticalChallengeDetail,
} from '../../data-access/practical-challenges.models';

/** One fact about the challenge, shown as a chip. */
export interface LaunchBriefChip {
  readonly label: string;
  readonly tone: 'neutral' | 'success' | 'gold' | 'danger';
  /** Which fact this is, when a screen shows it apart from the others (the summary rows). */
  readonly kind?: 'language' | 'difficulty' | 'modality';
}

/** A place of the trail the student can go back to. */
export type LaunchTrailStep = 'courses' | 'roadmap';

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
      kind: 'language',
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
      kind: 'difficulty',
    });
  }
  chips.push({
    label: labelOrKey(`practicalLabels.modality.${challenge.type}`, challenge.type),
    tone: 'neutral',
    kind: 'modality',
  });
  return chips;
}

/**
 * Presentational header of the launch screens: the trail back to the courses and the unit, what
 * kind of activity this is, the challenge title as the page heading, one line on what comes next
 * and the facts of the challenge as chips. The tile beside it is decorative and carries the first
 * category color, the one this screen gives to the challenge and the app it is solved in.
 */
@Component({
  selector: 'app-launch-hero',
  imports: [GenericBadge, GenericBreadcrumb, GenericIcon, GenericSkeleton, TPipe],
  template: `
    <generic-breadcrumb
      [homeLabel]="'kit.breadcrumb.home' | t"
      [items]="trail()"
      [navLabel]="'attemptLaunch.breadcrumb.label' | t"
      (itemClick)="onTrail($event)"
    />
    <header class="hero">
      <div class="hero-text">
        <p class="hero-eyebrow">{{ 'attemptLaunch.eyebrow' | t }}</p>
        <h1 class="hero-title">
          @if (titleLoading()) {
            <span class="tpi-sr-only">{{ 'attemptLaunch.title' | t }}</span>
            <generic-skeleton variant="title" />
          } @else {
            {{ heading() }}
          }
        </h1>
        @if (showIntro()) {
          <p class="launch-intro">{{ 'attemptLaunch.guideIntro' | t }}</p>
        }
        @if (chipsLoading()) {
          <ul class="brief-chips" aria-busy="true" data-testid="chips-loading">
            @for (placeholder of chipPlaceholders; track placeholder) {
              <li class="brief-chip-skeleton"><generic-skeleton variant="text" /></li>
            }
          </ul>
        } @else if (chips().length > 0) {
          <ul class="brief-chips" [attr.aria-label]="'attemptLaunch.briefChipsLabel' | t">
            @for (chip of chips(); track chip.label) {
              <li>
                <generic-badge
                  size="md"
                  [tone]="chip.tone"
                  [appearance]="chip.tone === 'neutral' ? 'outline' : 'soft'"
                >
                  {{ chip.label }}
                </generic-badge>
              </li>
            }
          </ul>
        }
      </div>
      <span class="hero-tile" aria-hidden="true">
        <generic-icon name="book" [size]="36" />
      </span>
    </header>
  `,
  styleUrl: './launch-hero.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LaunchHeroComponent {
  private readonly i18n = inject(I18nPort);

  /** Challenge title, or the generic one while it is unknown. */
  readonly heading = input('');
  /** The title is still loading: a skeleton holds its place. */
  readonly titleLoading = input(false);
  /** Whether the guidance to launch the desktop app applies (not for a challenge solved inline). */
  readonly showIntro = input(true);
  /** Facts of the challenge (language, difficulty, modality); empty while they are unknown. */
  readonly chips = input<readonly LaunchBriefChip[]>([]);
  /** The facts of the challenge are loading; once they fail the chips are simply omitted. */
  readonly chipsLoading = input(false);
  /** Whether the unit the challenge was opened from is known, so the trail can lead back to it. */
  readonly hasRoadmap = input(false);

  /** The student picked a place of the trail. */
  readonly trailClick = output<LaunchTrailStep>();

  protected readonly chipPlaceholders = [0, 1, 2];
  protected readonly trail = computed((): GenericBreadcrumbItem[] => {
    this.i18n.lang();
    const steps: GenericBreadcrumbItem[] = [
      { id: 'courses', label: this.i18n.t('attemptLaunch.breadcrumb.courses') },
    ];
    if (this.hasRoadmap()) {
      steps.push({ id: 'roadmap', label: this.i18n.t('attemptLaunch.breadcrumb.roadmap') });
    }
    steps.push({ id: 'current', label: this.i18n.t('attemptLaunch.breadcrumb.current') });
    return steps;
  });

  protected onTrail(item: GenericBreadcrumbItem): void {
    if (item.id === 'courses' || item.id === 'roadmap') {
      this.trailClick.emit(item.id);
    }
  }
}
