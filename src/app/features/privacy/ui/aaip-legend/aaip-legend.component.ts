import { ChangeDetectionStrategy, Component, input } from '@angular/core';

import { GenericCallout, GenericDataList, type GenericDataItem } from '@2026-p4-fe/ui';
import { computed } from '@angular/core';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { inject } from '@angular/core';
import type { PrivacyProfile } from '../../data-access/privacy.models';

/**
 * Legend required where rights are exercised (Res. AAIP 14/2018) and the art. 6 information:
 * who holds the database, where, how to reach them and whether it is registered. An empty AAIP
 * number is said plainly: "database not registered, procedure pending".
 */
@Component({
  selector: 'app-aaip-legend',
  standalone: true,
  imports: [GenericCallout, GenericDataList, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <generic-callout tone="info" [title]="'privacy.legend.title' | t">
      <p class="lead">{{ 'privacy.legend.lead' | t }}</p>
      <generic-data-list [items]="items()" [columns]="2" [dense]="true" />
      @if (notice()) {
        <p class="notice">{{ notice() }}</p>
      }
    </generic-callout>
  `,
  styles: `
    .lead,
    .notice {
      margin: 0 0 var(--space-2, 0.5rem);
    }
  `,
})
export class AaipLegendComponent {
  private readonly i18n = inject(I18nPort);

  readonly profile = input<PrivacyProfile | null | undefined>();
  readonly notice = input<string | undefined>();

  protected readonly items = computed<GenericDataItem[]>(() => {
    this.i18n.lang();
    const profile = this.profile();
    return [
      {
        label: this.i18n.t('privacy.legend.controller'),
        value: profile?.legalName ?? this.i18n.t('privacy.legend.unknown'),
      },
      {
        label: this.i18n.t('privacy.legend.role'),
        value: this.i18n.t(
          `privacy.legend.roles.${profile?.role === 'PROCESSOR' ? 'processor' : 'controller'}`,
        ),
      },
      { label: this.i18n.t('privacy.legend.address'), value: profile?.address },
      { label: this.i18n.t('privacy.legend.contact'), value: profile?.dataContact },
      {
        label: this.i18n.t('privacy.legend.registration'),
        value: profile?.aaipRegistration?.trim()
          ? profile.aaipRegistration
          : this.i18n.t('privacy.legend.notRegistered'),
        wide: true,
      },
    ];
  });
}
