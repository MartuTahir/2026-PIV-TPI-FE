import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { Router } from '@angular/router';

import {
  GenericButton,
  GenericCallout,
  GenericEmptyState,
  GenericSpinner,
  GenericSubtitle,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { ContentCatalogService } from '../../data-access/content-catalog.service';
import { QuizListTableComponent } from '../../ui/quiz-list-table/quiz-list-table.component';

/**
 * Professor-facing listing of the composed contents (HU60 CA3), with a link
 * to compose a new one.
 */
import { TheoryNavComponent } from '../../ui/theory-nav/theory-nav.component';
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
  ],
  template: `
    <app-theory-nav />
    <section class="quizzes-page">
      <header class="quizzes-header">
        <div>
          <generic-title [level]="2">Mis cuestionarios</generic-title>
          <generic-subtitle>Los contenidos que armaste con preguntas de tu banco.</generic-subtitle>
        </div>
        <generic-button variant="magenta" (click)="goToCompose()">
          Armar cuestionario
        </generic-button>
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
          <generic-button action variant="magenta" (click)="goToCompose()">
            Armar cuestionario
          </generic-button>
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
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MyQuizzesPageComponent {
  private readonly service = inject(ContentCatalogService);
  private readonly router = inject(Router);

  /** Reactive page of the professor's own contents. */
  readonly page = this.service.page;

  /** Number of contents currently listed. */
  readonly totalItems = computed(() => this.page.value()?.items.length ?? 0);

  /** Navigates to "Armar cuestionario". */
  goToCompose(): void {
    void this.router.navigate(['/challenges/theoretical/quizzes/new']);
  }

  /**
   * Navigates to the preview of one content.
   * @param contentId the content to preview
   */
  goToPreview(contentId: string): void {
    void this.router.navigate(['/challenges/theoretical/quizzes', contentId, 'preview']);
  }
}
