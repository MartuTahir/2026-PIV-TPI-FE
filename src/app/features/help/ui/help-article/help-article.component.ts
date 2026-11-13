import {
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  input,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';

import { GenericButtonStyle, GenericIcon } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import { HELP_SECTION_ORDER, HelpFeatureDetail } from '../../data-access/help-manual.models';
import { HelpBlockComponent } from '../help-block/help-block.component';

/** Open guide of the manual: purpose, where the screen is, its blocks, an index and related guides. */
@Component({
  selector: 'app-help-article',
  imports: [RouterLink, GenericButtonStyle, GenericIcon, HelpBlockComponent, TPipe],
  templateUrl: './help-article.component.html',
  styleUrl: './help-article.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HelpArticleComponent {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly heading = viewChild.required<ElementRef<HTMLHeadingElement>>('heading');
  private focusedGuide: string | null = null;

  readonly guide = input.required<HelpFeatureDetail>();
  /** Route of the screen the guide describes, already scoped to the organization; null hides the button. */
  readonly screenPath = input<string | null>(null);

  /** The blocks present, in the order of the SDD; a missing one is left out of body and index. */
  readonly sections = computed(() =>
    HELP_SECTION_ORDER.flatMap(type => {
      const block = this.guide().blocks.find(candidate => candidate.type === type);
      return block?.items.length ? [{ block, id: `help-block-${type}` }] : [];
    }),
  );

  constructor() {
    // Opening a guide (or following a related one) moves the focus to its title, as the hand-written
    // guides do: the link that was clicked is gone once the article renders.
    afterRenderEffect(() => {
      const number = this.guide().number;
      if (number !== this.focusedGuide) {
        this.focusedGuide = number;
        this.heading().nativeElement.focus();
      }
    });
  }

  /** Moves the keyboard focus with the scroll, so the index works without a mouse. */
  jump(event: Event, id: string): void {
    event.preventDefault();
    const target = this.host.nativeElement.querySelector<HTMLElement>(`#${id}`);
    if (!target) return;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    target.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth' });
    target.focus({ preventScroll: true });
  }
}
