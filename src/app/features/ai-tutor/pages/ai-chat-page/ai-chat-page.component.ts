import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';

import { GenericButton, GenericCallout, GenericEmptyState, GenericSpinner } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import { MascotComponent, MascotMood } from '../../../../core/ui/mascot/mascot.component';
import { AiTutorService } from '../../data-access/ai-tutor.service';

@Component({
  selector: 'app-ai-chat-page',
  standalone: true,
  imports: [
    GenericEmptyState,
    GenericCallout,
    GenericButton,
    GenericSpinner,
    MascotComponent,
    TPipe,
  ],
  template: `
    <section class="placeholder-page">
      <header class="header">
        <app-mascot inline class="header-mascot" [mood]="mood()" />
        <div>
          <h2>{{ 'aiTutor.chatPage.title' | t }}</h2>
          <p>{{ 'aiTutor.chatPage.sampleData' | t }}</p>
        </div>
      </header>

      @if (challengeId(); as currentContext) {
        <p class="context">Contexto del desafío: {{ currentContext }}</p>
      }

      @if (itemsResource.isLoading()) {
        <generic-spinner label="Cargando datos…" />
      } @else if (itemsResource.error()) {
        <generic-callout tone="danger" title="Error">
          <p>No pudimos cargar los datos de esta sección.</p>
          <generic-button action variant="ghost" size="sm" (click)="itemsResource.reload()">
            Reintentar
          </generic-button>
        </generic-callout>
      } @else if ((itemsResource.value()?.length ?? 0) === 0) {
        <generic-empty-state
          title="No hay elementos para mostrar"
          description="Esta pantalla es un andamiaje de ejemplo hasta que exista el endpoint real."
        />
      } @else {
        <!-- Placeholder rendering until the real models for this feature are defined. -->
        <ul class="items-list">
          @for (item of itemsResource.value() ?? []; track $index) {
            <li>
              <p class="item-card">{{ label(item) }}</p>
            </li>
          }
        </ul>
      }
    </section>
  `,
  styles: [
    `
      :host {
        display: block;
      }

      .placeholder-page {
        display: grid;
        gap: var(--page-gap);
      }

      .header {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 1rem;
      }

      .header-mascot {
        width: 4.5rem;
        flex: none;
      }

      .context {
        margin: 0;
        color: var(--tpi-text-secondary);
      }

      .items-list {
        display: grid;
        gap: 1rem;
        padding: 0;
        list-style: none;
      }

      .item-card {
        margin: 0;
        padding: 1rem;
        border: 1px solid var(--tpi-border);
        border-radius: var(--radius-card);
        background: var(--tpi-surface);
        overflow-x: auto;
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AiChatPageComponent {
  private readonly service = inject(AiTutorService);

  readonly challengeId = input<string>();
  readonly itemsResource = this.service.items;

  // ponytail: placeholder until the API contract exists; shows only a readable name, never raw ids.
  label(item: unknown): string {
    const { title, titulo, name, nombre } = (item ?? {}) as Record<string, unknown>;
    const text = [title, titulo, name, nombre].find(v => typeof v === 'string' && v.trim());
    return (text as string | undefined) ?? 'Elemento sin nombre';
  }

  /** Thinks while the tutor loads, is startled when it fails. */
  protected readonly mood = computed<MascotMood>(() => {
    if (this.itemsResource.isLoading()) return 'thinking';
    return this.itemsResource.error() ? 'oops' : 'idle';
  });
}
