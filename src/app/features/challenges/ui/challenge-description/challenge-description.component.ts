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
 * images, `url()` or positioning), and `sanitizeDescriptionHtml` refuses any output that does not
 * survive a second sanitization unchanged (mXSS guard).
 *
 * It is then bound as trusted, a decision taken on purpose. Angular's own sanitizer strips every
 * `style` attribute, and it cannot keep them: it also drops `data-*` attributes, so a style map by
 * position or attribute would depend on both parsers building the same tree, and a mismatch would
 * put a style on the wrong node. Re-applying styles through CSSOM after the render would also
 * need a second render pass per description. The allow-list has no namespace-switching element
 * (`svg`, `math`), no `noscript`, `style`, `template` or form control, which is where mXSS lives.
 * The repo does not enforce Trusted Types. Never bind anything here that did not go through
 * `normalizeDescription`.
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
