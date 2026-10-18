import {
  ChangeDetectionStrategy,
  Component,
  ViewEncapsulation,
  computed,
  input,
} from '@angular/core';

import { GenericCodeBlock } from '@2026-p4-fe/ui';

import { MarkdownHeadingLevel, renderMarkdown } from '../../data-access/markdown-renderer';

/**
 * Shows a post body written in Markdown (a question, an answer, the preview of the editor). Raw
 * HTML in the body is shown as text, scripts and `javascript:` links never run, and each code block
 * is a `generic-code-block` with its copy button.
 *
 * ```html
 * <app-community-markdown [source]="question().body" />
 * <app-community-markdown [source]="answer.body" [topHeadingLevel]="3" />
 * ```
 */
@Component({
  selector: 'app-community-markdown',
  imports: [GenericCodeBlock],
  templateUrl: './community-markdown.component.html',
  styleUrl: './community-markdown.component.css',
  // The body arrives through [innerHTML], so Angular cannot add this component's scoping
  // attribute to it. Every rule in the stylesheet starts with the host selector instead.
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CommunityMarkdownComponent {
  /** The Markdown as the backend stores it. Empty or missing shows nothing. */
  readonly source = input<string | null | undefined>('');

  /**
   * Level of a Markdown `#`: one below the heading this body sits under, so the page keeps one
   * `h1` and skips no level (2 under the page title, 3 under an "Answers" heading).
   */
  readonly topHeadingLevel = input<MarkdownHeadingLevel>(2);

  protected readonly segments = computed(() =>
    renderMarkdown(this.source(), { topHeadingLevel: this.topHeadingLevel() }),
  );
}
