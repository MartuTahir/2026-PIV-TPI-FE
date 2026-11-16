import { HttpClient, HttpContext, HttpResourceRef } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';

import { Observable } from 'rxjs';

import { API } from '../../../core/config/api.config';
import { HttpGenericService, skipErrorToast } from '../../../core/http';
import { mapBlobProblem } from '../../../core/http/blob-problem';
import { I18nPort } from '../../../core/i18n';
import { SKIP_ERROR_TOAST } from '../../../core/interceptors/auth.interceptor';

import type {
  AdminRequestDetail,
  AuditEntry,
  CalendarDay,
  ChainVerification,
  DataBatch,
  InactiveAccount,
  DataRequest,
  DecisionBody,
  Elevation,
  EvidenceFile,
  Execution,
  ExpectedService,
  Inventory,
  Justification,
  Preview,
  RestoreRun,
  TemplateDiff,
  TemplateVersion,
  Floor,
  HoldRequest,
  InboxQuery,
  InboxSummary,
  Page,
  PrivacyProfile,
  PrivacyScope,
  RestoreResult,
  SweepResult,
  TruncateResult,
  RetentionHold,
  RetentionTemplate,
  SealedIdentityReveal,
  StrongConfirmation,
  Term,
  TasksResponse,
} from './privacy.models';

interface Confirmed {
  readonly confirmation: StrongConfirmation;
}

/**
 * Calls of the privacy consoles: the organization back office (`scope = 'admin'`) and the platform
 * console (`scope = 'platform'`) share one contract, so one service serves both. The platform
 * endpoints never send an organization header: the organization comes from the request row.
 *
 * Reads are resources whose `error()` the screen tells; commands are quiet and the dialog that sent
 * them explains a failure. Methods marked `TODO(PR 3)` call endpoints that tpi-users PR 3 adds.
 */
@Injectable({ providedIn: 'root' })
export class PrivacyConsoleApi {
  private readonly http = inject(HttpGenericService);
  private readonly client = inject(HttpClient);
  private readonly i18n = inject(I18nPort);

  private quiet(): HttpContext {
    return new HttpContext().set(SKIP_ERROR_TOAST, true);
  }

  private url(scope: PrivacyScope, path: string): string {
    return API.privacyConsole(scope, path);
  }

  private read<T>(
    scope: () => PrivacyScope,
    path: () => string | null,
    params?: () => Record<string, string | number | boolean> | undefined,
  ): HttpResourceRef<T | undefined> {
    return this.http.resource<T>(() => {
      const target = path();
      if (target === null) return undefined;
      return { url: this.url(scope(), target), params: params?.(), context: this.quiet() };
    });
  }

  // ---- inbox and detail -----------------------------------------------------------------

  inboxResource(
    scope: () => PrivacyScope,
    query: () => InboxQuery,
  ): HttpResourceRef<Page<DataRequest> | undefined> {
    return this.read<Page<DataRequest>>(
      scope,
      () => 'data-requests/paged',
      (): Record<string, string | number> => {
        const { status, page, size } = query();
        return status ? { status, page, size } : { page, size };
      },
    );
  }

  summaryResource(scope: () => PrivacyScope): HttpResourceRef<InboxSummary | undefined> {
    return this.read<InboxSummary>(scope, () => 'data-requests/summary');
  }

  tasksResource(scope: () => PrivacyScope): HttpResourceRef<TasksResponse | undefined> {
    return this.read<TasksResponse>(
      scope,
      () => 'tasks',
      () => ({ openOnly: true }),
    );
  }

  detailResource(
    scope: () => PrivacyScope,
    id: () => string | null,
  ): HttpResourceRef<AdminRequestDetail | undefined> {
    return this.read<AdminRequestDetail>(scope, () => {
      const value = id();
      return value ? `data-requests/${encodeURIComponent(value)}` : null;
    });
  }

  /** Asks for the 10-minute privacy elevation that unlocks identity and inventory reads. */
  elevate(scope: PrivacyScope, confirmation: StrongConfirmation): Observable<Elevation> {
    return this.http.post<Elevation, Confirmed>(
      this.url(scope, 'elevation'),
      { confirmation },
      { context: skipErrorToast() },
    );
  }

  /** `review` | `verify-identity` | `reject-identity` | `request-info`. */
  act(
    scope: PrivacyScope,
    id: string,
    action: 'review' | 'verify-identity' | 'reject-identity' | 'request-info',
    confirmation: StrongConfirmation,
    message?: string,
  ): Observable<DataRequest> {
    return this.http.post<DataRequest, { message?: string; confirmation: StrongConfirmation }>(
      this.url(scope, `data-requests/${encodeURIComponent(id)}/${action}`),
      { message, confirmation },
      { context: skipErrorToast() },
    );
  }

  decide(scope: PrivacyScope, id: string, body: DecisionBody): Observable<DataRequest> {
    return this.http.post<DataRequest, DecisionBody>(
      this.url(scope, `data-requests/${encodeURIComponent(id)}/decision`),
      body,
      { context: skipErrorToast() },
    );
  }

  // ---- inventory, preview and executions (PR 3 contract) -----------------------------------

  /** The inventory by service with the held data and the proposed decision (a sensitive read). */
  inventoryResource(
    scope: () => PrivacyScope,
    id: () => string | null,
  ): HttpResourceRef<Inventory | undefined> {
    return this.read<Inventory>(scope, () => {
      const value = id();
      return value ? `data-requests/${encodeURIComponent(value)}/inventory` : null;
    });
  }

  /** The proofs attached to a request; the list is open to the resolver, each file is not. */
  evidenceResource(
    scope: () => PrivacyScope,
    id: () => string | null,
  ): HttpResourceRef<readonly EvidenceFile[] | undefined> {
    return this.read<readonly EvidenceFile[]>(scope, () => {
      const value = id();
      return value ? `data-requests/${encodeURIComponent(value)}/evidence` : null;
    });
  }

  /** One proof; it asks for the active privacy elevation (403 `USERS_PRIVACY_ELEVATION_REQUIRED`). */
  downloadEvidence(scope: PrivacyScope, id: string, evidenceId: string): Observable<Blob> {
    return mapBlobProblem(
      this.client.get(
        this.url(
          scope,
          `data-requests/${encodeURIComponent(id)}/evidence/${encodeURIComponent(evidenceId)}`,
        ),
        { responseType: 'blob', context: skipErrorToast() },
      ),
      this.i18n,
    );
  }

  /** A dry run: it counts what the execution would touch and changes nothing. */
  preview(scope: PrivacyScope, id: string): Observable<Preview> {
    return this.http.post<Preview, Record<string, never>>(
      this.url(scope, `data-requests/${encodeURIComponent(id)}/preview`),
      {},
      { context: skipErrorToast() },
    );
  }

  executionsResource(
    scope: () => PrivacyScope,
    id: () => string | null,
  ): HttpResourceRef<readonly Execution[] | undefined> {
    return this.read<readonly Execution[]>(scope, () => {
      const value = id();
      return value ? `data-requests/${encodeURIComponent(value)}/executions` : null;
    });
  }

  /** Irreversible: `typed_scope` of the confirmation is the request number (none for ACCESS). */
  execute(
    scope: PrivacyScope,
    id: string,
    confirmation: StrongConfirmation,
  ): Observable<DataRequest> {
    return this.http.post<DataRequest, Confirmed>(
      this.url(scope, `data-requests/${encodeURIComponent(id)}/execute`),
      { confirmation },
      { context: skipErrorToast() },
    );
  }

  /** Sends the same execution again to the services that have not answered. */
  resend(
    scope: PrivacyScope,
    requestId: string,
    executionId: string,
    confirmation: StrongConfirmation,
  ): Observable<readonly Execution[]> {
    return this.http.post<readonly Execution[], Confirmed>(
      this.url(
        scope,
        `data-requests/${encodeURIComponent(requestId)}/executions/${encodeURIComponent(executionId)}/resend`,
      ),
      { confirmation },
      { context: skipErrorToast() },
    );
  }

  /** `responseId` is `<executionId>:<service>:<phase>`. */
  justify(
    scope: PrivacyScope,
    requestId: string,
    responseId: string,
    justification: Justification,
    confirmation: StrongConfirmation,
  ): Observable<readonly Execution[]> {
    return this.http.post<readonly Execution[], Confirmed & Justification>(
      this.url(
        scope,
        `data-requests/${encodeURIComponent(requestId)}/responses/${encodeURIComponent(responseId)}/justification`,
      ),
      { ...justification, confirmation },
      { context: skipErrorToast() },
    );
  }

  /** The two steps an admin does by hand and records with a note: tell the recipients, deliver. */
  recordStep(
    scope: PrivacyScope,
    id: string,
    step: 'external-recipients-notified' | 'delivery',
    note: string,
    confirmation: StrongConfirmation,
  ): Observable<void> {
    return this.http.post<void, Confirmed & { note: string }>(
      this.url(scope, `data-requests/${encodeURIComponent(id)}/${step}`),
      { note, confirmation },
      { context: skipErrorToast() },
    );
  }

  /** Closes the request as answered; with an official channel it needs the delivery first. */
  markInformed(
    scope: PrivacyScope,
    id: string,
    confirmation: StrongConfirmation,
  ): Observable<{ status: string }> {
    return this.http.post<{ status: string }, Confirmed>(
      this.url(scope, `data-requests/${encodeURIComponent(id)}/informed`),
      { confirmation },
      { context: skipErrorToast() },
    );
  }

  reveal(
    scope: PrivacyScope,
    userId: string,
    cause: string,
    confirmation: StrongConfirmation,
  ): Observable<SealedIdentityReveal> {
    return this.http.post<SealedIdentityReveal, { cause: string } & Confirmed>(
      this.url(scope, `sealed-identities/${encodeURIComponent(userId)}/reveal`),
      { cause, confirmation },
      { context: skipErrorToast() },
    );
  }

  // ---- templates, floors, calendar, profile ------------------------------------------------

  templateVersionsResource(
    scope: () => PrivacyScope,
  ): HttpResourceRef<readonly TemplateVersion[] | undefined> {
    return this.read<readonly TemplateVersion[]>(scope, () => 'retention/template/versions');
  }

  /** What changed between two versions of the template. */
  templateDiffResource(
    scope: () => PrivacyScope,
    versions: () => { from: number; to: number } | null,
  ): HttpResourceRef<TemplateDiff | undefined> {
    return this.read<TemplateDiff>(scope, () => {
      const pair = versions();
      return pair ? `retention/template/versions/${pair.from}/diff/${pair.to}` : null;
    });
  }

  templateResource(scope: () => PrivacyScope): HttpResourceRef<RetentionTemplate | undefined> {
    return this.read<RetentionTemplate>(scope, () => 'retention/template');
  }

  floorsResource(scope: () => PrivacyScope): HttpResourceRef<readonly Floor[] | undefined> {
    // Only the platform publishes the floors; the back end of an organization has no such route and
    // checks every term itself, so asking there would only return a 404.
    return this.read<readonly Floor[]>(scope, () =>
      scope() === 'platform' ? 'retention/floors' : null,
    );
  }

  saveDraft(
    scope: PrivacyScope,
    terms: readonly Term[],
    justification: string | undefined,
    confirmation: StrongConfirmation,
  ): Observable<RetentionTemplate> {
    return this.http.put<
      RetentionTemplate,
      Confirmed & { terms: readonly Term[]; justification?: string }
    >(
      this.url(scope, 'retention/template'),
      { terms, justification, confirmation },
      { context: skipErrorToast() },
    );
  }

  templateAction(
    scope: PrivacyScope,
    action: 'publish' | 'approve',
    confirmation: StrongConfirmation,
  ): Observable<RetentionTemplate> {
    return this.http.post<RetentionTemplate, Confirmed>(
      this.url(scope, `retention/template/${action}`),
      { confirmation },
      { context: skipErrorToast() },
    );
  }

  saveFloors(
    floors: readonly Floor[],
    confirmation: StrongConfirmation,
  ): Observable<readonly Floor[]> {
    return this.http.put<readonly Floor[], Confirmed & { floors: readonly Floor[] }>(
      this.url('platform', 'retention/floors'),
      { floors, confirmation },
      { context: skipErrorToast() },
    );
  }

  calendarResource(
    scope: () => PrivacyScope,
  ): HttpResourceRef<{ days: readonly CalendarDay[] } | undefined> {
    return this.read<{ days: readonly CalendarDay[] }>(scope, () => 'calendar');
  }

  saveCalendar(
    scope: PrivacyScope,
    days: readonly CalendarDay[],
    confirmation: StrongConfirmation,
  ): Observable<{ days: readonly CalendarDay[] }> {
    return this.http.put<
      { days: readonly CalendarDay[] },
      Confirmed & { days: readonly CalendarDay[] }
    >(this.url(scope, 'calendar'), { days, confirmation }, { context: skipErrorToast() });
  }

  profileResource(scope: () => PrivacyScope): HttpResourceRef<PrivacyProfile | undefined> {
    return this.read<PrivacyProfile>(scope, () => 'profile');
  }

  saveProfile(
    scope: PrivacyScope,
    profile: PrivacyProfile,
    confirmation: StrongConfirmation,
  ): Observable<PrivacyProfile> {
    return this.http.put<PrivacyProfile, Confirmed & PrivacyProfile>(
      this.url(scope, 'profile'),
      { ...profile, confirmation },
      { context: skipErrorToast() },
    );
  }

  // ---- audit -------------------------------------------------------------------------------

  auditResource(
    scope: () => PrivacyScope,
    kind: () => 'paged' | 'mine' | 'access-log',
    query: () => { page: number; size: number },
  ): HttpResourceRef<Page<AuditEntry> | undefined> {
    return this.read<Page<AuditEntry>>(scope, () => `audit/${kind()}`, query);
  }

  verifyChainResource(scope: () => PrivacyScope): HttpResourceRef<ChainVerification | undefined> {
    return this.read<ChainVerification>(scope, () => 'audit/verify');
  }

  /** TODO(PR 3): exporting the audit is an irreversible-class action (typed scope). */
  /** CSV of one chain. It needs an active privacy elevation: without it the answer is a 403. */
  exportAudit(scope: PrivacyScope, table: 'AUDIT' | 'ACCESS'): Observable<Blob> {
    return mapBlobProblem(
      this.client.get(this.url(scope, 'audit/export'), {
        params: { table },
        responseType: 'blob',
        context: skipErrorToast(),
      }),
      this.i18n,
    );
  }

  // ---- retention holds (PR 3 contract) -------------------------------------------------------

  holdsResource(scope: () => PrivacyScope): HttpResourceRef<readonly RetentionHold[] | undefined> {
    return this.read<readonly RetentionHold[]>(scope, () => 'retention-holds');
  }

  placeHold(
    scope: PrivacyScope,
    body: { userId: string; reasonCode: string; justification?: string },
    confirmation: StrongConfirmation,
  ): Observable<RetentionHold> {
    return this.http.post<RetentionHold, Confirmed & typeof body>(
      this.url(scope, 'retention-holds'),
      { ...body, confirmation },
      { context: skipErrorToast() },
    );
  }

  releaseHold(
    scope: PrivacyScope,
    id: string,
    confirmation: StrongConfirmation,
  ): Observable<RetentionHold> {
    return this.http.post<RetentionHold, Confirmed>(
      this.url(scope, `retention-holds/${encodeURIComponent(id)}/release`),
      { confirmation },
      { context: skipErrorToast() },
    );
  }

  holdRequestsResource(
    scope: () => PrivacyScope,
  ): HttpResourceRef<readonly HoldRequest[] | undefined> {
    return this.read<readonly HoldRequest[]>(scope, () => 'retention-hold-requests');
  }

  decideHoldRequest(
    scope: PrivacyScope,
    id: string,
    accept: boolean,
    confirmation: StrongConfirmation,
  ): Observable<HoldRequest> {
    return this.http.post<HoldRequest, Confirmed>(
      this.url(
        scope,
        `retention-hold-requests/${encodeURIComponent(id)}/${accept ? 'accept' : 'reject'}`,
      ),
      { confirmation },
      { context: skipErrorToast() },
    );
  }

  // ---- batches and inactivity (organization only, PR 3 contract) -----------------------------

  batchesResource(): HttpResourceRef<readonly DataBatch[] | undefined> {
    return this.read<readonly DataBatch[]>(
      () => 'admin',
      () => 'data-batches',
    );
  }

  createBatch(
    body: { userIds: readonly string[]; reason: string; kind?: string },
    confirmation: StrongConfirmation,
  ): Observable<DataBatch> {
    return this.http.post<DataBatch, Confirmed & typeof body>(
      this.url('admin', 'data-batches'),
      { ...body, confirmation },
      { context: skipErrorToast() },
    );
  }

  /** `execute` asks to type the batch number in `typedScope`. */
  batchAction(
    id: string,
    action: 'approve' | 'cancel' | 'execute',
    confirmation: StrongConfirmation,
  ): Observable<DataBatch> {
    return this.http.post<DataBatch, Confirmed>(
      this.url('admin', `data-batches/${encodeURIComponent(id)}/${action}`),
      { confirmation },
      { context: skipErrorToast() },
    );
  }

  /** Accounts without a login for `days` (30 or more); `days` null asks nothing. */
  inactivePreviewResource(
    days: () => number | null,
  ): HttpResourceRef<readonly InactiveAccount[] | undefined> {
    return this.read<readonly InactiveAccount[]>(
      () => 'admin',
      () => (days() === null ? null : 'inactivity/preview'),
      () => ({ days: days() ?? 0 }),
    );
  }

  warnInactive(days: number, confirmation: StrongConfirmation): Observable<unknown> {
    return this.http.post<unknown, Confirmed & { days: number }>(
      this.url('admin', 'inactivity/warnings'),
      { days, confirmation },
      { context: skipErrorToast() },
    );
  }

  /** Builds a batch from the accounts whose warning was delivered: no removal without a notice. */
  batchInactive(confirmation: StrongConfirmation): Observable<DataBatch> {
    return this.http.post<DataBatch, Confirmed>(
      this.url('admin', 'inactivity/batches'),
      { confirmation },
      { context: skipErrorToast() },
    );
  }

  // ---- platform maintenance (PR 3 contract) --------------------------------------------------

  servicesResource(): HttpResourceRef<readonly ExpectedService[] | undefined> {
    return this.read<readonly ExpectedService[]>(
      () => 'platform',
      () => 'services',
    );
  }

  /** `users` itself cannot be disabled; the timeout is 1 to 720 hours. */
  setService(
    service: string,
    body: { status: string; flows?: readonly string[]; responseTimeoutHours?: number },
    confirmation: StrongConfirmation,
  ): Observable<ExpectedService> {
    return this.http.put<ExpectedService, Confirmed & typeof body>(
      this.url('platform', `services/${encodeURIComponent(service)}`),
      { ...body, confirmation },
      { context: skipErrorToast() },
    );
  }

  restoresResource(): HttpResourceRef<readonly RestoreRun[] | undefined> {
    return this.read<readonly RestoreRun[]>(
      () => 'platform',
      () => 'restores',
    );
  }

  /** `dry_run` is the default; a real run asks to type `SWEEP`. */
  sweep(dryRun: boolean, confirmation: StrongConfirmation): Observable<SweepResult> {
    return this.http.post<SweepResult, Confirmed & { dryRun: boolean }>(
      this.url('platform', 'retention-sweeps'),
      { dryRun, confirmation },
      { context: skipErrorToast() },
    );
  }

  /** Re-applies the erasures already made after a backup restore; asks to type `RESTORE`. */
  restore(confirmation: StrongConfirmation): Observable<RestoreResult> {
    return this.http.post<RestoreResult, Confirmed>(
      this.url('platform', 'restores'),
      { confirmation },
      { context: skipErrorToast() },
    );
  }

  /** Truncates the expired prefix of a chain; asks to type `<table>:<scopeKey>`. */
  truncateChain(
    body: { table: string; scopeKey: string; upToSeq: number },
    confirmation: StrongConfirmation,
  ): Observable<TruncateResult> {
    return this.http.post<TruncateResult, Confirmed & typeof body>(
      this.url('platform', 'chains/truncate'),
      { ...body, confirmation },
      { context: skipErrorToast() },
    );
  }
}
