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
  GenericOptionCards,
  GenericSelect,
  GenericTable,
  GenericTabs,
  GenericTextarea,
  type GenericDataItem,
  type GenericOptionCard,
  type GenericSelectOption,
  type GenericTabItem,
  type GenericTableColumn,
  type GenericTableRow,
} from '@2026-p4-fe/ui';

import { tap } from 'rxjs';

import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { createConfirmFlow } from '../../data-access/confirm-flow';
import { elevationMinutesLeft } from '../../data-access/deadline';
import { PrivacyConsoleApi } from '../../data-access/privacy-console.api';
import { PrivacyElevationService } from '../../data-access/privacy-elevation.service';
import type {
  PrivacyDecision,
  PrivacyScope,
  SealedIdentityReveal,
} from '../../data-access/privacy.models';
import { AppliedTermsTableComponent } from '../../ui/applied-terms-table/applied-terms-table.component';
import { ConfirmFlowDialogComponent } from '../../ui/confirm-flow-dialog/confirm-flow-dialog.component';
import { DeadlineSemaphoreComponent } from '../../ui/deadline-semaphore/deadline-semaphore.component';
import { ExecutionResponsesListComponent } from '../../ui/execution-responses-list/execution-responses-list.component';
import { RequestTimelineComponent } from '../../ui/request-timeline/request-timeline.component';

/** Stable codes of the norm that backs a rejection or a partial decision. */
export const DECISION_NORMS = [
  'LEY_25326_ART_17',
  'LEY_25326_ART_16_5',
  'LEY_25326_ART_14_3',
  'IDENTITY_NOT_PROVEN',
  'OTHER',
] as const;

const TAB_IDS = ['identity', 'terms', 'inventory', 'decision', 'execution'] as const;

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
    GenericOptionCards,
    GenericSelect,
    GenericTable,
    GenericTabs,
    GenericTextarea,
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
  private readonly previewId = computed(() => (this.tab() === 'terms' ? this.requestId() : null));
  private readonly executionId = computed(() =>
    this.tab() === 'execution' ? this.requestId() : null,
  );

  protected readonly detail = this.api.detailResource(this.scope, this.requestId);
  protected readonly inventory = this.api.inventoryResource(this.scope, this.inventoryId);
  protected readonly preview = this.api.previewResource(this.scope, this.previewId);
  protected readonly execution = this.api.executionResource(this.scope, this.executionId);
  private readonly elevation = inject(PrivacyElevationService);
  protected readonly elevationExpiresAt = computed(() => this.elevation.expiresAt(this.scope()));
  private readonly now = signal(new Date());
  protected readonly decision = signal<PrivacyDecision | ''>('');
  protected readonly norm = signal('');
  protected readonly justification = signal('');
  /** Why the identity is unsealed: only the reveal sends it. */
  protected readonly cause = signal('');
  /** Why an unclassified datum may close anyway: only the justification of the execution sends it. */
  protected readonly executionJustification = signal('');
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
        this.executionJustification.set('');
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
        if (this.detail.value()?.identity) this.detail.reload();
      });
    });
  }

  protected readonly open = computed(() => this.requestId() !== null);
  protected readonly request = computed(() => this.detail.value()?.request);
  protected readonly canAct = computed(() => this.detail.value()?.canAct === true);
  protected readonly elevated = computed(
    () => (this.detail.value()?.elevated ?? false) && this.minutesLeft() > 0,
  );
  protected readonly minutesLeft = computed(() =>
    elevationMinutesLeft(this.elevationExpiresAt(), this.now()),
  );
  protected readonly status = computed(() => this.request()?.status);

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
        label: this.i18n.t('privacy.requests.channel'),
        value: request.responseChannel
          ? this.i18n.t(`privacy.channels.${request.responseChannel}`)
          : null,
      },
    ];
  });

  protected readonly identityItems = computed<GenericDataItem[]>(() => {
    this.i18n.lang();
    const identity = this.detail.value()?.identity;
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
    return ['service', 'data', 'category', 'proposed', 'flags'].map(key => ({
      key,
      header: this.i18n.t(`privacy.drawer.inventory.${key}`),
      priority: key === 'service' || key === 'data' ? ('primary' as const) : ('secondary' as const),
    }));
  });

  protected readonly inventoryRows = computed<GenericTableRow[]>(() => {
    this.i18n.lang();
    return (this.inventory.value() ?? []).map(item => ({
      id: `${item.service}-${item.dataKey}`,
      service: this.i18n.t(`privacy.services.${item.service}`),
      data: this.i18n.t(`privacy.dataKeys.${item.dataKey}`),
      category: this.i18n.t(`privacy.categories.${item.category}.name`),
      proposed: this.i18n.t(`privacy.actions.${item.proposedAction}`),
      flags: [
        item.unclassified ? this.i18n.t('privacy.drawer.inventory.unclassified') : '',
        item.blockedByHold ? this.i18n.t('privacy.drawer.inventory.hold') : '',
      ]
        .filter(Boolean)
        .join(' · '),
    }));
  });

  protected readonly decisionReady = computed(() => {
    const decision = this.decision();
    if (!decision) return false;
    return decision === 'APPROVE' || this.norm() !== '';
  });

  protected readonly externalRecipients = computed(
    () => this.execution.value()?.externalRecipients ?? [],
  );
  protected readonly responses = computed(() => this.execution.value()?.responses ?? []);
  protected readonly needsJustification = computed(() =>
    this.responses().some(response => response.state === 'PARTIAL' && !response.justified),
  );

  // ---- actions ---------------------------------------------------------------------------

  private after(): void {
    this.detail.reload();
    this.execution.reload();
    this.changed.emit();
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
      confirmLabelKey: 'privacy.drawer.execute.button',
      successKey: 'privacy.drawer.saved',
      run: confirmation => this.api.execute(this.scope(), id, confirmation),
      done: () => this.after(),
    });
  }

  protected executionAction(
    action: 'resend' | 'justify' | 'notify-external' | 'register-delivery' | 'mark-informed',
    extra: { service?: string; recipient?: string } = {},
  ): void {
    const id = this.requestId();
    if (!id) return;
    this.flow.ask({
      title: this.i18n.t(`privacy.drawer.execution.actions.${action}.title`),
      message: this.i18n.t(`privacy.drawer.execution.actions.${action}.message`),
      confirmLabelKey: `privacy.drawer.execution.actions.${action}.button`,
      successKey: 'privacy.drawer.saved',
      run: confirmation =>
        this.api.executionAction(this.scope(), id, action, confirmation, {
          ...extra,
          justification:
            action === 'justify' ? this.executionJustification().trim() || undefined : undefined,
        }),
      done: () => this.after(),
    });
  }

  protected revealIdentity(): void {
    const userId = this.detail.value()?.identity?.userId;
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
