import { ComponentFixture } from '@angular/core/testing';

/** Resolves a `ComponentFixture` or `Element` to its native `HTMLElement`. */
export function elementOf(root: ComponentFixture<unknown> | Element): HTMLElement {
  return root instanceof Element ? (root as HTMLElement) : (root.nativeElement as HTMLElement);
}

/** Test helper: normalized text content, with whitespace collapsed to a single space. */
export function textOf(root: ComponentFixture<unknown> | Element): string {
  return elementOf(root).textContent?.replace(/\s+/g, ' ') ?? '';
}
