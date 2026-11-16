import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  untracked,
  inject,
  input,
  output,
  signal,
} from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericDataList,
  GenericDrawer,
  GenericListItem,
  GenericOptionCards,
  GenericSelect,
  GenericStepper,
  GenericTable,
  GenericTabs,
  GenericTextarea,
  GenericTitle,
  type GenericDataItem,
  type GenericOptionCard,
  type GenericSelectOption,
  type GenericTabItem,
  type GenericTableColumn,
  type GenericTableRow,
  type GenericStep,
} from '@2026-p4-fe/ui';

import { tap } from 'rxjs';

import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { createConfirmFlow } from '../../data-access/confirm-flow';
import { elevationMinutesLeft } from '../../data-access/deadline';
import { PrivacyConsoleApi } from '../../data-access/privacy-console.api';
import { PrivacyElevationService } from '../../data-access/privacy-elevation.service';
import type {
  Preview,
  PrivacyDecision,
  PrivacyScope,
  SealedIdentityReveal,
} from '../../data-access/privacy.models';
import { AppliedTermsTableComponent } from '../../ui/applied-terms-table/applied-terms-table.component';
import { ConfirmFlowDialogComponent } from '../../ui/confirm-flow-dialog/confirm-flow-dialog.component';
import { DeadlineSemaphoreComponent } from '../../ui/deadline-semaphore/deadline-semaphore.component';
import { ExecutionResponsesListComponent } from '../../ui/execution-responses-list/execution-responses-list.component';
import { RequestTimelineComponent } from '../../ui/request-timeline/request-timeline.component';
import { ApiError } from '../../../../core/models/problem-details.model';
import { ExportService } from '../../../../core/services/export.service';
import { HelpHintComponent } from '../../../../core/ui/help-hint/help-hint.component';
import { PRIVACY_HELP_TOPICS } from '../../help-topics';
import { PrivacyPager } from '../../data-access/privacy-pager';
import { safeValue } from '../../data-access/safe-value';

/** Stable codes of the norm that backs a rejection or a partial decision. */
export const DECISION_NORMS = [
  'LEY_25326_ART_17',
  'LEY_25326_ART_16_5',
  'LEY_25326_ART_14_3',
  'IDENTITY_NOT_PROVEN',
  'OTHER',
] as const;

const PROGRESS = ['received', 'identity', 'review', 'decision', 'execution', 'answered'] as const;
/** The step each status is waiting on (a closed request sits on its last step). */
const PROGRESS_INDEX: Readonly<Record<string, number>> = {
  RECEIVED: 1,
  IDENTITY_VERIFIED: 2,
  IN_REVIEW: 3,
  INFO_REQUESTED: 2,
  APPROVED: 4,
  IN_EXECUTION: 4,
  CONFIRMED_BY_ALL: 5,
  // A closed request has gone through every step: all of them show as done.
  INFORMED: 6,
  REJECTED: 6,
  FAILED: 4,
  CANCELLED: 0,
};

const TAB_IDS = ['identity', 'terms', 'inventory', 'decision', 'execution'] as const;

/** Why an answer that is not a clean success may close anyway. */
const JUSTIFICATION_CODES = ['UNCLASSIFIED_DATA', 'SERVICE_ERROR', 'LEGAL_BASIS', 'OTHER'] as const;

/**
 * Detail of a request for a resolver, in tabs: identity (needs the 10-minute privacy elevation),
 * terms and deadlines, inventory by service with the proposed decision, decision, and execution
 * with the status of each service. Every action asks the double confirmation; the irreversible
 * ones ask to type the request number. The requester can never act on their own request.
 */
@Component({
  selector: 'app-request-drawer',
  standalone: true,
  imports: [
    AppliedTermsTableComponent,
    ConfirmFlowDialogComponent,
    DeadlineSemaphoreComponent,
    ExecutionResponsesListComponent,
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericDataList,
    GenericDrawer,
    GenericListItem,
    GenericOptionCards,
    GenericSelect,
    GenericStepper,
    GenericTable,
    GenericTabs,
    GenericTextarea,
    GenericTitle,
    HelpHintComponent,
    NgTemplateOutlet,
    OverlayFocusDirective,
    RequestTimelineComponent,
    TPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './request-drawer.component.html',
  styleUrl: './request-drawer.component.css',
})
export class RequestDrawerComponent {
  protected readonly pager = inject(PrivacyPager);
  protected readonly help = PRIVACY_HELP_TOPICS;
  private readonly api = inject(PrivacyConsoleApi);
  private readonly i18n = inject(I18nPort);
  protected readonly flow = createConfirmFlow();

  readonly scope = input.required<PrivacyScope>();
  readonly requestId = input<string | null>(null);
  readonly closed = output<void>();
  /** A transition happened: the inbox must refresh. */
  readonly changed = output<void>();

  protected readonly tab = signal<string>('identity');
  /**
   * Sensitive reads are audited: each one is asked only while the tab that shows it is open (the
   * inventory also needs the elevation), never when the drawer merely opens.
   */
  private readonly inventoryId = computed(() =>
    this.tab() === 'inventory' && this.elevated() ? this.requestId() : null,
  );
  private readonly evidenceId = computed(() =>
    this.tab() === 'identity' ? this.requestId() : null,
  );
  private readonly executionsId = computed(() =>
    this.tab() === 'execution' ? this.requestId() : null,
  );

  protected readonly detail = this.api.detailResource(this.scope, this.requestId);
  protected readonly inventory = this.api.inventoryResource(this.scope, this.inventoryId);
  protected readonly executions = this.api.executionsResource(this.scope, this.executionsId);
  private readonly evidenceList = this.api.evidenceResource(this.scope, this.evidenceId);
  private readonly exporter = inject(ExportService);
  protected readonly proofFailed = signal(false);
  /** The proofs of the request, named by what the person sees: kind and size, never the id. */
  protected readonly proofs = computed(() =>
    (safeValue(this.evidenceList) ?? []).map((proof, index) => ({
      id: proof.id,
      contentType: proof.contentType,
      label: this.i18n.t('privacy.evidence.item', {
        n: index + 1,
        kind: proof.contentType === 'application/pdf' ? 'PDF' : 'JPG / PNG',
        size: Math.max(1, Math.round(proof.sizeBytes / 1024)),
      }),
    })),
  );
  private readonly templateResource = this.api.templateResource(this.scope);
  /** The dry run the resolver asked for; it is never kept when the request changes. */
  protected readonly preview = signal<Preview | null>(null);
  protected readonly previewFailed = signal(false);
  protected readonly previewing = signal(false);
  private readonly elevation = inject(PrivacyElevationService);
  protected readonly elevationExpiresAt = computed(() => this.elevation.expiresAt(this.scope()));
  private readonly now = signal(new Date());
  protected readonly decision = signal<PrivacyDecision | ''>('');
  protected readonly norm = signal('');
  protected readonly justification = signal('');
  /** Why the identity is unsealed: only the reveal sends it. */
  protected readonly cause = signal('');
  /** The response being justified (`<executionId>:<service>:<phase>`), with its code and note. */
  protected readonly justifying = signal<string | null>(null);
  protected readonly justifyCode = signal('');
  protected readonly justifyNote = signal('');
  /** The note of the two steps done by hand: telling the recipients and delivering. */
  protected readonly stepNote = signal('');
  protected readonly reveal = signal<SealedIdentityReveal | null>(null);

  constructor() {
    const timer = setInterval(() => this.now.set(new Date()), 15_000);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));

    // Another request, or a closed drawer, never inherits what the last one unsealed or typed.
    effect(() => {
      this.requestId();
      untracked(() => {
        this.reveal.set(null);
        this.cause.set('');
        this.justifying.set(null);
        this.justifyCode.set('');
        this.justifyNote.set('');
        this.stepNote.set('');
        this.preview.set(null);
        this.previewFailed.set(false);
        this.decision.set('');
        this.norm.set('');
        this.justification.set('');
        this.tab.set('identity');
      });
    });

    // When the elevation runs out the identity must not stay readable in memory: ask again and
    // the server answers without it.
    effect(() => {
      if (this.elevated()) return;
      untracked(() => {
        this.reveal.set(null);
        if (safeValue(this.detail)?.identity) this.detail.reload();
      });
    });
  }

  protected readonly open = computed(() => this.requestId() !== null);
  protected readonly request = computed(() => safeValue(this.detail)?.request);
  /** Nobody resolves their own request: the back end says it and each row carries `is_own`. */
  protected readonly canAct = computed(
    () => safeValue(this.detail)?.canAct === true && this.request()?.isOwn !== true,
  );
  protected readonly templateTerms = computed(() => safeValue(this.templateResource)?.terms);
  protected readonly elevated = computed(
    () => (safeValue(this.detail)?.elevated ?? false) && this.minutesLeft() > 0,
  );
  protected readonly minutesLeft = computed(() =>
    elevationMinutesLeft(this.elevationExpiresAt(), this.now()),
  );
  protected readonly status = computed(() => this.request()?.status);
  /** The path every request follows, in the words of the person. */
  protected readonly progressSteps = computed<GenericStep[]>(() => {
    this.i18n.lang();
    return PROGRESS.map(id => ({ id, label: this.i18n.t(`privacy.drawer.progress.${id}`) }));
  });
  /** The step that has to be done now: the ones before it are done. */
  protected readonly progressIndex = computed(() => {
    const status = this.status();
    if (!status) return 0;
    return PROGRESS_INDEX[status] ?? 1;
  });
  /** The one thing to do next, in words: the drawer opens with it on every tab. */
  protected readonly nextStep = computed(() => {
    this.i18n.lang();
    const status = this.request()?.status;
    if (!status) return '';
    const key = `privacy.drawer.next.${status}`;
    const text = this.i18n.t(key);
    return text === key ? '' : text;
  });

  protected readonly tabs = computed<GenericTabItem[]>(() => {
    this.i18n.lang();
    return TAB_IDS.map(id => ({ id, label: this.i18n.t(`privacy.drawer.tabs.${id}`) }));
  });

  protected readonly summary = computed<GenericDataItem[]>(() => {
    this.i18n.lang();
    const request = this.request();
    if (!request) return [];
    return [
      {
        label: this.i18n.t('privacy.requests.type'),
        value: this.i18n.t(`privacy.types.${request.type}.title`),
      },
      {
        label: this.i18n.t('privacy.requests.status'),
        value: this.i18n.t(`privacy.status.${request.status}`),
      },
      {
        label: this.i18n.t('privacy.drawer.tier'),
        value: request.resolutionTier
          ? this.i18n.t(`privacy.tiers.${request.resolutionTier}`)
          : null,
      },
      {
        label: this.i18n.t('privacy.drawer.channel'),
        value: request.responseChannel
          ? this.i18n.t(`privacy.channels.${request.responseChannel}`)
          : null,
      },
    ];
  });

  protected readonly identityItems = computed<GenericDataItem[]>(() => {
    this.i18n.lang();
    const identity = safeValue(this.detail)?.identity;
    if (!identity) return [];
    return [
      {
        label: this.i18n.t('privacy.drawer.identity.name'),
        value: `${identity.firstNames ?? ''} ${identity.lastNames ?? ''}`.trim(),
      },
      { label: this.i18n.t('privacy.drawer.identity.email'), value: identity.email },
      { label: this.i18n.t('privacy.drawer.identity.legajo'), value: identity.legajo },
    ];
  });

  protected readonly decisionCards = computed<GenericOptionCard[]>(() => {
    this.i18n.lang();
    return (['APPROVE', 'APPROVE_PARTIAL', 'REJECT'] as const).map(value => ({
      value,
      title: this.i18n.t(`privacy.decisions.${value}`),
      description: this.i18n.t(`privacy.drawer.decision.hints.${value}`),
    }));
  });

  protected readonly normOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return DECISION_NORMS.map(value => ({ value, label: this.i18n.t(`privacy.norms.${value}`) }));
  });

  protected readonly inventoryColumns = computed<GenericTableColumn[]>(() => {
    this.i18n.lang();
    return ['service', 'data', 'category', 'proposed', 'term', 'recipients', 'flags'].map(key => ({
      key,
      header: this.i18n.t(`privacy.drawer.inventory.${key}`),
      priority: key === 'service' || key === 'data' ? ('primary' as const) : ('secondary' as const),
    }));
  });

  protected readonly inventoryRows = computed<GenericTableRow[]>(() => {
    this.i18n.lang();
    return (safeValue(this.inventory)?.entries ?? []).map(entry => ({
      id: `${entry.service}-${entry.dataKey}`,
      service: this.label('privacy.services', entry.service),
      data: this.label('privacy.dataKeys', entry.dataKey),
      category: this.label('privacy.categories', `${entry.category}.name`, String(entry.category)),
      proposed: this.label('privacy.actions', entry.action),
      term:
        entry.termDays === null
          ? this.i18n.t('privacy.terms.noLimit')
          : entry.termDays === 0
            ? this.i18n.t('privacy.terms.immediate')
            : this.i18n.t(entry.termDays === 1 ? 'privacy.terms.dayOne' : 'privacy.terms.days', {
                days: entry.termDays,
              }),
      recipients: entry.recipients ?? '',
      flags: [
        entry.integrated ? '' : this.i18n.t('privacy.drawer.inventory.notIntegrated'),
        entry.blockedByHold ? this.i18n.t('privacy.drawer.inventory.hold') : '',
      ]
        .filter(Boolean)
        .join(' · '),
    }));
  });

  protected readonly proposal = computed(() => safeValue(this.inventory)?.proposal ?? null);

  protected readonly previewColumns = computed<GenericTableColumn[]>(() => {
    this.i18n.lang();
    return ['service', 'category', 'target', 'rows', 'status'].map(key => ({
      key,
      header: this.i18n.t(`privacy.drawer.preview.${key}`),
      priority: key === 'service' || key === 'rows' ? ('primary' as const) : ('secondary' as const),
    }));
  });

  protected readonly previewRows = computed<GenericTableRow[]>(() => {
    this.i18n.lang();
    return (this.preview()?.lines ?? []).map((line, index) => ({
      id: `${index}-${line.service}-${line.target}`,
      service: this.label('privacy.services', line.service),
      category: this.label('privacy.categories', `${line.category}.name`, String(line.category)),
      target: line.target,
      rows: line.rows,
      status: this.label('privacy.drawer.preview.states', line.status),
    }));
  });

  /** A text of the dictionary, or the raw code when this version does not know it. */
  private label(prefix: string, key: string, fallback = key): string {
    const full = `${prefix}.${key}`;
    const text = this.i18n.t(full);
    return text === full ? fallback : text;
  }

  protected readonly decisionReady = computed(() => {
    const decision = this.decision();
    if (!decision) return false;
    return decision === 'APPROVE' || this.norm() !== '';
  });

  /** The execution being followed: the latest one that was not superseded by a newer one. */
  protected readonly execution = computed(() => {
    const list = safeValue(this.executions) ?? [];
    return [...list].reverse().find(item => item.status !== 'SUPERSEDED') ?? list.at(-1) ?? null;
  });
  protected readonly responses = computed(() => this.execution()?.responses ?? []);
  protected readonly pendingIntegration = computed(
    () => this.execution()?.pendingIntegration ?? [],
  );
  /** A failed or silent service can be asked again while the execution is not over, held or not. */
  protected readonly canResend = computed(() => {
    const execution = this.execution();
    return (
      execution !== null &&
      !(['COMPLETED', 'SUPERSEDED'] as string[]).includes(execution.status) &&
      execution.responses.some(response => ['ERROR', 'TIMED_OUT'].includes(response.status))
    );
  });
  protected readonly justificationCodes = JUSTIFICATION_CODES;
  protected readonly justificationOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return JUSTIFICATION_CODES.map(value => ({
      value,
      label: this.i18n.t(`privacy.drawer.execution.justification.codes.${value}`),
    }));
  });
  /** With an official channel, the delivery is recorded before the request is marked informed. */
  protected readonly needsDelivery = computed(
    () => this.request()?.responseChannel === 'OFFICIAL_CHANNEL',
  );

  // ---- actions ---------------------------------------------------------------------------

  private after(): void {
    this.detail.reload();
    this.executions.reload();
    this.changed.emit();
  }

  /** Opens a proof; without the privacy elevation the resolver unlocks first and presses again. */
  protected downloadProof(proof: { id: string; contentType: string }, index: number): void {
    const id = this.requestId();
    if (!id) return;
    if (!this.elevated()) {
      this.unlock();
      return;
    }
    this.proofFailed.set(false);
    this.api.downloadEvidence(this.scope(), id, proof.id).subscribe({
      next: blob =>
        this.exporter.saveBlob(
          blob,
          `${this.i18n.t('privacy.evidence.fileName')}-${index + 1}.${proof.contentType === 'application/pdf' ? 'pdf' : proof.contentType === 'image/png' ? 'png' : 'jpg'}`,
        ),
      error: (error: unknown) => {
        if (error instanceof ApiError && error.code === 'USERS_PRIVACY_ELEVATION_REQUIRED') {
          this.elevation.clear(this.scope());
          this.unlock();
        } else {
          this.proofFailed.set(true);
        }
      },
    });
  }

  protected unlock(): void {
    this.flow.ask({
      title: this.i18n.t('privacy.drawer.elevation.title'),
      message: this.i18n.t('privacy.drawer.elevation.message'),
      confirmLabelKey: 'privacy.drawer.elevation.button',
      run: confirmation =>
        this.api
          .elevate(this.scope(), confirmation)
          .pipe(tap(granted => this.elevation.set(this.scope(), granted.expiresAt))),
      done: () => {
        this.now.set(new Date());
        this.detail.reload();
        this.inventory.reload();
      },
    });
  }

  protected step(action: 'review' | 'verify-identity' | 'reject-identity' | 'request-info'): void {
    const id = this.requestId();
    if (!id) return;
    this.flow.ask({
      title: this.i18n.t(`privacy.drawer.steps.${action}.title`),
      message: this.i18n.t(`privacy.drawer.steps.${action}.message`),
      destructive: action === 'reject-identity',
      confirmLabelKey: `privacy.drawer.steps.${action}.button`,
      successKey: 'privacy.drawer.saved',
      run: confirmation => this.api.act(this.scope(), id, action, confirmation),
      done: () => this.after(),
    });
  }

  protected decide(): void {
    const id = this.requestId();
    const request = this.request();
    const decision = this.decision();
    if (!id || !request || !decision || !this.decisionReady()) return;
    this.flow.ask({
      title: this.i18n.t(`privacy.decisions.${decision}`),
      message: this.i18n.t('privacy.drawer.decision.confirm'),
      destructive: decision === 'REJECT',
      requiresTotp: true,
      confirmLabelKey: 'privacy.drawer.decision.button',
      successKey: 'privacy.drawer.saved',
      run: confirmation =>
        this.api.decide(this.scope(), id, {
          decision,
          norm: this.norm() || undefined,
          justification: this.justification().trim() || undefined,
          confirmation,
        }),
      done: () => {
        this.decision.set('');
        this.norm.set('');
        this.justification.set('');
        this.after();
      },
    });
  }

  protected execute(): void {
    const id = this.requestId();
    const request = this.request();
    if (!id || !request) return;
    this.flow.ask({
      title: this.i18n.t('privacy.drawer.execute.title'),
      message: this.i18n.t(
        `privacy.drawer.execute.message.${request.type === 'ERASURE' ? 'erasure' : 'other'}`,
      ),
      // Executing an access request only exports data: the typed scope is for the irreversible ones.
      scopeToType: request.type === 'ACCESS' ? undefined : request.number,
      destructive: request.type === 'ERASURE',
      requiresTotp: true,
      confirmLabelKey: 'privacy.drawer.execute.button',
      successKey: 'privacy.drawer.saved',
      run: confirmation => this.api.execute(this.scope(), id, confirmation),
      done: () => this.after(),
    });
  }

  /** Sends the same execution again to the services that have not answered. */
  protected resend(): void {
    const id = this.requestId();
    const execution = this.execution();
    if (!id || !execution) return;
    this.flow.ask({
      title: this.i18n.t('privacy.drawer.execution.resend.title'),
      message: this.i18n.t('privacy.drawer.execution.resend.message'),
      confirmLabelKey: 'privacy.drawer.execution.resend.button',
      successKey: 'privacy.drawer.saved',
      run: confirmation => this.api.resend(this.scope(), id, execution.id, confirmation),
      done: () => this.after(),
    });
  }

  protected startJustify(responseId: string): void {
    this.justifying.set(responseId);
    this.justifyCode.set('');
    this.justifyNote.set('');
  }

  protected justify(): void {
    const id = this.requestId();
    const responseId = this.justifying();
    if (!id || !responseId || !this.justifyCode() || this.justifyNote().trim().length < 5) return;
    const justification = { code: this.justifyCode(), note: this.justifyNote().trim() };
    this.flow.ask({
      title: this.i18n.t('privacy.drawer.execution.justification.title'),
      message: this.i18n.t('privacy.drawer.execution.justification.message'),
      confirmLabelKey: 'privacy.drawer.execution.justification.button',
      successKey: 'privacy.drawer.saved',
      run: confirmation =>
        this.api.justify(this.scope(), id, responseId, justification, confirmation),
      done: () => {
        this.justifying.set(null);
        this.after();
      },
    });
  }

  /** Telling the external recipients and delivering are done by hand and recorded with a note. */
  protected recordStep(step: 'external-recipients-notified' | 'delivery'): void {
    const id = this.requestId();
    const note = this.stepNote().trim();
    if (!id || note.length < 5) return;
    this.flow.ask({
      title: this.i18n.t(`privacy.drawer.execution.steps.${step}.title`),
      message: this.i18n.t(`privacy.drawer.execution.steps.${step}.message`),
      confirmLabelKey: `privacy.drawer.execution.steps.${step}.button`,
      successKey: 'privacy.drawer.saved',
      run: confirmation => this.api.recordStep(this.scope(), id, step, note, confirmation),
      done: () => {
        this.stepNote.set('');
        this.after();
      },
    });
  }

  protected markInformed(): void {
    const id = this.requestId();
    if (!id) return;
    this.flow.ask({
      title: this.i18n.t('privacy.drawer.execution.informed.title'),
      message: this.i18n.t('privacy.drawer.execution.informed.message'),
      confirmLabelKey: 'privacy.drawer.execution.informed.button',
      successKey: 'privacy.drawer.saved',
      run: confirmation => this.api.markInformed(this.scope(), id, confirmation),
      done: () => this.after(),
    });
  }

  /** A dry run: it changes nothing, and asks no confirmation, but the read is audited. */
  protected runPreview(): void {
    const id = this.requestId();
    if (!id || this.previewing()) return;
    this.previewing.set(true);
    this.previewFailed.set(false);
    this.api.preview(this.scope(), id).subscribe({
      next: result => {
        this.previewing.set(false);
        this.preview.set(result);
      },
      error: () => {
        this.previewing.set(false);
        this.previewFailed.set(true);
      },
    });
  }

  /** Fills the decision with what the advisor proposes; the resolver still confirms it. */
  protected useProposal(): void {
    const proposal = this.proposal();
    if (!proposal) return;
    const decision = proposal.decision as PrivacyDecision;
    if (!['APPROVE', 'APPROVE_PARTIAL', 'REJECT'].includes(decision)) return;
    this.decision.set(decision);
    this.tab.set('decision');
  }

  protected revealIdentity(): void {
    const userId = safeValue(this.detail)?.identity?.userId;
    if (!userId) return;
    this.flow.ask({
      title: this.i18n.t('privacy.drawer.reveal.title'),
      message: this.i18n.t('privacy.drawer.reveal.message'),
      // The contract asks to type the id of the person.
      scopeToType: userId,
      destructive: true,
      confirmLabelKey: 'privacy.drawer.reveal.button',
      run: confirmation =>
        this.api
          .reveal(this.scope(), userId, this.cause().trim() || 'LEGAL_CAUSE', confirmation)
          .pipe(tap(revealed => this.reveal.set(revealed))),
      done: () => this.after(),
    });
  }
}
