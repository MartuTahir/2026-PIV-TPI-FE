import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { GenericDataList, type GenericDataItem } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';

/**
 * Members of a batch or inactivity preview, never with name or e-mail: each one is a stable
 * pseudonym built from its id ("Person #a1b2c3"), so an admin can count and compare without
 * reading personal data.
 */
@Component({
  selector: 'app-masked-person-list',
  standalone: true,
  imports: [GenericDataList, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <generic-data-list
      [items]="items()"
      [columns]="3"
      [dense]="true"
      [emptyText]="'privacy.masked.empty' | t"
    />
  `,
})
export class MaskedPersonListComponent {
  /** Opaque ids of the people; only their last six characters ever render. */
  readonly ids = input<readonly string[] | undefined>();
  /** Shown name of one item, e.g. "Person". */
  readonly label = input('');

  protected readonly items = computed<GenericDataItem[]>(() =>
    (this.ids() ?? []).map(id => ({
      label: this.label(),
      value: `#${id
        .replace(/[^a-z0-9]/gi, '')
        .slice(-6)
        .toLowerCase()}`,
    })),
  );
}
