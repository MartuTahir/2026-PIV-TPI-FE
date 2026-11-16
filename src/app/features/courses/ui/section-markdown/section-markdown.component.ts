import {
  ChangeDetectionStrategy,
  Component,
  ViewEncapsulation,
  inject,
  input,
} from '@angular/core';

import { GenericMarkupView, type GenericMarkupHeadingLevel } from '@2026-p4-fe/ui';

import { I18nPort } from '../../../../core/i18n';

/**
 * Text of a section written in Markdown, drawn by the kit's `generic-markup-view` (the single
 * Markdown renderer of the platform) with the same look wherever a section shows it: the card in
 * the course page and the section's own page.
 */
@Component({
  selector: 'app-section-markdown',
  standalone: true,
  imports: [GenericMarkupView],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './section-markdown.component.css',
  // The heading sizes reach into the kit view, whose own template Angular scopes to the kit. Every
  // rule in the stylesheet starts with the host selector instead.
  encapsulation: ViewEncapsulation.None,
  template: `
    <div class="section-markdown markdown-html">
      <generic-markup-view
        [source]="markdown()"
        [topHeadingLevel]="topHeadingLevel()"
        [newTabLabel]="newTabLabel()"
        [tableLabel]="tableLabel()"
        [footnotesLabel]="footnotesLabel()"
      />
    </div>
  `,
})
export class SectionMarkdownComponent {
  /** The Markdown as the professor wrote it. */
  readonly markdown = input.required<string>();

  /**
   * Level a Markdown `#` takes. It must follow the heading that opens the section in the page,
   * so no level is skipped.
   */
  readonly topHeadingLevel = input<GenericMarkupHeadingLevel>(2);

  private readonly i18n = inject(I18nPort);
  protected readonly newTabLabel = this.i18n.translate('community.markdown.opensInNewTab');
  protected readonly tableLabel = this.i18n.translate('community.markdown.table');
  protected readonly footnotesLabel = this.i18n.translate('community.markdown.footnotes');
}
