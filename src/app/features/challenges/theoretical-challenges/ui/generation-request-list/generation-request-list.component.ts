import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import { GenericBadge, GenericButton } from '@2026-p4-fe/ui';

import {
  GenerationRequest,
  GenerationRequestStatus,
} from '../../data-access/question-generator.models';
import { failureMessage } from '../../data-access/question-generator.rules';

/** Spanish label of each request status; always shown as text, never by color alone. */
export const GENERATION_STATUS_LABELS: Record<GenerationRequestStatus, string> = {
  PENDING: 'En cola',
  GENERATING: 'Generando',
  READY: 'Listo para revisar',
  FAILED: 'Falló',
};

/** Badge tone of each request status, on top of its label. */
export const GENERATION_STATUS_TONES: Record<
  GenerationRequestStatus,
  'neutral' | 'primary' | 'success' | 'danger'
> = {
  PENDING: 'neutral',
  GENERATING: 'primary',
  READY: 'success',
  FAILED: 'danger',
};

/**
 * The professor's generation requests of a cohort, newest first (HU85 CA5).
 * Presentational: the page loads them and decides what "Ver" does.
 */
@Component({
  selector: 'app-generation-request-list',
  imports: [DatePipe, GenericBadge, GenericButton],
  template: `
    <ul class="requests" aria-label="Tus pedidos de generación">
      @for (request of requests(); track request.id) {
        <li class="request" [class.followed]="request.id === followedId()">
          <div class="summary">
            <span class="title">
              {{ request.totalQuestions }}
              {{ request.totalQuestions === 1 ? 'pregunta' : 'preguntas' }}
            </span>
            <span class="date">Pedido el {{ request.createdAt | date: 'dd/MM/yyyy HH:mm' }}</span>
            <generic-badge [tone]="tones[request.status]" appearance="outline" size="sm">
              {{ labels[request.status] }}
            </generic-badge>
          </div>
          @if (request.status === 'FAILED') {
            <p class="failure">{{ failure(request.failureCode) }}</p>
          }
          <div class="actions">
            @if (request.status === 'READY') {
              <generic-button variant="primary" size="sm" (click)="reviewed.emit(request)">
                Revisar preguntas
              </generic-button>
            }
            <generic-button
              variant="ghost"
              size="sm"
              [ariaLabel]="'Seguir el pedido del ' + (request.createdAt | date: 'dd/MM/yyyy HH:mm')"
              (click)="followed.emit(request)"
            >
              {{ request.id === followedId() ? 'Siguiendo' : 'Ver estado' }}
            </generic-button>
          </div>
        </li>
      }
    </ul>
  `,
  styles: [
    `
      .requests {
        display: grid;
        gap: 0.5rem;
        margin: 0;
        padding: 0;
        list-style: none;
      }

      .request {
        display: grid;
        gap: 0.5rem;
        padding: 0.75rem 1rem;
        border: 1px solid var(--tpi-border);
        border-radius: 0.5rem;
      }

      .request.followed {
        border-color: var(--tpi-primary);
      }

      .summary {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 0.75rem;
      }

      .title {
        font-weight: 600;
        color: var(--tpi-text);
      }

      .date,
      .failure {
        margin: 0;
        color: var(--tpi-text-secondary);
      }

      .actions {
        display: flex;
        flex-wrap: wrap;
        justify-content: flex-end;
        gap: 0.5rem;
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GenerationRequestListComponent {
  /** The professor's requests, newest first. */
  readonly requests = input.required<GenerationRequest[]>();
  /** The request whose status the page is following, if any. */
  readonly followedId = input<string | undefined>(undefined);
  /** The professor wants to follow a request. */
  readonly followed = output<GenerationRequest>();
  /** The professor wants to review the draft of a ready request (HU86). */
  readonly reviewed = output<GenerationRequest>();

  protected readonly labels = GENERATION_STATUS_LABELS;
  protected readonly tones = GENERATION_STATUS_TONES;

  protected failure(code: string | undefined): string {
    return failureMessage(code);
  }
}
