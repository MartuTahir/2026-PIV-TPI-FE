import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';

import {
  GenericButton,
  GenericCallout,
  GenericDisclosure,
  GenericPageLoading,
  GenericSectionCard,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { HelpHintComponent } from '../../../../core/ui/help-hint/help-hint.component';
import { PRIVACY_HELP_TOPICS } from '../../help-topics';
import { TPipe } from '../../../../core/i18n';
import { CLOSED_STATUSES } from '../../data-access/privacy.models';
import { MyPrivacyStore } from '../../data-access/my-privacy.store';
import { AaipLegendComponent } from '../../ui/aaip-legend/aaip-legend.component';
import { AppliedTermsTableComponent } from '../../ui/applied-terms-table/applied-terms-table.component';
import { AiConsentPanelComponent } from '../ai-consent-panel/ai-consent-panel.component';
import { MyRequestsComponent } from '../my-requests/my-requests.component';
import { ObjectionsPanelComponent } from '../objections-panel/objections-panel.component';
import { RequestFormComponent } from '../request-form/request-form.component';
import { safeValue } from '../../data-access/safe-value';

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
    GenericDisclosure,
    GenericPageLoading,
    GenericSectionCard,
    GenericTitle,
    HelpHintComponent,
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
  protected readonly help = PRIVACY_HELP_TOPICS;
  protected readonly store = inject(MyPrivacyStore);

  protected readonly overview = computed(() => safeValue(this.store.overview));
  protected readonly overviewFailed = computed(() => this.store.overview.error() !== undefined);
  /** While a rectification or an update is open, the data it touches is marked "under review". */
  protected readonly underReview = computed(() =>
    this.store
      .rows()
      .some(
        request =>
          (request.type === 'RECTIFICATION' || request.type === 'UPDATE') &&
          !CLOSED_STATUSES.includes(request.status),
      ),
  );
  protected readonly loading = computed(() => this.store.overview.isLoading() && !this.overview());
}
