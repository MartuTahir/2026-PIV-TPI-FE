import { ChangeDetectionStrategy, Component, input } from '@angular/core';

import type { EChartsOption } from 'echarts';

/**
 * Stands in for `generic-time-chart` in the casino specs: the kit verifies its own renderer, and
 * the specs only check the options and the caption the bank tab hands it.
 */
@Component({
  selector: 'generic-time-chart',
  template: '<figcaption>{{ caption() }}</figcaption>',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CasinoTimeChartStub {
  readonly options = input.required<EChartsOption>();
  readonly caption = input.required<string>();
  readonly description = input.required<string>();
  readonly syncGroup = input('');
}
