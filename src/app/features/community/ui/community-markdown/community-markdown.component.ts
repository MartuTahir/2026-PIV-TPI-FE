import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  ViewEncapsulation,
  computed,
  inject,
  input,
} from '@angular/core';

import { GenericCodeBlock } from '@2026-p4-fe/ui';

import { I18nPort } from '../../../../core/i18n';

import { type MarkdownHeadingLevel, renderMarkdown } from '../../data-access/markdown-renderer';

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
  private readonly document = inject(DOCUMENT);
  private readonly newTabLabel = inject(I18nPort).translate('community.markdown.opensInNewTab');

  /** The Markdown as the backend stores it. Empty or missing shows nothing. */
  readonly source = input<string | null | undefined>('');

  /**
   * Level of a Markdown `#`: one below the heading this body sits under, so the page keeps one
   * `h1` and skips no level (2 under the page title, 3 under an "Answers" heading).
   */
  readonly topHeadingLevel = input<MarkdownHeadingLevel>(2);

  /**
   * The body is a written document (a challenge statement), not a chat post: a line break inside
   * a paragraph reads as a space, so text wrapped by hand in the editor flows to the width of the
   * page, and the headings keep a visible hierarchy even when they sit deep in the page.
   */
  readonly asDocument = input(false);

  protected readonly segments = computed(() =>
    renderMarkdown(this.source(), {
      topHeadingLevel: this.topHeadingLevel(),
      hardLineBreaks: !this.asDocument(),
      links: { baseUrl: this.document.baseURI, newTabLabel: this.newTabLabel() },
    }),
  );
}
