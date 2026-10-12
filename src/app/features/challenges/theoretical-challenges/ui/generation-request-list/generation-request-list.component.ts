import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, input, output } from '@angular/core';

import { GenericBadge, GenericButton } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../core/i18n';

import {
  GenerationRequest,
  GenerationRequestStatus,
} from '../../data-access/question-generator.models';
import { failureMessage } from '../../data-access/question-generator.rules';

/** Translation key of each request status; always shown as text, never by color alone. */
export const GENERATION_STATUS_LABELS: Record<GenerationRequestStatus, string> = {
  PENDING: 'theoretical.generator.status.PENDING',
  GENERATING: 'theoretical.generator.status.GENERATING',
  READY: 'theoretical.generator.status.READY',
  FAILED: 'theoretical.generator.status.FAILED',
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
  imports: [DatePipe, GenericBadge, GenericButton, TPipe],
  template: `
    <ul class="requests" [attr.aria-label]="'theoretical.generator.list.label' | t">
      @for (request of requests(); track request.id) {
        <li class="request" [class.followed]="request.id === followedId()">
          <div class="summary">
            <span class="title">
              {{
                (request.totalQuestions === 1
                  ? 'theoretical.generator.list.oneQuestion'
                  : 'theoretical.generator.list.count'
                ) | t: { count: request.totalQuestions }
              }}
            </span>
            <span class="date">
              {{
                'theoretical.generator.list.date'
                  | t: { date: (request.createdAt | date: 'dd/MM/yyyy HH:mm') ?? '' }
              }}
            </span>
            <generic-badge [tone]="tones[request.status]" appearance="outline" size="sm">
              {{ labels[request.status] | t }}
            </generic-badge>
          </div>
          @if (request.status === 'FAILED') {
            <p class="failure">{{ failure(request.failureCode) }}</p>
          }
          <div class="actions">
            @if (request.status === 'READY') {
              <generic-button variant="primary" size="sm" (click)="reviewed.emit(request)">
                {{ 'theoretical.generator.list.review' | t }}
              </generic-button>
            }
            <generic-button
              variant="ghost"
              size="sm"
              [ariaLabel]="
                'theoretical.generator.list.follow'
                  | t: { date: (request.createdAt | date: 'dd/MM/yyyy HH:mm') ?? '' }
              "
              (click)="followed.emit(request)"
            >
              {{
                (request.id === followedId()
                  ? 'theoretical.generator.list.following'
                  : 'theoretical.generator.list.showStatus'
                ) | t
              }}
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
  private readonly i18n = inject(I18nPort);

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
    return failureMessage(code, (key, params) => this.i18n.t(key, params));
  }
}
