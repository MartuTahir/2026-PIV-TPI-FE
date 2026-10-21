import { Injectable, TemplateRef, signal } from '@angular/core';

/**
 * Lets a page show its own content (e.g. its breadcrumb) in the empty start of the top bar,
 * so the page itself does not spend a row on it. The page sets its template on init and
 * clears it on destroy; only the latest page that set one is shown.
 */
@Injectable({ providedIn: 'root' })
export class TopbarSlotService {
  private readonly template = signal<TemplateRef<unknown> | null>(null);

  /** Template the top bar renders at its start, or null when no page placed one. */
  readonly content = this.template.asReadonly();

  set(template: TemplateRef<unknown>): void {
    this.template.set(template);
  }

  /** Removes the template, unless another page already replaced it. */
  clear(template: TemplateRef<unknown>): void {
    if (this.template() === template) {
      this.template.set(null);
    }
  }
}
