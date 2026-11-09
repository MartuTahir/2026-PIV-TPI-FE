import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';

import {
  GenericButton,
  GenericCallout,
  GenericCard,
  GenericDisclosure,
  GenericSpinner,
} from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import { MyPrivacyStore } from '../../data-access/my-privacy.store';
import { AaipLegendComponent } from '../../ui/aaip-legend/aaip-legend.component';
import { AppliedTermsTableComponent } from '../../ui/applied-terms-table/applied-terms-table.component';
import { AiConsentPanelComponent } from '../ai-consent-panel/ai-consent-panel.component';
import { MyRequestsComponent } from '../my-requests/my-requests.component';
import { ObjectionsPanelComponent } from '../objections-panel/objections-panel.component';
import { RequestFormComponent } from '../request-form/request-form.component';

/**
 * Tab "My data and privacy" of the profile: the AAIP legend, the form to exercise a right, my
 * requests, the instant objections, the AI consent and the published terms with the data contact.
 */
@Component({
  selector: 'app-my-privacy-panel',
  standalone: true,
  imports: [
    AaipLegendComponent,
    AiConsentPanelComponent,
    AppliedTermsTableComponent,
    GenericButton,
    GenericCallout,
    GenericCard,
    GenericDisclosure,
    GenericSpinner,
    MyRequestsComponent,
    ObjectionsPanelComponent,
    RequestFormComponent,
    TPipe,
  ],
  providers: [MyPrivacyStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './my-privacy-panel.component.html',
  styleUrl: './my-privacy-panel.component.css',
})
export class MyPrivacyPanelComponent {
  protected readonly store = inject(MyPrivacyStore);

  protected readonly overview = computed(() => this.store.overview.value());
  protected readonly overviewFailed = computed(() => this.store.overview.error() !== undefined);
  protected readonly loading = computed(() => this.store.overview.isLoading() && !this.overview());
}
