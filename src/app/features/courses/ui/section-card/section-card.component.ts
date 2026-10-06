import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import { GenericBadge, GenericButton, GenericIcon } from '@2026-p4-fe/ui';

import {
  SectionResponse,
  VisibilityConfig,
  visibilityConfig,
} from '../../data-access/section.models';

interface VisibilityAction {
  label: string;
  icon: 'lock' | 'check';
  ariaLabel: string;
}

/**
 * Presentational card representing a single cohort section in the list.
 * Accessible via Tab navigation and screen readers; the visibility state is
 * conveyed by icon + text + aria-label (never by color alone).
 */
@Component({
  selector: 'app-section-card',
  standalone: true,
  imports: [GenericBadge, GenericButton, GenericIcon],
  template: `
    <article
      class="section-card"
      tabindex="0"
      role="article"
      [attr.aria-labelledby]="'section-title-' + section().id"
      (keydown.enter)="$event.target === $event.currentTarget && onViewSection()"
    >
      <header class="card-header">
        <div class="header-main">
          <span class="order-index" aria-hidden="true">#{{ section().orderIndex + 1 }}</span>
          <h2 class="section-title" [id]="'section-title-' + section().id">
            {{ section().title }}
          </h2>
        </div>

        <generic-badge
          [tone]="visibility().tone"
          appearance="solid"
          size="sm"
          [attr.aria-label]="visibility().ariaLabel"
        >
          <span class="badge-content">
            <generic-icon [name]="visibility().icon" [size]="14" [label]="visibility().label" />
            <span class="badge-text">{{ visibility().label }}</span>
          </span>
        </generic-badge>
      </header>

      <div class="card-body">
        @if (section().description) {
          <p class="section-description">{{ section().description }}</p>
        } @else {
          <p class="section-description empty">Sin descripción.</p>
        }

        <div class="section-meta">
          <span class="meta-chip" [attr.aria-label]="'Orden: ' + (section().orderIndex + 1)">
            <generic-icon name="scroll" [size]="14" label="Orden" />
            Orden {{ section().orderIndex + 1 }}
          </span>
          <span class="meta-chip" [attr.aria-label]="activityCountLabel()">
            <generic-icon name="quiz" [size]="14" label="Actividades activas" />
            {{ section().activeActivityCount }} actividad(es) activa(s)
          </span>
        </div>
      </div>

      <footer class="card-footer">
        <generic-button
          variant="ghost"
          size="sm"
          [attr.aria-label]="'Ver detalle de la sección ' + section().title"
          (click)="onViewSection()"
        >
          Ver detalle
        </generic-button>
        @if (canWrite()) {
          <generic-button
            variant="ghost"
            size="sm"
            [disabled]="busy()"
            [attr.aria-label]="visibilityAction().ariaLabel"
            (click)="onToggleVisibility()"
          >
            {{ visibilityAction().label }}
          </generic-button>
          <generic-button
            variant="cyan"
            size="sm"
            [disabled]="busy()"
            [attr.aria-label]="'Editar la sección ' + section().title"
            (click)="onEditSection()"
          >
            Editar
          </generic-button>
          <generic-button
            variant="magenta"
            size="sm"
            [disabled]="busy()"
            [attr.aria-label]="'Dar de baja la sección ' + section().title"
            (click)="onDeleteSection()"
          >
            Dar de baja
          </generic-button>
        }
      </footer>
    </article>
  `,
  styles: `
    :host {
      display: block;
      height: 100%;
    }

    .section-card {
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      gap: 0.75rem;
      height: 100%;
      padding: 1.25rem;
      background: var(--tpi-surface, #1e2024);
      border: 1px solid var(--tpi-border, #333);
      border-radius: 12px;
    }

    .section-card:hover {
      transform: translateY(-2px);
      border-color: var(--border-highlight, #555);
    }

    .section-card:focus-visible {
      outline: 2px solid var(--tpi-primary, #00e5ff);
      outline-offset: 2px;
    }

    .card-header {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 0.5rem;
      padding-bottom: 0.75rem;
      border-bottom: 1px solid var(--tpi-border, #333);
    }

    .header-main {
      display: flex;
      align-items: baseline;
      gap: 0.5rem;
      min-width: 0;
    }

    .order-index {
      font-family: var(--font-retro), monospace;
      font-size: 0.875rem;
      color: var(--tpi-text-secondary, #9ca3af);
      font-weight: 700;
    }

    .section-title {
      margin: 0;
      font-size: 1.125rem;
      font-weight: 700;
      overflow-wrap: anywhere;
    }

    .badge-content {
      display: inline-flex;
      align-items: center;
      gap: 0.35rem;
    }

    .card-body {
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
      flex-grow: 1;
    }

    .section-description {
      margin: 0;
      font-size: 0.9rem;
      color: var(--tpi-text, #fff);
    }

    .section-description.empty {
      color: var(--tpi-text-secondary, #9ca3af);
      font-style: italic;
    }

    .section-meta {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
    }

    .meta-chip {
      display: inline-flex;
      align-items: center;
      gap: 0.35rem;
      padding: 0.35rem 0.65rem;
      background: var(--bg-surface-alt, #16181b);
      border: 1px solid var(--tpi-border, #333);
      border-radius: 8px;
      font-size: 0.8125rem;
      color: var(--tpi-text-secondary, #9ca3af);
    }

    .card-footer {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 0.5rem;
      padding-top: 0.75rem;
      border-top: 1px solid var(--tpi-border, #333);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SectionCardComponent {
  readonly section = input.required<SectionResponse>();
  /** Whether write actions (edit, show/hide, baja) are available for the current role. */
  readonly canWrite = input<boolean>(false);
  /** Disables the write actions while a mutation for this section is in flight. */
  readonly busy = input<boolean>(false);

  readonly viewSection = output<SectionResponse>();
  readonly editSection = output<SectionResponse>();
  readonly toggleVisibility = output<SectionResponse>();
  readonly deleteSection = output<SectionResponse>();

  readonly visibility = computed<VisibilityConfig>(() =>
    visibilityConfig(this.section().isVisible),
  );

  /** Descriptor for the show/hide action, based on the current visibility. */
  readonly visibilityAction = computed<VisibilityAction>(() => {
    const title = this.section().title;
    return this.section().isVisible
      ? {
          label: 'Ocultar',
          icon: 'lock',
          ariaLabel: `Ocultar la sección ${title} a los estudiantes`,
        }
      : {
          label: 'Mostrar',
          icon: 'check',
          ariaLabel: `Mostrar la sección ${title} a los estudiantes`,
        };
  });

  readonly activityCountLabel = computed<string>(
    () => `${this.section().activeActivityCount} actividades activas`,
  );

  onViewSection(): void {
    this.viewSection.emit(this.section());
  }

  onEditSection(): void {
    this.editSection.emit(this.section());
  }

  onToggleVisibility(): void {
    this.toggleVisibility.emit(this.section());
  }

  onDeleteSection(): void {
    this.deleteSection.emit(this.section());
  }
}
