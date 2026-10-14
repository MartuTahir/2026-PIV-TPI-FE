import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';

import {
  GenericButton,
  GenericCallout,
  GenericCodeBlock,
  GenericEmptyState,
  GenericSpinner,
} from '@2026-p4-fe/ui';

import { I18nPort } from '../../../../../../core/i18n/i18n.port';
import { TPipe } from '../../../../../../core/i18n/t.pipe';
import { EvidenceDetailState, toEventDetail } from '../../evidence-event-detail.state';
import { ConfidenceLabel, ErasureAuditPayload, TimelineItem } from '../../evidence-panel.models';
import { formatEvidenceTimestamp } from '../../evidence-timestamps';

/** Translation key suffixes for confidence labels (same keys as the timeline). */
const CONFIDENCE_LABEL_KEYS: Readonly<Record<ConfidenceLabel, string>> = {
  ATTESTED: 'attested',
  CORROBORATED: 'corroborated',
  CLIENT_REPORTED: 'clientReported',
};

/**
 * Translation keys of the structured field labels. A key outside the map is
 * rendered verbatim, so an unknown payload field is never blank.
 */
const FIELD_LABEL_KEYS: Readonly<Record<string, string>> = {
  path: 'families.fileChange.path',
  op: 'families.fileChange.op',
  linesAdded: 'families.fileChange.changes',
  linesRemoved: 'families.fileChange.changes',
  diff: 'families.fileChange.diff',
  contentHash: 'families.fileSnapshot.contentHash',
  content: 'families.fileSnapshot.content',
  command: 'families.terminalCommand.command',
  cwd: 'families.terminalCommand.cwd',
  startedAt: 'families.terminalCommand.startedAt',
  chunk: 'families.terminalOutput.chunk',
  runId: 'families.run.runId',
  kind: 'families.run.runKind',
  toolchainAlias: 'families.run.toolchainAlias',
  imageDigest: 'families.run.imageDigest',
  exitCode: 'families.run.exitCode',
  durationMs: 'families.run.durationMs',
  terminatedBy: 'families.run.terminatedBy',
  testSummary: 'families.run.testSummary',
  ref: 'families.push.ref',
  oldSha: 'families.push.oldSha',
  newSha: 'families.push.newSha',
  commitCount: 'families.push.commitCount',
  packBytes: 'families.push.packBytes',
  changedFiles: 'families.push.changedFiles',
  addedLines: 'families.push.changes',
  removedLines: 'families.push.changes',
  clientTrigger: 'families.push.clientTrigger',
  reasonCode: 'families.push.reasonCode',
  claimedOldSha: 'families.push.claimedOldSha',
  claimedNewSha: 'families.push.claimedNewSha',
  clientRequestId: 'families.ai.request.clientRequestId',
  interactionKey: 'families.ai.interactionKey',
  aiPolicy: 'families.ai.request.aiPolicy',
  message: 'families.ai.message',
  contextDigest: 'families.ai.request.contextDigest',
  state: 'families.ai.response.state',
  conversationId: 'families.ai.response.conversationId',
  latencyMs: 'families.ai.response.latencyMs',
  llmInteractionId: 'families.ai.response.llmInteractionId',
  model: 'families.ai.response.model',
  tokens: 'families.ai.response.tokens',
  guardAction: 'families.ai.response.guardAction',
  payload: 'families.fields.payload',
};

/** Translation key suffixes of the enum codes rendered as values. */
const VALUE_LABEL_KEYS: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  op: { CREATE: 'create', MODIFY: 'modify', DELETE: 'delete', RENAME: 'rename' },
  runKind: { BUILD: 'build', RUN: 'run', TEST: 'test' },
  terminatedBy: {
    EXIT: 'exit',
    TIMEOUT: 'timeout',
    OOM: 'oom',
    CANCELLED: 'cancelled',
    DAEMON_ERROR: 'daemonError',
  },
  aiState: { completed: 'completed', blocked: 'blocked', unavailable: 'unavailable' },
  pushReason: {
    FORBIDDEN_REF: 'forbiddenRef',
    FORCE_PUSH: 'forcePush',
    DELETION: 'deletion',
    ATTEMPT_NOT_ACTIVE: 'attemptNotActive',
    SESSION_NOT_ACTIVE: 'sessionNotActive',
    PACK_TOO_LARGE: 'packTooLarge',
  },
  clientTrigger: { STUDENT: 'student', AUTO_PERIODIC: 'autoPeriodic', SUBMIT: 'submit' },
};

/** Translation key suffixes of the erasure reasons (CON-008 audit). */
const ERASURE_REASON_LABEL_KEYS: Readonly<Record<string, string>> = {
  CREDENTIAL_EXPOSURE: 'credentialExposure',
  PERSONAL_DATA_EXPOSURE: 'personalDataExposure',
  SENSITIVE_DATA_EXPOSURE: 'sensitiveDataExposure',
};

/**
 * The inline detail of one timeline fact (#6579).
 *
 * It presents the lazy payload read of the container: the per-type structured
 * view when the payload is available, the erasure notice (with the permitted
 * audit) for a CON-008 marker, and the denied / not-found / disabled / error
 * states. Every value is read defensively and an unknown code renders verbatim.
 */
@Component({
  selector: 'app-evidence-event-detail',
  imports: [
    GenericButton,
    GenericCallout,
    GenericCodeBlock,
    GenericEmptyState,
    GenericSpinner,
    TPipe,
  ],
  template: `
    <section class="detail" role="region" [attr.aria-label]="drawerTitle()">
      <header class="detail__head">
        <div class="detail__heading">
          <span class="detail__type">{{ item().type }}</span>
          <span class="detail__time">{{ timestamp(item().serverTs) }}</span>
        </div>
        <generic-button
          variant="ghost"
          size="sm"
          [ariaLabel]="'evidencePanel.detail.drawer.close' | t"
          (click)="closed.emit()"
        >
          {{ 'evidencePanel.detail.close' | t }}
        </generic-button>
      </header>
      <h2 class="detail__title">{{ item().summary }}</h2>
      <p class="detail__confidence">{{ drawerSubtitle() }}</p>
      @switch (state()) {
        @case ('loading') {
          <generic-spinner size="sm" [label]="'evidencePanel.detail.states.loading' | t" />
        }
        @case ('ready') {
          @if (detail(); as d) {
            @switch (d.kind) {
              @case ('file-change') {
                <dl class="detail__fields">
                  @if (d.path) {
                    <div class="detail__field">
                      <dt>{{ fieldLabel('path') }}</dt>
                      <dd class="detail__mono">{{ d.path }}</dd>
                    </div>
                  }
                  @if (d.op) {
                    <div class="detail__field">
                      <dt>{{ fieldLabel('op') }}</dt>
                      <dd>{{ valueLabel('op', d.op) }}</dd>
                    </div>
                  }
                  @if (d.linesAdded !== undefined || d.linesRemoved !== undefined) {
                    <div class="detail__field">
                      <dt>{{ fieldLabel('linesAdded') }}</dt>
                      <dd>{{ lineCounts(d.linesAdded, d.linesRemoved) }}</dd>
                    </div>
                  }
                </dl>
                @if (d.diff; as diff) {
                  <generic-code-block [code]="diff" language="diff" [filename]="d.path ?? ''" />
                }
              }
              @case ('file-snapshot') {
                <dl class="detail__fields">
                  @if (d.path) {
                    <div class="detail__field">
                      <dt>{{ fieldLabel('path') }}</dt>
                      <dd class="detail__mono">{{ d.path }}</dd>
                    </div>
                  }
                  @if (d.contentHash) {
                    <div class="detail__field">
                      <dt>{{ fieldLabel('contentHash') }}</dt>
                      <dd class="detail__mono">{{ d.contentHash }}</dd>
                    </div>
                  }
                </dl>
                @if (d.content; as content) {
                  <generic-code-block [code]="content" [filename]="d.path ?? ''" />
                }
              }
              @case ('terminal-command') {
                <dl class="detail__fields">
                  @if (d.cwd) {
                    <div class="detail__field">
                      <dt>{{ fieldLabel('cwd') }}</dt>
                      <dd class="detail__mono">{{ d.cwd }}</dd>
                    </div>
                  }
                  @if (d.startedAt) {
                    <div class="detail__field">
                      <dt>{{ fieldLabel('startedAt') }}</dt>
                      <dd>{{ timestamp(d.startedAt) }}</dd>
                    </div>
                  }
                </dl>
                @if (d.command; as command) {
                  <generic-code-block [code]="command" />
                }
              }
              @case ('terminal-output') {
                @if (d.chunk; as chunk) {
                  <generic-code-block [code]="chunk" />
                }
                @if (d.truncated) {
                  <p class="detail__note" role="note">
                    {{ 'evidencePanel.detail.families.terminalOutput.truncatedNote' | t }}
                  </p>
                }
              }
              @case ('run-started') {
                <dl class="detail__fields">
                  @if (d.runKind) {
                    <div class="detail__field">
                      <dt>{{ fieldLabel('kind') }}</dt>
                      <dd>{{ valueLabel('runKind', d.runKind) }}</dd>
                    </div>
                  }
                  @if (d.runId) {
                    <div class="detail__field">
                      <dt>{{ fieldLabel('runId') }}</dt>
                      <dd class="detail__mono">{{ d.runId }}</dd>
                    </div>
                  }
                  @if (d.toolchainAlias) {
                    <div class="detail__field">
                      <dt>{{ fieldLabel('toolchainAlias') }}</dt>
                      <dd>{{ d.toolchainAlias }}</dd>
                    </div>
                  }
                  @if (d.imageDigest) {
                    <div class="detail__field">
                      <dt>{{ fieldLabel('imageDigest') }}</dt>
                      <dd class="detail__mono">{{ d.imageDigest }}</dd>
                    </div>
                  }
                </dl>
                @if (d.command; as command) {
                  <generic-code-block [code]="command" />
                }
              }
              @case ('run-finished') {
                <dl class="detail__fields">
                  @if (d.runKind) {
                    <div class="detail__field">
                      <dt>{{ fieldLabel('kind') }}</dt>
                      <dd>{{ valueLabel('runKind', d.runKind) }}</dd>
                    </div>
                  }
                  @if (d.exitCode !== undefined) {
                    <div class="detail__field">
                      <dt>{{ fieldLabel('exitCode') }}</dt>
                      <dd>{{ d.exitCode }}</dd>
                    </div>
                  }
                  @if (d.durationMs !== undefined) {
                    <div class="detail__field">
                      <dt>{{ fieldLabel('durationMs') }}</dt>
                      <dd>{{ durationLabel(d.durationMs) }}</dd>
                    </div>
                  }
                  @if (d.terminatedBy) {
                    <div class="detail__field">
                      <dt>{{ fieldLabel('terminatedBy') }}</dt>
                      <dd>{{ valueLabel('terminatedBy', d.terminatedBy) }}</dd>
                    </div>
                  }
                  @if (d.testSummary; as summary) {
                    <div class="detail__field">
                      <dt>{{ fieldLabel('testSummary') }}</dt>
                      <dd class="detail__counts">
                        @if (summary.passed !== undefined) {
                          <span>
                            {{ 'evidencePanel.detail.families.run.testsPassed' | t }}:
                            {{ summary.passed }}
                          </span>
                        }
                        @if (summary.failed !== undefined) {
                          <span>
                            {{ 'evidencePanel.detail.families.run.testsFailed' | t }}:
                            {{ summary.failed }}
                          </span>
                        }
                        @if (summary.skipped !== undefined) {
                          <span>
                            {{ 'evidencePanel.detail.families.run.testsSkipped' | t }}:
                            {{ summary.skipped }}
                          </span>
                        }
                      </dd>
                    </div>
                  }
                  @if (d.runId) {
                    <div class="detail__field">
                      <dt>{{ fieldLabel('runId') }}</dt>
                      <dd class="detail__mono">{{ d.runId }}</dd>
                    </div>
                  }
                  @if (d.toolchainAlias) {
                    <div class="detail__field">
                      <dt>{{ fieldLabel('toolchainAlias') }}</dt>
                      <dd>{{ d.toolchainAlias }}</dd>
                    </div>
                  }
                  @if (d.imageDigest) {
                    <div class="detail__field">
                      <dt>{{ fieldLabel('imageDigest') }}</dt>
                      <dd class="detail__mono">{{ d.imageDigest }}</dd>
                    </div>
                  }
                </dl>
                @if (d.command; as command) {
                  <generic-code-block [code]="command" />
                }
              }
              @case ('ai-request') {
                @if (d.message; as message) {
                  <generic-code-block [code]="message" />
                }
                <dl class="detail__fields">
                  @if (d.interactionKey) {
                    <div class="detail__field">
                      <dt>{{ fieldLabel('interactionKey') }}</dt>
                      <dd class="detail__mono">{{ d.interactionKey }}</dd>
                    </div>
                  }
                  @if (d.clientRequestId) {
                    <div class="detail__field">
                      <dt>{{ fieldLabel('clientRequestId') }}</dt>
                      <dd class="detail__mono">{{ d.clientRequestId }}</dd>
                    </div>
                  }
                  @if (d.aiPolicy) {
                    <div class="detail__field">
                      <dt>{{ fieldLabel('aiPolicy') }}</dt>
                      <dd>{{ d.aiPolicy }}</dd>
                    </div>
                  }
                  @if (d.contextDigest) {
                    <div class="detail__field">
                      <dt>{{ fieldLabel('contextDigest') }}</dt>
                      <dd class="detail__mono">{{ d.contextDigest }}</dd>
                    </div>
                  }
                </dl>
              }
              @case ('ai-response') {
                @if (d.message; as message) {
                  <generic-code-block [code]="message" />
                }
                <dl class="detail__fields">
                  @if (d.aiState) {
                    <div class="detail__field">
                      <dt>{{ fieldLabel('state') }}</dt>
                      <dd>{{ valueLabel('aiState', d.aiState) }}</dd>
                    </div>
                  }
                  @if (d.latencyMs !== undefined) {
                    <div class="detail__field">
                      <dt>{{ fieldLabel('latencyMs') }}</dt>
                      <dd>{{ durationLabel(d.latencyMs) }}</dd>
                    </div>
                  }
                  @if (d.model) {
                    <div class="detail__field">
                      <dt>{{ fieldLabel('model') }}</dt>
                      <dd>{{ d.model }}</dd>
                    </div>
                  }
                  @if (d.tokens !== undefined) {
                    <div class="detail__field">
                      <dt>{{ fieldLabel('tokens') }}</dt>
                      <dd>{{ d.tokens }}</dd>
                    </div>
                  }
                  @if (d.interactionKey) {
                    <div class="detail__field">
                      <dt>{{ fieldLabel('interactionKey') }}</dt>
                      <dd class="detail__mono">{{ d.interactionKey }}</dd>
                    </div>
                  }
                  @if (d.conversationId) {
                    <div class="detail__field">
                      <dt>{{ fieldLabel('conversationId') }}</dt>
                      <dd class="detail__mono">{{ d.conversationId }}</dd>
                    </div>
                  }
                  @if (d.llmInteractionId) {
                    <div class="detail__field">
                      <dt>{{ fieldLabel('llmInteractionId') }}</dt>
                      <dd class="detail__mono">{{ d.llmInteractionId }}</dd>
                    </div>
                  }
                  @if (d.guardAction) {
                    <div class="detail__field">
                      <dt>{{ fieldLabel('guardAction') }}</dt>
                      <dd>{{ d.guardAction }}</dd>
                    </div>
                  }
                </dl>
              }
              @case ('push-accepted') {
                <dl class="detail__fields">
                  @if (d.ref) {
                    <div class="detail__field">
                      <dt>{{ fieldLabel('ref') }}</dt>
                      <dd class="detail__mono">{{ d.ref }}</dd>
                    </div>
                  }
                  @if (d.commitCount !== undefined) {
                    <div class="detail__field">
                      <dt>{{ fieldLabel('commitCount') }}</dt>
                      <dd>{{ d.commitCount }}</dd>
                    </div>
                  }
                  @if (d.addedLines !== undefined || d.removedLines !== undefined) {
                    <div class="detail__field">
                      <dt>{{ fieldLabel('addedLines') }}</dt>
                      <dd>{{ lineCounts(d.addedLines, d.removedLines) }}</dd>
                    </div>
                  }
                  @if (d.oldSha) {
                    <div class="detail__field">
                      <dt>{{ fieldLabel('oldSha') }}</dt>
                      <dd class="detail__mono">{{ shortSha(d.oldSha) }}</dd>
                    </div>
                  }
                  @if (d.newSha) {
                    <div class="detail__field">
                      <dt>{{ fieldLabel('newSha') }}</dt>
                      <dd class="detail__mono">{{ shortSha(d.newSha) }}</dd>
                    </div>
                  }
                  @if (d.packBytes !== undefined) {
                    <div class="detail__field">
                      <dt>{{ fieldLabel('packBytes') }}</dt>
                      <dd>{{ d.packBytes }}</dd>
                    </div>
                  }
                  @if (d.clientTrigger) {
                    <div class="detail__field">
                      <dt>{{ fieldLabel('clientTrigger') }}</dt>
                      <dd>{{ valueLabel('clientTrigger', d.clientTrigger) }}</dd>
                    </div>
                  }
                </dl>
                @if (d.changedFiles; as files) {
                  @if (files.length > 0) {
                    <p class="detail__label">{{ fieldLabel('changedFiles') }}</p>
                    <ul class="detail__files">
                      @for (file of files; track file) {
                        <li class="detail__mono">{{ file }}</li>
                      }
                    </ul>
                  }
                }
              }
              @case ('push-rejected') {
                <dl class="detail__fields">
                  @if (d.ref) {
                    <div class="detail__field">
                      <dt>{{ fieldLabel('ref') }}</dt>
                      <dd class="detail__mono">{{ d.ref }}</dd>
                    </div>
                  }
                  @if (d.pushReason) {
                    <div class="detail__field">
                      <dt>{{ fieldLabel('reasonCode') }}</dt>
                      <dd>{{ valueLabel('pushReason', d.pushReason) }}</dd>
                    </div>
                  }
                  @if (d.claimedOldSha) {
                    <div class="detail__field">
                      <dt>{{ fieldLabel('claimedOldSha') }}</dt>
                      <dd class="detail__mono">{{ shortSha(d.claimedOldSha) }}</dd>
                    </div>
                  }
                  @if (d.claimedNewSha) {
                    <div class="detail__field">
                      <dt>{{ fieldLabel('claimedNewSha') }}</dt>
                      <dd class="detail__mono">{{ shortSha(d.claimedNewSha) }}</dd>
                    </div>
                  }
                </dl>
              }
              @case ('fields') {
                @if (d.fields.length > 0) {
                  <dl class="detail__fields">
                    @for (field of d.fields; track field.key) {
                      <div class="detail__field">
                        <dt>{{ fieldLabel(field.key) }}</dt>
                        @if (field.json) {
                          <dd>
                            <generic-code-block
                              [code]="field.value"
                              language="json"
                              [showCopyButton]="false"
                            />
                          </dd>
                        } @else {
                          <dd>{{ field.value }}</dd>
                        }
                      </div>
                    }
                  </dl>
                }
              }
            }
          }
        }
        @case ('erased') {
          <section class="detail__erased" aria-labelledby="evidence-detail-erased-title">
            <h3 id="evidence-detail-erased-title">
              {{ 'evidencePanel.detail.erased.title' | t }}
            </h3>
            <p>{{ 'evidencePanel.detail.erased.notice' | t }}</p>
          </section>
          @if (audit(); as record) {
            <section class="detail__audit" aria-labelledby="evidence-detail-audit-title">
              <h4 id="evidence-detail-audit-title">
                {{ 'evidencePanel.detail.erased.auditTitle' | t }}
              </h4>
              <dl class="detail__fields">
                <div class="detail__field">
                  <dt>{{ 'evidencePanel.detail.erased.reason' | t }}</dt>
                  <dd>{{ erasureReasonLabel(record.reason) }}</dd>
                </div>
                <div class="detail__field">
                  <dt>{{ 'evidencePanel.detail.erased.erasedAt' | t }}</dt>
                  <dd>{{ record.erasedAt }}</dd>
                </div>
                <div class="detail__field">
                  <dt>{{ 'evidencePanel.detail.erased.actorId' | t }}</dt>
                  <dd class="detail__mono">{{ record.actorId }}</dd>
                </div>
              </dl>
            </section>
          }
        }
        @case ('denied') {
          <generic-callout tone="red" [title]="'evidencePanel.detail.states.denied.title' | t">
            {{ 'evidencePanel.detail.states.denied.description' | t }}
          </generic-callout>
        }
        @case ('notFound') {
          <generic-empty-state
            [title]="'evidencePanel.detail.states.notFound.title' | t"
            [description]="'evidencePanel.detail.states.notFound.description' | t"
          />
        }
        @case ('disabled') {
          <generic-callout tone="gold" [title]="'evidencePanel.detail.states.disabled.title' | t">
            {{ 'evidencePanel.detail.states.disabled.description' | t }}
            <generic-button variant="ghost" size="sm" (click)="retry.emit()">
              {{ 'evidencePanel.retry' | t }}
            </generic-button>
          </generic-callout>
        }
        @case ('error') {
          <generic-callout tone="red" [title]="'evidencePanel.detail.states.error.title' | t">
            {{ 'evidencePanel.detail.states.error.description' | t }}
            <generic-button variant="ghost" size="sm" (click)="retry.emit()">
              {{ 'evidencePanel.retry' | t }}
            </generic-button>
          </generic-callout>
        }
      }
    </section>
  `,
  styles: `
    .detail {
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
      min-width: 0;
      padding: 1.125rem;
      border: 1px solid var(--tpi-border);
      border-radius: var(--radius-card);
      background: var(--tpi-surface);
    }
    .detail__head {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 0.5rem 1rem;
    }
    .detail__heading {
      display: flex;
      flex-wrap: wrap;
      align-items: baseline;
      gap: 0.5rem;
    }
    .detail__type {
      font-family: var(--tpi-font-mono, monospace);
      font-size: 0.75rem;
      color: var(--tpi-text-secondary);
      letter-spacing: 0.02em;
      overflow-wrap: anywhere;
    }
    .detail__time {
      font-family: var(--tpi-font-mono, monospace);
      font-size: 0.75rem;
      color: var(--tpi-text-secondary);
    }
    .detail__title {
      margin: 0;
      font-size: 1.125rem;
      font-weight: 600;
      line-height: 1.35;
    }
    .detail__confidence {
      margin: 0;
      color: var(--tpi-text-secondary);
      font-size: 0.8125rem;
    }
    .detail__fields {
      display: grid;
      gap: 0.625rem;
      margin: 0 0 1rem;
      border-top: 1px solid var(--tpi-border);
    }
    .detail__field {
      display: grid;
      grid-template-columns: minmax(0, 7.5rem) minmax(0, 1fr);
      gap: 0.25rem 0.625rem;
      align-items: baseline;
      padding: 0.5625rem 0;
      border-bottom: 1px solid var(--tpi-border, #dde3ea);
    }
    .detail__field dt {
      color: var(--tpi-text-secondary, #6b7a8e);
      font-family: var(--tpi-font-mono, 'IBM Plex Mono', monospace);
      font-size: 0.75rem;
      overflow-wrap: anywhere;
    }
    .detail__field dd {
      margin: 0;
      overflow-wrap: anywhere;
      font-family: var(--tpi-font-mono, 'IBM Plex Mono', monospace);
      font-size: 0.8125rem;
      font-weight: 500;
      line-height: 1.5;
    }
    .detail__field dd.text {
      font-family: var(--tpi-font-body, system-ui, sans-serif);
      font-size: 0.9375rem;
      font-weight: 500;
      line-height: 1.4;
    }
    .detail__mono {
      font-family: var(--tpi-font-mono, 'IBM Plex Mono', monospace);
    }
    .detail__counts {
      display: flex;
      flex-wrap: wrap;
      gap: 0.75rem;
    }
    .detail__label {
      margin: 0.75rem 0 0.25rem;
      color: var(--tpi-text-secondary, #475669);
      font-size: 0.8125rem;
    }
    .detail__files {
      margin: 0;
      padding-left: 1.25rem;
    }
    .detail__note {
      margin: 0.5rem 0 0;
      padding: 0.5rem 0.75rem;
      border: 1px solid var(--tpi-border, #dde3ea);
      border-radius: 0.5rem;
      background: var(--tpi-surface, #ffffff);
      font-size: 0.8125rem;
    }
    .detail__erased h3,
    .detail__audit h4 {
      margin: 0 0 0.5rem;
      font-size: 1.125rem;
    }
    .detail__erased p {
      margin: 0;
    }
    .detail__audit {
      margin-top: 1rem;
      padding-top: 1rem;
      border-top: 1px solid var(--tpi-border, #dde3ea);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EvidenceEventDetailComponent {
  private readonly i18n = inject(I18nPort);

  /** The timeline item whose detail is open. */
  readonly item = input.required<TimelineItem>();

  /** The state resolved by the container from the lazy payload read. */
  readonly state = input.required<EvidenceDetailState>();

  /** The payload read, or undefined while it is loading or failed. */
  readonly payload = input<unknown>(undefined);

  /** The permitted erasure audit, or null when absent or unreadable. */
  readonly audit = input<ErasureAuditPayload | null>(null);

  /** Emitted when the detail is closed by any of its controls. */
  readonly closed = output<void>();

  /** Emitted when the professor retries a failed or disabled read. */
  readonly retry = output<void>();

  /** The per-type view model of the payload; never throws, whatever the payload is. */
  readonly detail = computed(() => toEventDetail(this.item().type, this.payload()));

  /**
   * The detail heading: the fact type and its timestamp, so the section's
   * `aria-label` identifies the concrete fact, per the frozen presentation
   * contract.
   */
  readonly drawerTitle = computed(() => {
    this.i18n.lang();
    return this.i18n.t('evidencePanel.detail.drawer.title', {
      type: this.item().type,
      timestamp: this.timestamp(this.item().serverTs),
    });
  });

  /**
   * One backend instant, formatted for display with the active language locale.
   * @param value ISO-8601 instant, or null/blank when the wire carried none
   * @returns the formatted instant, or `?`
   */
  timestamp(value: string | null | undefined): string {
    return formatEvidenceTimestamp(value, this.i18n.locale());
  }

  /** The detail subtitle: how well the fact is proven. */
  readonly drawerSubtitle = computed(() => {
    this.i18n.lang();
    return this.i18n.t('evidencePanel.detail.drawer.subtitle', {
      confidence: this.i18n.t(
        `evidencePanel.confidence.labels.${CONFIDENCE_LABEL_KEYS[this.item().confidence]}`,
      ),
    });
  });

  /**
   * The label of a payload field: the translated label of a known key, or the
   * raw key verbatim (same rule as unknown flag codes).
   * @param key the payload key
   * @returns the label to show
   */
  fieldLabel(key: string): string {
    this.i18n.lang();
    const suffix = FIELD_LABEL_KEYS[key];
    return suffix ? this.i18n.t(`evidencePanel.detail.${suffix}`) : key;
  }

  /**
   * The label of an enum value: the translated label of a known code, or the
   * raw code verbatim.
   * @param group the value family (`op`, `runKind`, ...)
   * @param code the raw code
   * @returns the value text to show
   */
  valueLabel(group: string, code: string): string {
    this.i18n.lang();
    const suffix = VALUE_LABEL_KEYS[group]?.[code];
    return suffix ? this.i18n.t(`evidencePanel.detail.values.${group}.${suffix}`) : code;
  }

  /**
   * The label of an erasure reason: the translated label of a known reason, or
   * the raw code verbatim.
   * @param code the raw reason code
   * @returns the reason text to show
   */
  erasureReasonLabel(code: string): string {
    this.i18n.lang();
    const suffix = ERASURE_REASON_LABEL_KEYS[code];
    return suffix ? this.i18n.t(`evidencePanel.detail.erased.reasonLabels.${suffix}`) : code;
  }

  /**
   * The added / removed line counts, with a missing count shown as `?` instead
   * of a fabricated zero.
   * @param added lines added
   * @param removed lines removed
   * @returns the localized counts
   */
  lineCounts(added: number | undefined, removed: number | undefined): string {
    this.i18n.lang();
    return this.i18n.t('evidencePanel.detail.values.linesChanged', {
      added: added ?? '?',
      removed: removed ?? '?',
    });
  }

  /**
   * A duration in milliseconds with its unit.
   * @param value the duration in ms
   * @returns the localized duration
   */
  durationLabel(value: number): string {
    this.i18n.lang();
    return this.i18n.t('evidencePanel.detail.values.milliseconds', { value });
  }

  /**
   * The short form of a git sha, as GitHub shows it.
   * @param value the full sha
   * @returns its first seven characters
   */
  shortSha(value: string): string {
    return value.slice(0, 7);
  }
}
