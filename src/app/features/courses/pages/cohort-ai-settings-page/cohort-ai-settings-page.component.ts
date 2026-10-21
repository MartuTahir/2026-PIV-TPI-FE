import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, viewChild } from '@angular/core';
import { Router } from '@angular/router';

import { GenericBackLink, GenericSkeleton } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import {
  LlmScope,
  MINE_SCOPE,
} from '../../../admin/slices/09-llm-providers/data-access/llm-provider.models';
import { LlmProvidersPanelComponent } from '../../../admin/slices/09-llm-providers/pages/llm-providers-panel/llm-providers-panel.component';
import { LlmFunctionsPanelComponent } from '../../../admin/slices/10-llm-models/pages/llm-functions-panel/llm-functions-panel.component';
import { CohortContextFacade } from '../../data-access/cohort-context.facade';

/**
 * Curso → Configuración → IA del curso (teacher of the course): the teacher's own keys ("Mis
 * claves", usable in every course they teach) and which model each AI function uses in this
 * course. Same panels as the Backoffice (ADR-027 and its 16/10 amendment).
 */
@Component({
  selector: 'app-cohort-ai-settings-page',
  imports: [
    GenericBackLink,
    GenericSkeleton,
    LlmFunctionsPanelComponent,
    LlmProvidersPanelComponent,
    TPipe,
  ],
  templateUrl: './cohort-ai-settings-page.component.html',
  styleUrl: './cohort-ai-settings-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CohortAiSettingsPageComponent {
  private readonly facade = inject(CohortContextFacade);
  private readonly document = inject(DOCUMENT);
  private readonly router = inject(Router);

  /** The teacher's own keys: each teacher manages only theirs. */
  readonly mine = MINE_SCOPE;
  /** "Mis claves", to refresh it after "Usar en este curso". */
  private readonly keys = viewChild<LlmProvidersPanelComponent>('keys');
  /** "Usar en este curso" and the functions, to refresh them after "Mis claves" changes. */
  private readonly functions = viewChild<LlmFunctionsPanelComponent>('functions');

  readonly scope = computed<LlmScope | null>(() => {
    const id = this.facade.cohort()?.id;
    return id ? { kind: 'course', courseId: id } : null;
  });

  /** Back to Curso → Configuración, where the AI card links here from. */
  readonly backHref = computed(() => {
    const id = this.facade.cohort()?.id;
    return id ? `/courses/${id}/settings` : '/courses';
  });

  /** The course evaluator waits for the course calibration: open that page. */
  goToCalibration(): void {
    const id = this.facade.cohort()?.id;
    if (id) {
      void this.router.navigate(['/courses', id, 'settings', 'calibration']);
    }
  }

  /** Removing a key in use: the functions are on this same page. */
  focusFunctions(): void {
    this.focus('functions-title-course');
  }

  /** "Usar en este curso" can save a new key of mine: "Mis claves" shows it right away. */
  reloadKeys(): void {
    this.keys()?.cards.reload();
  }

  /** Both panels show my keys: one that changed in "Mis claves" is offered (or not) right away. */
  reloadFunctions(): void {
    this.functions()?.refreshKeys();
  }

  private focus(id: string): void {
    const target = this.document.getElementById(id);
    if (!target) {
      return;
    }
    target.setAttribute('tabindex', '-1');
    target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    target.focus({ preventScroll: true });
  }
}
