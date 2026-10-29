import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericInput,
  GenericSpinner,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { HelpHintComponent } from '../../../../../../core/ui/help-hint/help-hint.component';
import { TPipe } from '../../../../../../core/i18n';
import { SYSTEM_SETTINGS_HELP_TOPICS } from '../../help-topics';

/**
 * GitHub installation of the person's own organization. Presentational: the page owns the HTTP
 * state and navigation; this fieldset only receives state and emits the actions.
 */
@Component({
  selector: 'app-organization-git-integration-panel',
  standalone: true,
  imports: [
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericInput,
    GenericSpinner,
    GenericTitle,
    HelpHintComponent,
    TPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './organization-git-integration-panel.component.html',
  styleUrl: './organization-git-integration-panel.component.css',
})
export class OrganizationGitIntegrationPanelComponent {
  readonly loading = input(true);
  readonly failed = input(false);
  readonly organization = input('');
  readonly state = input<'linked' | 'disabled' | 'attention'>('attention');
  readonly linking = input(false);
  readonly disabled = input(true);
  readonly message = input('');
  readonly result = input('');

  readonly link = output<void>();
  readonly retry = output<void>();

  protected readonly help = SYSTEM_SETTINGS_HELP_TOPICS;

  protected readonly resultTone = computed<'success' | 'info' | 'danger'>(() => {
    const result = this.result();
    if (result.endsWith('.completed')) return 'success';
    if (result.endsWith('.cancelled')) return 'info';
    return 'danger';
  });
}
