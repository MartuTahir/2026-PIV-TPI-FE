import {
  ChangeDetectionStrategy,
  Component,
  ViewEncapsulation,
  computed,
  input,
} from '@angular/core';

import { normalizeDescription } from '../../utils/challenge-html.util';

/**
 * A challenge description as rich text, for the screens that only show it.
 *
 * The create page stores sanitized HTML; descriptions saved before it are plain text and are
 * turned into paragraphs. Either way the markup goes through the challenge sanitizer here and is
 * bound with `[innerHTML]`, so Angular sanitizes it again: never mark it as trusted.
 *
 * ```html
 * <app-challenge-description [description]="challenge().description" />
 * ```
 */
@Component({
  selector: 'app-challenge-description',
  template: '<div class="challenge-description-html" [innerHTML]="html()"></div>',
  styleUrl: './challenge-description.component.css',
  // The markup arrives through [innerHTML], so Angular cannot add this component's scoping
  // attribute to it. Every rule in the stylesheet starts with the host selector instead.
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChallengeDescriptionComponent {
  readonly description = input<string | null | undefined>('');

  readonly html = computed(() => normalizeDescription(this.description() ?? ''));
}
