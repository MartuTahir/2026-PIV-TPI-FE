import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import {
  GenericButton,
  GenericCallout,
  GenericEmptyState,
  GenericSpinner,
  GenericSubtitle,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { DEV_ATTEMPT_LINKS, DEV_GATE } from '../../data-access/dev-attempts';
import { ContentCatalogService } from '../../data-access/content-catalog.service';
import { QuizListTableComponent } from '../../ui/quiz-list-table/quiz-list-table.component';
import { TheoryNavComponent } from '../../ui/theory-nav/theory-nav.component';

/**
 * Test challenge UUID used in local development to compose a quiz without
 * requiring the engine (HU70, #3470).
 */
export const DEV_CHALLENGE_ID = '00000000-0000-0000-0000-000000000001';

/**
 * Professor-facing listing of the composed contents (HU60 CA3), with a link
 * to compose a new one.
 */
@Component({
  selector: 'app-my-quizzes-page',
  imports: [
    TheoryNavComponent,
    GenericButton,
    GenericCallout,
    GenericEmptyState,
    GenericSpinner,
    GenericSubtitle,
    GenericTitle,
    QuizListTableComponent,
    RouterLink,
  ],
  template: `
    <app-theory-nav />
    <section class="quizzes-page">
      <header class="quizzes-header">
        <div>
          <generic-title [level]="2">Mis cuestionarios</generic-title>
          <generic-subtitle>Los contenidos que armaste con preguntas de tu banco.</generic-subtitle>
        </div>
        <div class="header-actions">
          <a
            class="dev-authoring-link"
            [routerLink]="['/challenges/theoretical/authoring', devChallengeId]"
          >
            Armar cuestionario (dev)
          </a>
          @if (showDevAttempts) {
            @for (link of devAttemptLinks; track link.id) {
              <a
                class="dev-attempt-link"
                [routerLink]="['/challenges/theoretical/attempts', link.id]"
              >
                {{ link.label }}
              </a>
            }
          }
        </div>
      </header>

      @if (page.isLoading()) {
        <generic-spinner label="Buscando tus cuestionarios..." />
      } @else if (page.error()) {
        <generic-callout tone="red" title="No pudimos traer tus cuestionarios">
          <p>El servicio de desafios teoricos no respondio. Proba de nuevo en unos segundos.</p>
          <generic-button variant="ghost" size="sm" (click)="page.reload()">
            Reintentar
          </generic-button>
        </generic-callout>
      } @else if (totalItems() === 0) {
        <generic-empty-state
          title="Todavia no armaste ningun cuestionario"
          description="Elegi preguntas de tu banco y arma tu primer cuestionario."
        >
          <a action [routerLink]="['/challenges/theoretical/authoring', devChallengeId]">
            <generic-button variant="magenta">Armar cuestionario (dev)</generic-button>
          </a>
        </generic-empty-state>
      } @else {
        <app-quiz-list-table
          [items]="page.value()?.items ?? []"
          (openContent)="goToPreview($event)"
        />
      }
    </section>
  `,
  styles: [
    `
      :host {
        display: block;
        padding: 1.5rem;
      }

      .quizzes-page {
        display: grid;
        gap: 1.25rem;
      }

      .quizzes-header {
        display: flex;
        flex-wrap: wrap;
        gap: 1rem;
        align-items: flex-start;
        justify-content: space-between;
      }

      .header-actions {
        display: flex;
        align-items: center;
        gap: 1rem;
      }

      .dev-authoring-link,
      .dev-attempt-link {
        font-size: 0.875rem;
        color: var(--tpi-primary);
        text-decoration: underline;
        padding: 0.5rem 0.75rem;
        border: 1px dashed var(--tpi-border, #4b5563);
        border-radius: 0.375rem;
      }

      .dev-authoring-link:hover,
      .dev-attempt-link:hover {
        border-color: var(--tpi-primary);
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MyQuizzesPageComponent {
  private readonly service = inject(ContentCatalogService);
  private readonly router = inject(Router);

  /** Whether to offer the test attempts, which exist in development mode only (PR #408). */
  readonly showDevAttempts = DEV_GATE.isOpen();

  /** The test attempts to offer. */
  readonly devAttemptLinks = DEV_ATTEMPT_LINKS;

  /** Development challenge UUID available to template. */
  readonly devChallengeId = DEV_CHALLENGE_ID;

  /** Reactive page of the professor's own contents. */
  readonly page = this.service.page;

  /** Number of contents currently listed. */
  readonly totalItems = computed(() => this.page.value()?.items.length ?? 0);

  /** Navigates to dev authoring without engine (HU70 #3470). */
  goToCompose(): void {
    void this.router.navigate(['/challenges/theoretical/authoring', DEV_CHALLENGE_ID]);
  }

  /**
   * Navigates to the preview of one content.
   * @param contentId the content to preview
   */
  goToPreview(contentId: string): void {
    void this.router.navigate(['/challenges/theoretical/quizzes', contentId, 'preview']);
  }
}
