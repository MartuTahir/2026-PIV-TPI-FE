import { ChangeDetectionStrategy, Component, ElementRef, inject, signal } from '@angular/core';

import { GenericButton } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../../core/i18n';

/** Capture of the arcade scene the help shows, taken from a student's attempt. */
export const ARCADE_PREVIEW_IMAGE = 'assets/theoretical-challenges/arcade/arcade-preview.jpg';

/**
 * A small "?" next to the presentation selector: it opens a short explanation of the arcade
 * mode with a capture of how the student sees it. It closes with the same button, with Escape
 * or with a click outside.
 */
@Component({
  selector: 'app-arcade-help',
  imports: [GenericButton, TPipe],
  template: `
    <generic-button
      class="help-trigger"
      variant="ghost"
      size="sm"
      [iconOnly]="true"
      [ariaLabel]="'myQuiz.composer.arcadeHelp.trigger' | t"
      [attr.aria-expanded]="open()"
      [title]="'myQuiz.composer.arcadeHelp.trigger' | t"
      (click)="toggle()"
    >
      ?
    </generic-button>
    @if (open()) {
      <div
        id="arcade-help-panel"
        class="help-panel"
        role="region"
        [attr.aria-label]="'myQuiz.composer.arcadeHelp.title' | t"
      >
        <p class="help-title">👾 {{ 'myQuiz.composer.arcadeHelp.title' | t }}</p>
        <p class="help-text">{{ 'myQuiz.composer.arcadeHelp.description' | t }}</p>
        <img
          class="help-image"
          [src]="image"
          [alt]="'myQuiz.composer.arcadeHelp.imageAlt' | t"
          width="608"
          height="297"
          loading="lazy"
        />
      </div>
    }
  `,
  styles: `
    :host {
      position: relative;
      display: inline-flex;
    }

    .help-panel {
      position: absolute;
      top: calc(100% + 0.4rem);
      right: 0;
      z-index: 20;
      display: grid;
      gap: 0.5rem;
      width: min(20rem, 90vw);
      padding: 0.75rem;
      border: 1px solid var(--tpi-border);
      border-radius: var(--tpi-radius-md);
      background: var(--tpi-surface);
      box-shadow: 0 0.75rem 1.75rem rgb(0 0 0 / 35%);
    }

    .help-title {
      margin: 0;
      font-weight: 700;
    }

    .help-text {
      margin: 0;
      color: var(--tpi-text-secondary);
      font-size: 0.85rem;
      line-height: 1.4;
    }

    .help-image {
      display: block;
      width: 100%;
      height: auto;
      border: 1px solid var(--tpi-border);
      border-radius: var(--tpi-radius-sm);
      image-rendering: pixelated;
    }
  `,
  host: {
    '(document:click)': 'closeOnOutsideClick($event)',
    '(keydown.escape)': 'closeAndFocus()',
  },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ArcadeHelpComponent {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly open = signal(false);
  readonly image = ARCADE_PREVIEW_IMAGE;

  toggle(): void {
    this.open.update(open => !open);
  }

  closeOnOutsideClick(event: Event): void {
    if (this.open() && !this.host.nativeElement.contains(event.target as Node | null)) {
      this.open.set(false);
    }
  }

  /** Escape closes the help and gives the focus back to its button. */
  closeAndFocus(): void {
    if (!this.open()) return;
    this.open.set(false);
    this.host.nativeElement.querySelector<HTMLElement>('.help-trigger button')?.focus();
  }
}
