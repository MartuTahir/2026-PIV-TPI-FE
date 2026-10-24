import { afterNextRender, DestroyRef, ElementRef, inject, Signal, signal } from '@angular/core';

/** How the page fits the window. */
export interface WindowFitOptions {
  /**
   * Fit below the bar that stays stuck at the top (the course tabs) instead of below where the
   * page starts: the window scrolls the course header away and the page then fills the window.
   */
  belowSticky?: boolean;
}

/**
 * The nearest element before the host that sticks at the top while the window scrolls, and the
 * ancestor of the host that follows it in the flow. Null when nothing above the host sticks.
 */
function findStickyAbove(host: HTMLElement): { bar: HTMLElement; follower: HTMLElement } | null {
  for (
    let node: HTMLElement | null = host;
    node && node !== document.body;
    node = node.parentElement
  ) {
    for (
      let sibling = node.previousElementSibling;
      sibling;
      sibling = sibling.previousElementSibling
    ) {
      if (sibling instanceof HTMLElement && getComputedStyle(sibling).position === 'sticky') {
        return { bar: sibling, follower: node };
      }
    }
  }
  return null;
}

/**
 * Height a page needs to fill what the window leaves below where it starts (under the course
 * header and tabs), minus the spacing the layouts keep under it: with it, the page never scrolls.
 * With `belowSticky` it fills what is left below the stuck tabs instead, so only the header above
 * scrolls away and the page then takes the whole window.
 * Null until it is measured after the first render; measured again when the window resizes.
 * The host also sets the `data-fit-viewport` attribute, so the course layout adds no height below.
 */
export function windowFitHeight(options: WindowFitOptions = {}): Signal<number | null> {
  const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  const height = signal<number | null>(null);

  /** Where the page starts once the window has scrolled as far as it needs. */
  const fitTop = (): number => {
    const top = host.getBoundingClientRect().top + window.scrollY;
    const sticky = options.belowSticky ? findStickyAbove(host) : null;
    if (!sticky) {
      return top;
    }
    // The follower starts right under the bar in the flow: what the host keeps from it stays.
    const offset = top - (sticky.follower.getBoundingClientRect().top + window.scrollY);
    const stuckAt = parseFloat(getComputedStyle(sticky.bar).top) || 0;
    return stuckAt + sticky.bar.getBoundingClientRect().height + offset;
  };

  const measure = (): void => {
    let bottomGap = 0;
    for (let node: HTMLElement | null = host; node && node !== document.body;) {
      bottomGap += parseFloat(getComputedStyle(node).marginBottom) || 0;
      node = node.parentElement;
      if (node) {
        const parent = getComputedStyle(node);
        bottomGap +=
          (parseFloat(parent.paddingBottom) || 0) + (parseFloat(parent.borderBottomWidth) || 0);
      }
    }
    height.set(window.innerHeight - fitTop() - bottomGap);
  };

  afterNextRender(() => {
    measure();
    window.addEventListener('resize', measure);
  });
  inject(DestroyRef).onDestroy(() => window.removeEventListener('resize', measure));
  return height.asReadonly();
}
