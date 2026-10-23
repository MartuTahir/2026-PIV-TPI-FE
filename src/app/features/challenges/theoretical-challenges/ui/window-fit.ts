import { afterNextRender, DestroyRef, ElementRef, inject, Signal, signal } from '@angular/core';

/**
 * Height a page needs to fill what the window leaves below where it starts (under the course
 * header and tabs), minus the spacing the layouts keep under it: with it, the page never scrolls.
 * Null until it is measured after the first render; measured again when the window resizes.
 * The host also sets the `data-fit-viewport` attribute, so the course layout adds no height below.
 */
export function windowFitHeight(): Signal<number | null> {
  const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  const height = signal<number | null>(null);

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
    const top = host.getBoundingClientRect().top + window.scrollY;
    height.set(window.innerHeight - top - bottomGap);
  };

  afterNextRender(() => {
    measure();
    window.addEventListener('resize', measure);
  });
  inject(DestroyRef).onDestroy(() => window.removeEventListener('resize', measure));
  return height.asReadonly();
}
