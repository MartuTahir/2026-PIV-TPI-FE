import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  ViewEncapsulation,
  computed,
  inject,
  input,
} from '@angular/core';
import { Router } from '@angular/router';

import { GenericCodeBlock } from '@2026-p4-fe/ui';

import { I18nPort } from '../../../../core/i18n';

import { fragmentTarget, internalNavigationTarget } from '../../data-access/internal-link';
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
  // One delegated listener: the links arrive inside [innerHTML], so they cannot carry `routerLink`.
  host: { '(click)': 'onClick($event)' },
})
export class CommunityMarkdownComponent {
  private readonly document = inject(DOCUMENT);
  private readonly router = inject(Router);
  private readonly newTabLabel = inject(I18nPort).translate('community.markdown.opensInNewTab');

  /** The Markdown as the backend stores it. Empty or missing shows nothing. */
  readonly source = input<string | null | undefined>('');

  /**
   * Level of a Markdown `#`: one below the heading this body sits under, so the page keeps one
   * `h1` and skips no level (2 under the page title, 3 under an "Answers" heading).
   */
  readonly topHeadingLevel = input<MarkdownHeadingLevel>(2);

  protected readonly segments = computed(() =>
    renderMarkdown(this.source(), {
      topHeadingLevel: this.topHeadingLevel(),
      links: { baseUrl: this.document.baseURI, newTabLabel: this.newTabLabel() },
    }),
  );

  /**
   * Sends a plain click on a link to a route of the app through the router, and one on a
   * fragment-only link to its element, so neither reloads the document. Any other click on a link
   * is left to the browser.
   */
  protected onClick(event: MouseEvent): void {
    const fragment = fragmentTarget(event);
    if (fragment !== null) {
      event.preventDefault();
      this.document.getElementById(fragment)?.scrollIntoView();
      return;
    }
    const url = internalNavigationTarget(event, this.document.baseURI);
    if (url === null) return;
    event.preventDefault();
    void this.router.navigateByUrl(url);
  }
}
