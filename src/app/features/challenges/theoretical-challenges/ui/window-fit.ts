import {
  afterNextRender,
  afterRenderEffect,
  DestroyRef,
  ElementRef,
  inject,
  Signal,
  signal,
} from '@angular/core';

/**
 * Height an element needs to fill what the window leaves below where it starts (under the
 * course header and tabs), minus the spacing the layouts keep under it.
 * @param element the element to fit
 * @returns the height in pixels
 */
const fitHeightOf = (element: HTMLElement): number => {
  let bottomGap = 0;
  for (let node: HTMLElement | null = element; node && node !== document.body;) {
    bottomGap += parseFloat(getComputedStyle(node).marginBottom) || 0;
    node = node.parentElement;
    if (node) {
      const parent = getComputedStyle(node);
      bottomGap +=
        (parseFloat(parent.paddingBottom) || 0) + (parseFloat(parent.borderBottomWidth) || 0);
    }
  }
  const top = element.getBoundingClientRect().top + window.scrollY;
  return window.innerHeight - top - bottomGap;
};

/**
 * Height a page needs to fill what the window leaves below where it starts (under the course
 * header and tabs), minus the spacing the layouts keep under it: with it, the page never scrolls.
 * Null until it is measured after the first render; measured again when the window resizes.
 * The host also sets the `data-fit-viewport` attribute, so the course layout adds no height below.
 */
export function windowFitHeight(): Signal<number | null> {
  const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  const height = signal<number | null>(null);

  const measure = (): void => height.set(fitHeightOf(host));

  afterNextRender(() => {
    measure();
    window.addEventListener('resize', measure);
  });
  inject(DestroyRef).onDestroy(() => window.removeEventListener('resize', measure));
  return height.asReadonly();
}

/**
 * Like {@link windowFitHeight}, for an element that comes and goes inside the page (HU123: the
 * correction of one challenge). Measured each time it shows up and when the window resizes; null
 * while it is not on screen. The page sets `data-fit-viewport` while it fits, so the course
 * layout adds no height below.
 * @param element the element to fit, if it is on screen
 * @returns its height in pixels, or null
 */
export function elementFitHeight(
  element: () => ElementRef<HTMLElement> | undefined,
): Signal<number | null> {
  const height = signal<number | null>(null);
  const measure = (): void => {
    const target = element()?.nativeElement;
    height.set(target ? fitHeightOf(target) : null);
  };

  afterRenderEffect(() => {
    element();
    measure();
  });
  afterNextRender(() => window.addEventListener('resize', measure));
  inject(DestroyRef).onDestroy(() => window.removeEventListener('resize', measure));
  return height.asReadonly();
}
