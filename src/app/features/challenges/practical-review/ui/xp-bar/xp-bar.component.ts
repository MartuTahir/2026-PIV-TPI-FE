import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';

import { I18nPort, TPipe } from '../../../../../core/i18n';

/** Prefix of every text of the XP bar. */
const KEY = 'practicalReview.outcome.bar';

/** One section of the XP bar: a criterion or a boost, as wide as the XP it added. */
export interface XpBarSegment {
  readonly id: string;
  readonly name: string;
  readonly xp: number;
  readonly xpText: string;
  readonly color: string;
  readonly striped: boolean;
}

/** One group label above the XP bar (Criterios / Boosts). */
export interface XpBarGroup {
  readonly key: 'criteria' | 'boosts';
  readonly label: string;
  readonly xp: number;
  readonly xpText: string;
}

/** Event emitted when the user activates a segment or its floating active label. */
export interface XpBarTarget {
  readonly id: string;
  readonly kind: 'criterion' | 'boost';
}

/**
 * Shared stacked XP bar used in both the summary and delivery-review tabs.
 * Hover or focus on a segment reveals its floating active label; activating a segment or its
 * active label navigates to the corresponding criterion row or boost entry. Legend chips are
 * purely informative.
 */
@Component({
  selector: 'app-xp-bar',
  imports: [TPipe],
  templateUrl: './xp-bar.component.html',
  styleUrl: './xp-bar.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class XpBarComponent {
  private readonly i18n = inject(I18nPort);

  readonly segments = input.required<readonly XpBarSegment[]>();
  readonly groups = input<readonly XpBarGroup[]>([]);
  readonly fillPercent = input<number | null>(null);
  readonly ariaLabel = input('');
  readonly animationActive = input(false);
  readonly animationKey = input<string | null>(null);
  readonly interactive = input(true);

  readonly segmentActivated = output<XpBarTarget>();

  readonly hoveredId = signal<string | null>(null);
  readonly focusedId = signal<string | null>(null);
  readonly animatedId = signal<string | null>(null);
  readonly isBarAnimated = signal(false);

  private sequenceTimers: ReturnType<typeof setTimeout>[] = [];
  private lastAnimatedSignature: string | null = null;

  readonly activeSegment = computed(() => {
    const activeId = this.hoveredId() ?? this.focusedId() ?? this.animatedId();
    if (!activeId) return null;
    return this.segments().find(segment => segment.id === activeId) ?? null;
  });

  readonly activeSegmentCenter = computed(() => {
    const active = this.activeSegment();
    if (!active) return 50;
    const segments = this.segments();
    const total = segments.reduce((sum, segment) => sum + Math.max(0, segment.xp), 0);
    if (total <= 0) return 50;
    let before = 0;
    for (const segment of segments) {
      const value = Math.max(0, segment.xp);
      if (segment.id === active.id) {
        const fillScale = (this.fillPercent() ?? 100) / 100;
        return ((before + value / 2) / total) * 100 * fillScale;
      }
      before += value;
    }
    return 50;
  });

  private readonly animationEffect = effect(onCleanup => {
    const active = this.animationActive();
    const key = this.animationKey();
    const segments = this.segments();
    if (!active) {
      this.lastAnimatedSignature = null;
      this.hoveredId.set(null);
      this.focusedId.set(null);
      this.clearSequence();
      this.isBarAnimated.set(false);
      return;
    }
    if (segments.length === 0) {
      this.clearSequence();
      this.isBarAnimated.set(false);
      return;
    }

    const signature = `${key ?? ''}::${segments.map(segment => segment.id).join(',')}`;
    if (signature === this.lastAnimatedSignature) return;
    this.lastAnimatedSignature = signature;

    this.hoveredId.set(null);
    this.focusedId.set(null);
    this.clearSequence();

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion) {
      this.isBarAnimated.set(false);
      return;
    }

    this.isBarAnimated.set(false);
    let frame: number | null = null;
    if (typeof requestAnimationFrame !== 'function') {
      this.isBarAnimated.set(true);
    } else {
      frame = requestAnimationFrame(() => this.isBarAnimated.set(true));
    }

    segments.forEach((segment, index) => {
      const startMs = index * 900;
      if (startMs === 0) {
        this.animatedId.set(segment.id);
      } else {
        this.sequenceTimers.push(setTimeout(() => this.animatedId.set(segment.id), startMs));
      }
    });
    this.sequenceTimers.push(setTimeout(() => this.clearSequence(), segments.length * 900));

    onCleanup(() => {
      if (frame !== null) cancelAnimationFrame(frame);
      this.clearSequence();
    });
  });

  private clearSequence(): void {
    for (const timer of this.sequenceTimers) clearTimeout(timer);
    this.sequenceTimers = [];
    this.animatedId.set(null);
  }

  segmentAria(segment: XpBarSegment): string {
    return `${segment.name}: ${segment.striped ? '+' : ''}${segment.xpText} XP`;
  }

  actionAria(segment: XpBarSegment): string {
    this.i18n.lang();
    return this.i18n.t(segment.striped ? `${KEY}.goToBoost` : `${KEY}.goToCriterion`, {
      name: segment.name,
      xp: segment.xpText,
    });
  }

  onSegmentHover(id: string | null): void {
    this.hoveredId.set(id);
  }

  onSegmentFocus(id: string): void {
    this.focusedId.set(id);
  }

  onSegmentBlur(event: FocusEvent): void {
    const next = event.relatedTarget as HTMLElement | null;
    if (next?.closest('[data-testid="bar-active"]')) return;
    this.focusedId.set(null);
  }

  onActiveActionBlur(event: FocusEvent): void {
    const next = event.relatedTarget as HTMLElement | null;
    if (next?.closest('.segment')) return;
    this.focusedId.set(null);
  }

  activateSegment(segment: XpBarSegment): void {
    if (!this.interactive()) return;
    this.segmentActivated.emit({
      id: segment.id,
      kind: segment.striped ? 'boost' : 'criterion',
    });
  }
}
