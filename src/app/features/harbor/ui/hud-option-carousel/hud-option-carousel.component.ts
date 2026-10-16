import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  input,
  output,
  viewChild,
} from '@angular/core';

import { GenericButtonStyle } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import type { AvatarOption } from '../../data-access/avatar-options';

/** Scrollable option cards of the avatar editor tray. Only presentation. */
@Component({
  selector: 'app-hud-option-carousel',
  standalone: true,
  imports: [GenericButtonStyle, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="hud-carousel">
      <button
        genericButton
        variant="quiet"
        type="button"
        class="hud-carousel-arrow"
        [title]="'courses.harbor.hud.prevOptions' | t"
        [attr.aria-label]="'courses.harbor.hud.prevOptions' | t"
        (click)="scrollCarousel(-220)"
      >
        <span aria-hidden="true">‹</span>
      </button>

      <div #cardsScroller class="hud-scroller">
        <div class="hud-cards">
          @for (opt of options(); track opt.value) {
            <button
              genericButton
              variant="quiet"
              type="button"
              class="hud-item-card"
              [class.is-selected]="selectedValue() === opt.value"
              [attr.aria-pressed]="selectedValue() === opt.value"
              (click)="optionSelected.emit(opt.value)"
            >
              <span class="hud-item-icon" aria-hidden="true">{{ iconOf()(opt.value) }}</span>
              <span class="hud-item-label">{{ opt.key | t }}</span>
            </button>
          }
        </div>
      </div>

      <button
        genericButton
        variant="quiet"
        type="button"
        class="hud-carousel-arrow"
        [title]="'courses.harbor.hud.nextOptions' | t"
        [attr.aria-label]="'courses.harbor.hud.nextOptions' | t"
        (click)="scrollCarousel(220)"
      >
        <span aria-hidden="true">›</span>
      </button>
    </div>

    @if (announcement(); as announced) {
      <p class="hud-live" aria-live="polite">{{ announced | t }}</p>
    }
  `,
  styles: `
    .hud-carousel {
      display: flex;
      align-items: stretch;
      gap: 0.5rem;
      position: relative;
      width: 100%;
    }
    button.hud-carousel-arrow {
      flex: 0 0 2.25rem;
      height: auto;
      min-height: 4.85rem;
      padding: 0;
      display: flex;
      align-items: center;
      justify-content: center;
      background: var(--hud-glass-alt);
      border: 1px solid var(--hud-border);
      border-radius: 12px;
      color: var(--hud-accent-light);
      font-size: var(--fs-h2);
      font-weight: 300;
      line-height: 1;
      cursor: pointer;
      transition: all 0.15s ease;
      backdrop-filter: blur(8px);
      user-select: none;
      z-index: 2;
    }
    button.hud-carousel-arrow:hover {
      background: var(--hud-accent-bg);
      border-color: var(--hud-accent);
      color: var(--hud-text-bright);
      transform: scale(1.05);
    }
    button.hud-carousel-arrow:active {
      transform: scale(0.95);
    }
    .hud-scroller {
      flex: 1;
      min-width: 0;
      overflow-x: auto;
      overflow-y: hidden;
      padding: 0.25rem 0.35rem 0.5rem;
      scroll-snap-type: x mandatory;
      scroll-behavior: smooth;
      overscroll-behavior-x: contain;
    }
    .hud-scroller::-webkit-scrollbar {
      height: 4px;
    }
    .hud-scroller::-webkit-scrollbar-track {
      background: var(--hud-scrollbar-track);
      border-radius: 999px;
    }
    .hud-scroller::-webkit-scrollbar-thumb {
      background: var(--hud-scrollbar-thumb);
      border-radius: 999px;
    }
    .hud-cards {
      display: flex;
      align-items: stretch;
      gap: 0.65rem;
      width: max-content;
      padding: 0 0.25rem;
    }
    button.hud-item-card {
      flex: 0 0 7.5rem;
      height: auto;
      min-height: 4.85rem;
      white-space: normal;
      scroll-snap-align: center;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      text-align: center;
      gap: 0.35rem;
      padding: 0.55rem 0.5rem;
      box-sizing: border-box;
      overflow: hidden;
      background: var(--hud-glass-card);
      border: 1px solid var(--hud-border-subtle);
      border-radius: 12px;
      color: var(--hud-text-secondary);
      cursor: pointer;
      transition: all 0.18s cubic-bezier(0.16, 1, 0.3, 1);
    }
    button.hud-item-card:hover {
      background: var(--hud-glass-hover);
      border-color: var(--hud-border-hover);
      transform: translateY(-2px);
      box-shadow: var(--hud-shadow-card-hover);
    }
    button.hud-item-card.is-selected {
      background: var(--hud-selected-card-gradient);
      border: 2px solid var(--hud-accent);
      box-shadow: 0 0 14px var(--hud-accent-glow);
      color: var(--hud-accent-light);
      transform: translateY(-2px);
    }
    .hud-item-icon {
      font-size: var(--fs-h2);
      line-height: 1.1;
      flex-shrink: 0;
      filter: drop-shadow(0 2px 4px var(--hud-drop-shadow));
    }
    .hud-item-label {
      font-size: var(--fs-micro);
      font-weight: 700;
      line-height: 1.2;
      word-break: break-word;
      overflow-wrap: anywhere;
      display: -webkit-box;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
      overflow: hidden;
    }
    .hud-live {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
      white-space: nowrap;
    }
    button.hud-carousel-arrow:focus-visible,
    button.hud-item-card:focus-visible {
      outline: 2px solid var(--tpi-warning);
      outline-offset: 2px;
    }
    @media (max-width: 768px) {
      button.hud-item-card {
        flex: 0 0 6.25rem;
        padding: 0.5rem 0.35rem;
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .hud-scroller {
        scroll-behavior: auto;
      }
    }
  `,
})
export class HudOptionCarouselComponent {
  /** Option cards to render. */
  readonly options = input.required<readonly AvatarOption[]>();

  /** Value of the selected option. */
  readonly selectedValue = input.required<string>();

  /** Resolves an icon for an option value. */
  readonly iconOf = input.required<(value: string) => string>();

  /** Announcement key for screen readers, after a pick. */
  readonly announcement = input<string | null>(null);

  /** Emits the picked option value. */
  readonly optionSelected = output<string>();

  private readonly scroller = viewChild<ElementRef<HTMLDivElement>>('cardsScroller');

  protected scrollCarousel(dx: number): void {
    const el = this.scroller()?.nativeElement;
    if (!el) return;
    const reduceMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollBy({ left: dx, behavior: reduceMotion ? 'auto' : 'smooth' });
  }
}
