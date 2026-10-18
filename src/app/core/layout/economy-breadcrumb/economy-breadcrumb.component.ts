import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { Router } from '@angular/router';

import { GenericBreadcrumb } from '@2026-p4-fe/ui';
import type { GenericBreadcrumbItem } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../i18n';

/**
 * Trail of every Economía screen: Inicio › Economía › section › course.
 * Ancestors navigate with the router; the last item is the current page.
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
      (itemClick)="go($event.href)"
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

  protected readonly items = computed<GenericBreadcrumbItem[]>(() => {
    const { label, href } = this.section();
    const course = this.course();
    const courseId = this.courseId();
    // Read the language so the trail is rebuilt when the student switches it.
    this.i18n.lang();
    const withCourse = (path: string): string =>
      path.startsWith('/accounting') && courseId
        ? `${path}?course=${encodeURIComponent(courseId)}`
        : path;

    return [
      {
        id: 'economy',
        label: this.i18n.t('accounting.page.title'),
        href: withCourse('/accounting'),
      },
      { id: 'section', label, href: withCourse(href) },
      ...(course ? [{ id: 'course', label: course }] : []),
    ];
  });

  protected go(href: string | undefined): void {
    if (href) {
      void this.router.navigateByUrl(href);
    }
  }
}
