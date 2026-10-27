import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { GenericNavTabItem, GenericNavTabLink, GenericNavTabs } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../core/i18n';

/**
 * The professor's entry points of the theoretical slice, shown on top of
 * each so any one leads to the others.
 */
@Component({
  selector: 'app-theory-nav',
  imports: [GenericNavTabLink, GenericNavTabs, RouterLink, RouterLinkActive, TPipe],
  template: `
    <generic-nav-tabs class="theory-nav" [items]="items()" [navLabel]="'theoryNav.aria' | t">
      <ng-template genericNavTabLink let-item>
        <a
          class="tpi-tab"
          [routerLink]="item.href"
          routerLinkActive
          #active="routerLinkActive"
          [attr.aria-current]="active.isActive ? 'page' : null"
        >
          {{ item.label }}
        </a>
      </ng-template>
    </generic-nav-tabs>
  `,
  styles: [
    `
      :host {
        display: block;
        min-width: 0;
      }

      .theory-nav {
        display: block;
        margin-bottom: var(--space-4);
        min-width: 0;
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TheoryNavComponent {
  private readonly i18n = inject(I18nPort);

  /**
   * The entry points, in the order the professor walks them. The AI generator is not one of them
   * (HU120): it works on one course, so it opens from the bank of that course.
   */
  readonly items = computed<GenericNavTabItem[]>(() => {
    this.i18n.lang();
    return [
      {
        id: 'corrections',
        label: this.i18n.t('theoryNav.corrections'),
        href: '/challenges/theoretical/corrections',
      },
      {
        id: 'recalculation',
        label: this.i18n.t('theoryNav.recalculation'),
        href: '/challenges/theoretical/recalculation-conflicts',
      },
      {
        id: 'integrity',
        label: this.i18n.t('theoryNav.integrity'),
        href: '/challenges/theoretical/integrity',
      },
    ];
  });
}
