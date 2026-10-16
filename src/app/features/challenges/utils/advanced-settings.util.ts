import { afterNextRender, Injector } from '@angular/core';

/** What the authoring pages need from the settings form to open or close every group. */
export interface SectionToggle {
  allOpen(): boolean;
  collapseAll(): void;
  expandAll(): void;
}

/**
 * Opens every advanced group, or closes them all when they already are open.
 * @param form settings form, or undefined while it is not rendered
 */
export function toggleAllSections(form: SectionToggle | undefined): void {
  if (!form) {
    return;
  }
  if (form.allOpen()) {
    form.collapseAll();
  } else {
    form.expandAll();
  }
}

/**
 * Brings the newly revealed advanced settings into view once they render, without
 * animation when the user asked to reduce motion.
 * @param host element that contains the advanced settings
 * @param injector injector used to schedule the render callback
 */
export function revealAdvancedSettings(host: HTMLElement, injector: Injector): void {
  afterNextRender(
    () => {
      const target = host.querySelector<HTMLElement>('#challenge-advanced-settings');
      if (typeof target?.scrollIntoView !== 'function') {
        return;
      }
      const reducedMotion =
        window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches ?? false;
      target.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'start' });
    },
    { injector },
  );
}
