import {
  ChangeDetectionStrategy,
  Component,
  ViewEncapsulation,
  computed,
  inject,
  input,
} from '@angular/core';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';

import { normalizeDescription } from '../../utils/challenge-html.util';

/**
 * A challenge description as rich text, for the screens that only show it.
 *
 * The create page stores sanitized HTML; descriptions saved before it are plain text and are
 * turned into paragraphs. Either way the markup goes through the challenge sanitizer here
 * (DOMPurify with an allow-list of tags and of inline CSS properties: no scripts, handlers,
 * images, `url()` or positioning). It is then bound as trusted because Angular's own sanitizer
 * would strip every `style` attribute and the student would read the plain text the professor
 * sees styled in the preview. Never bind anything here that did not go through `normalizeDescription`.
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

  private readonly sanitizer = inject(DomSanitizer);

  readonly html = computed<SafeHtml>(() =>
    this.sanitizer.bypassSecurityTrustHtml(normalizeDescription(this.description() ?? '')),
  );
}
