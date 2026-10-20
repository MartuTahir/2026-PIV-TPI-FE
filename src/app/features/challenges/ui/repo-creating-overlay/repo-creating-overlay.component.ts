import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  input,
  signal,
} from '@angular/core';

import { GenericSpinner } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import { MentorPreviewComponent } from '../../../roadmap/ui/mentor-preview/mentor-preview.component';
import { DEFAULT_MENTOR_LOOK } from '../../../roadmap/domain/npc/mentor-look';

export const PHRASE_INTERVAL_MS = 2500;
/** After this long the overlay adds a calmer "taking longer than usual" line. */
export const SLOW_WAIT_MS = 30_000;

export const REPO_CREATING_PHRASE_KEYS: readonly string[] = [
  'repoCreating.phrases.preparing',
  'repoCreating.phrases.compiling',
  'repoCreating.phrases.pouring',
  'repoCreating.phrases.almostThere',
];

/**
 * TEMP: remove once the cached-template integration lands.
 *
 * Loading overlay shown while a GitHub repository is created (~10s). Hernán is rendered in 3D
 * by reusing the roadmap mentor preview, loaded lazily so three.js stays out of the initial bundle.
 */
@Component({
  selector: 'app-repo-creating-overlay',
  imports: [GenericSpinner, MentorPreviewComponent, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './repo-creating-overlay.component.html',
  styleUrl: './repo-creating-overlay.component.css',
})
export class RepoCreatingOverlayComponent {
  /** Optional text that replaces the rotating phrases. */
  readonly message = input<string>();
  /** Name of the challenge being prepared; the line is hidden without it. */
  readonly challengeName = input<string | null>(null);

  protected readonly look = DEFAULT_MENTOR_LOOK;

  protected readonly slow = signal(false);
  private readonly index = signal(0);
  protected readonly phraseKey = computed(
    () => REPO_CREATING_PHRASE_KEYS[this.index() % REPO_CREATING_PHRASE_KEYS.length],
  );

  constructor() {
    const timer = setInterval(() => this.index.update(i => i + 1), PHRASE_INTERVAL_MS);
    const slowTimer = setTimeout(() => this.slow.set(true), SLOW_WAIT_MS);
    inject(DestroyRef).onDestroy(() => {
      clearInterval(timer);
      clearTimeout(slowTimer);
    });
  }
}
