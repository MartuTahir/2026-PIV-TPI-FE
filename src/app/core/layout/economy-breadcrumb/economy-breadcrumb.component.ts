import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { Router } from '@angular/router';

import { GenericBreadcrumb } from '@2026-p4-fe/ui';
import type { GenericBreadcrumbItem } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../i18n';

/**
 * Trail of every Economía screen: Inicio › Economía › section › course.
 * Ancestors navigate with the router; the items carry no `href`, so a click never reloads the
 * whole page. The last item is the current page.
 */
@Component({
  selector: 'app-economy-breadcrumb',
  imports: [GenericBreadcrumb, TPipe],
  template: `
    <generic-breadcrumb
      [items]="items()"
      [showHome]="true"
      [homeLabel]="'accounting.nav.home' | t"
      [navLabel]="'accounting.nav.breadcrumb' | t"
      (homeClick)="go('/dashboard')"
      (itemClick)="go(pathOf($event.id))"
    />
  `,
  styles: `
    :host {
      display: block;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EconomyBreadcrumbComponent {
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nPort);

  /** Label and route of the section the student is in (Billetera, Mercado, Inventario). */
  readonly section = input.required<{ label: string; href: string }>();

  /** Name of the selected course, when the screen is scoped to one. */
  readonly course = input<string | null>(null);

  /** Course id to keep in wallet and inventory links. */
  readonly courseId = input<string | null>(null);

  /** Route of each ancestor by item id. The course item is the current page and has none. */
  private readonly paths = computed<Record<string, string>>(() => {
    const courseId = this.courseId();
    const withCourse = (path: string): string =>
      path.startsWith('/accounting') && courseId
        ? `${path}?course=${encodeURIComponent(courseId)}`
        : path;

    return {
      economy: withCourse('/accounting'),
      section: withCourse(this.section().href),
    };
  });

  protected readonly items = computed<GenericBreadcrumbItem[]>(() => {
    const course = this.course();
    // Read the language so the trail is rebuilt when the student switches it.
    this.i18n.lang();

    return [
      { id: 'economy', label: this.i18n.t('accounting.page.title') },
      { id: 'section', label: this.section().label },
      ...(course ? [{ id: 'course', label: course }] : []),
    ];
  });

  /** Route of a clicked item, or `undefined` for the current page. */
  protected pathOf(id: string): string | undefined {
    return this.paths()[id];
  }

  protected go(path: string | undefined): void {
    if (path) {
      void this.router.navigateByUrl(path);
    }
  }
}
