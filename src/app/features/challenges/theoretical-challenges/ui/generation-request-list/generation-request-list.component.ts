import { ChangeDetectionStrategy, Component, inject, input, output } from '@angular/core';

import { GenericBadge, GenericButton, GenericTooltip, ViewMode } from '@2026-p4-fe/ui';

import { LocalDateTimePipe } from '../../../../../core/format';
import { I18nPort, TPipe } from '../../../../../core/i18n';

import {
  GenerationMaterialDocument,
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
  imports: [GenericBadge, GenericButton, GenericTooltip, LocalDateTimePipe, TPipe],
  template: `
    <ul
      class="requests"
      [class.cards]="view() === 'cards'"
      [attr.aria-label]="'theoretical.generator.list.label' | t"
    >
      @for (request of requests(); track request.id) {
        <li class="request" [class.followed]="request.id === followedId()">
          @let about = aboutOf(request);
          @if (about.title) {
            <!-- It can be cut: the whole text opens by focus too, for the keyboard and touch. -->
            <generic-tooltip class="whole-text" [text]="about.title">
              <p class="reference" tabindex="0">{{ about.title }}</p>
            </generic-tooltip>
          }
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
                'theoretical.generator.list.date' | t: { date: request.createdAt | localDateTime }
              }}
            </span>
            <generic-badge [tone]="tones[request.status]" appearance="outline" size="sm">
              {{ labels[request.status] | t }}
            </generic-badge>
          </div>
          @if (about.material) {
            <generic-tooltip class="whole-text" [text]="about.material">
              <p class="material" tabindex="0">
                {{ 'theoretical.generator.list.material' | t: { names: about.material } }}
              </p>
            </generic-tooltip>
          }
          @if (request.status === 'FAILED') {
            <p class="failure" [attr.tabindex]="view() === 'cards' ? 0 : null">
              {{ failure(request.failureCode) }}
            </p>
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
                'theoretical.generator.list.follow' | t: { date: request.createdAt | localDateTime }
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

      /* All the cards measure the same; a long failure scrolls inside the card. */
      .requests.cards {
        grid-template-columns: repeat(auto-fill, minmax(min(22rem, 100%), 1fr));
        grid-auto-rows: 12rem;
      }

      .requests.cards .failure {
        flex: 1;
        min-height: 0;
        overflow-y: auto;
      }

      .requests.cards .failure:focus-visible {
        outline: 2px solid var(--tpi-primary);
        outline-offset: -2px;
      }

      .request {
        display: flex;
        flex-direction: column;
        min-width: 0;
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

      /* The host takes the width of the row, so the text inside it can be cut. */
      .whole-text {
        display: block;
        min-width: 0;
      }

      .reference,
      .material {
        overflow: hidden;
        margin: 0;
        text-overflow: ellipsis;
        white-space: nowrap;
      }

      .reference {
        font-weight: 600;
        color: var(--tpi-text);
      }

      .material {
        color: var(--tpi-text-secondary);
      }

      /* Pinned to the bottom, so the actions of a row of cards line up. */
      .actions {
        margin-block-start: auto;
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
  /** The material of the course, which names the documents of a request. */
  readonly documents = input<GenerationMaterialDocument[]>([]);
  /** As rows or as a grid of cards. */
  readonly view = input<ViewMode>('list');
  /** The request whose status the page is following, if any. */
  readonly followedId = input<string | undefined>(undefined);
  /** The professor wants to follow a request. */
  readonly followed = output<GenerationRequest>();
  /** The professor wants to review the draft of a ready request (HU86). */
  readonly reviewed = output<GenerationRequest>();

  protected readonly labels = GENERATION_STATUS_LABELS;
  protected readonly tones = GENERATION_STATUS_TONES;

  /**
   * What a request was about: the topic asked for and otherwise its documents, the ones the
   * material still has. Nothing when the service does not return what was asked for.
   */
  protected aboutOf(request: GenerationRequest): { title?: string; material?: string } {
    const names = (request.parameters?.documents ?? []).flatMap(({ documentId }) =>
      this.documents()
        .filter(document => document.id === documentId)
        .map(document => document.name),
    );
    const material =
      names.length > 1
        ? this.i18n.t('theoretical.generator.list.moreDocuments', {
            name: names[0],
            count: names.length - 1,
          })
        : names[0];
    const topic = request.parameters?.focusTopic?.trim();
    return topic ? { title: topic, material } : { title: material };
  }

  protected failure(code: string | undefined): string {
    return failureMessage(code, (key, params) => this.i18n.t(key, params));
  }
}
