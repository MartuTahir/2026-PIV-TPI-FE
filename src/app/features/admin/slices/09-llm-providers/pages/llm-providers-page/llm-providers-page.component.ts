import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';

import { GenericButton } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../../../core/i18n';
import { PageComponent } from '../../../../../../core/layout/page/page.component';
import { HelpHintComponent } from '../../../../../../core/ui/help-hint/help-hint.component';

import { LLM_PROVIDERS_HELP_TOPICS } from '../../help-topics';
import { GLOBAL_SCOPE } from '../../data-access/llm-provider.models';
import { LlmProvidersPanelComponent } from '../llm-providers-panel/llm-providers-panel.component';

/**
 * Backoffice → IA → Proveedores LLM (ADMIN): the platform-wide providers. Each course can load
 * its own keys from its settings with the same panel (ADR-027).
 */
@Component({
  selector: 'app-llm-providers-page',
  imports: [GenericButton, HelpHintComponent, LlmProvidersPanelComponent, PageComponent, TPipe],
  templateUrl: './llm-providers-page.component.html',
  styleUrl: './llm-providers-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LlmProvidersPageComponent {
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  readonly scope = GLOBAL_SCOPE;
  protected readonly help = LLM_PROVIDERS_HELP_TOPICS.global;

  /** "Ir a Modelos LLM" when a provider cannot be removed because a function uses it. */
  goToModels(): void {
    void this.router.navigate(['../models'], { relativeTo: this.route });
  }
}
