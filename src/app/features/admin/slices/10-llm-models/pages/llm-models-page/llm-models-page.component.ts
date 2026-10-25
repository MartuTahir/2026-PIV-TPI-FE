import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';

import { TPipe } from '../../../../../../core/i18n';
import { PageComponent } from '../../../../../../core/layout/page/page.component';
import { GLOBAL_SCOPE } from '../../../09-llm-providers/data-access/llm-provider.models';
import { LlmFunctionsPanelComponent } from '../llm-functions-panel/llm-functions-panel.component';

/**
 * Backoffice → IA → Modelos LLM (ADMIN): which model each AI function uses for the whole
 * platform. Courses can override each function from their settings (ADR-027).
 */
@Component({
  selector: 'app-llm-models-page',
  imports: [LlmFunctionsPanelComponent, PageComponent, TPipe],
  templateUrl: './llm-models-page.component.html',
  styleUrl: './llm-models-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LlmModelsPageComponent {
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  readonly scope = GLOBAL_SCOPE;

  /** The evaluator candidate is calibrated in the existing calibration screen. */
  goToCalibration(): void {
    void this.router.navigate(['../golden-set/runs'], { relativeTo: this.route });
  }
}
