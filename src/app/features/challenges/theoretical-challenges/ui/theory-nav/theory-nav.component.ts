import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import {
  GenericBackLink,
  GenericNavTabItem,
  GenericNavTabLink,
  GenericNavTabs,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../core/i18n';
import { GENERATOR_ENABLED } from '../../generator-flag';

/**
 * The professor's entry points of the theoretical slice, shown on top of
 * each so any one leads to the others.
 */
@Component({
  selector: 'app-theory-nav',
  imports: [
    GenericBackLink,
    GenericNavTabLink,
    GenericNavTabs,
    RouterLink,
    RouterLinkActive,
    TPipe,
  ],
  template: `
    <generic-back-link class="back" link="/challenges" [label]="'theoryNav.back' | t" />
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

      .back {
        display: inline-block;
        margin-bottom: var(--space-2);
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

  /** Whether the AI generator tab shows, like its route (HU85: hidden until it works). */
  readonly generatorEnabled = GENERATOR_ENABLED;

  /** The entry points, in the order the professor walks them. */
  readonly items = computed<GenericNavTabItem[]>(() => {
    this.i18n.lang();
    const generator: GenericNavTabItem[] = this.generatorEnabled
      ? [
          {
            id: 'generate',
            label: this.i18n.t('theoryNav.generate'),
            href: '/challenges/theoretical/generator',
          },
        ]
      : [];
    return [
      ...generator,
      {
        id: 'corrections',
        label: this.i18n.t('theoryNav.corrections'),
        href: '/challenges/theoretical/corrections',
      },
    ];
  });
}
