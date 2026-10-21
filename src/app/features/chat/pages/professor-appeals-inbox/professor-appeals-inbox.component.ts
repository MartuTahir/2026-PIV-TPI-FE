import { HttpErrorResponse, HttpResourceRef } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  afterNextRender,
  computed,
  inject,
  Injector,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { ActivatedRoute } from '@angular/router';

import {
  GenericButton,
  GenericCallout,
  GenericConfirmModal,
  GenericEmptyState,
  GenericSpinner,
  GenericTabs,
} from '@2026-p4-fe/ui';
import type { GenericTabItem } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import { I18nPort } from '../../../../core/i18n';
import { ToastService } from '../../../../core/services/toast.service';
import { TokenStoreService } from '../../../../core/services/token-store.service';
import { AppealsService } from '../../data-access/appeals.service';
import type { AppealQueueItem, AppealResolutionResult } from '../../data-access/appeals.models';
import { isPlaceholderPersonName } from '../../data-access/person-name';
import { AppealCardComponent } from '../../ui/appeal-card/appeal-card.component';
import {
  AppealResolutionFormComponent,
  type AppealVerdict,
} from '../../ui/appeal-resolution-form/appeal-resolution-form.component';
import { ResolvedPersonNameComponent } from '../../ui/resolved-person-name/resolved-person-name.component';

type AppealInboxTab = 'pending' | 'history';

/** Appeal whose verdict form is open, and the verdict picked for it. */
interface OpenVerdict {
  readonly appeal: AppealQueueItem;
  readonly action: AppealVerdict;
  /** Button that asked for the form, where the focus goes back when it closes. */
  readonly trigger?: HTMLElement | null;
}

/**
 * Smart container component displaying the teacher's pending moderation appeals queue
 * with adjacent message context and resolution controls (HU 4/7 - T05 & T06).
 */
@Component({
  selector: 'app-professor-appeals-inbox',
  standalone: true,
  imports: [
    GenericButton,
    GenericCallout,
    GenericConfirmModal,
    GenericEmptyState,
    GenericSpinner,
    GenericTabs,
    TPipe,
    AppealCardComponent,
    AppealResolutionFormComponent,
    ResolvedPersonNameComponent,
  ],
  template: `
    <section
      class="appeals-inbox"
      [class.appeals-inbox--compact]="compact()"
      aria-labelledby="inbox-title"
    >
      @if (compact()) {
        <!-- The floating panel already titles this screen: keep the heading for screen readers. -->
        <h2 id="inbox-title" class="appeals-inbox__sr-only">
          Bandeja de Apelaciones de Moderación
        </h2>
      }
      @if (!compact() || showsCourseField()) {
        <header class="appeals-inbox__header">
          @if (!compact()) {
            <div>
              <h2 id="inbox-title" class="appeals-inbox__title">
                Bandeja de Apelaciones de Moderación
              </h2>
              <p class="appeals-inbox__subtitle">
                Revise los mensajes bloqueados por la IA, el descargo de los estudiantes y el
                contexto inmediato para dictaminar si habilita el mensaje o confirma la sanción.
              </p>
            </div>
          }
          @if (showsCourseField()) {
            <div class="appeals-inbox__course-bar">
              <label for="course-id-input" class="appeals-inbox__course-label">
                ID del Curso / Comisión:
              </label>
              <div class="appeals-inbox__course-input-row">
                <input
                  id="course-id-input"
                  type="text"
                  class="appeals-inbox__native-input"
                  [value]="activeCourseId()"
                  (change)="onCourseIdChange($event)"
                  placeholder="UUID de la comisión (ej. 3fa85f64...)"
                />
                <generic-button
                  variant="secondary"
                  size="sm"
                  type="button"
                  (click)="refreshAppeals()"
                >
                  Actualizar
                </generic-button>
              </div>
            </div>
          }
        </header>
      }

      <!-- RBAC Security Check (BR-01) -->
      @if (!isAuthorized()) {
        <div class="appeals-inbox__state-container">
          <generic-callout tone="danger" title="Acceso Denegado (BR-01)">
            <p>
              Esta pantalla está restringida exclusivamente a usuarios con rol Docente asignado al
              curso o Administradores de la plataforma.
            </p>
          </generic-callout>
        </div>
      } @else if (!activeCourseId()) {
        <!-- Prompt to enter a course ID if not present in route -->
        <div class="appeals-inbox__state-container">
          <generic-empty-state
            title="Seleccione una comisión"
            description="Ingrese el identificador del curso arriba para consultar su cola de apelaciones pendientes."
          />
        </div>
      } @else {
        <generic-tabs
          idPrefix="appeals-inbox"
          [tabs]="tabItems"
          [activeId]="tab()"
          (tabChange)="onTabChange($event)"
        />

        <div
          class="appeals-panel"
          role="tabpanel"
          [id]="panelIdFor(tab())"
          [attr.aria-labelledby]="tabIdFor(tab())"
        >
          @if (activeError() && shownCount() === 0) {
            <div class="appeals-inbox__state-container">
              <generic-callout tone="danger" title="Error al cargar la cola de apelaciones">
                <p>
                  No se pudo obtener la lista de apelaciones para el curso indicado. Verifique que
                  el servicio de chat esté disponible y que posea permisos de docente sobre la
                  comisión.
                </p>
                @if (appealErrorDetail(); as detail) {
                  <p>{{ detail }}</p>
                }
                <div class="appeals-inbox__retry-row">
                  <generic-button
                    variant="ghost"
                    size="sm"
                    type="button"
                    (click)="refreshAppeals()"
                  >
                    Reintentar
                  </generic-button>
                </div>
              </generic-callout>
            </div>
          } @else if (activeLoading() && shownCount() === 0) {
            <div class="appeals-inbox__state-container">
              <generic-spinner label="Cargando apelaciones de moderación..." />
            </div>
          } @else if (tab() === 'pending' && pendingAppeals().length === 0) {
            <div class="appeals-inbox__state-container">
              <generic-empty-state
                title="Sin apelaciones pendientes"
                description="¡Al día! No hay mensajes bloqueados que requieran dictamen pedagógico en esta comisión."
              />
            </div>
          } @else if (tab() === 'pending') {
            <div class="appeals-inbox__stats-bar">
              <span class="appeals-inbox__badge-count">
                <strong>{{ pendingAppeals().length }}</strong>
                {{
                  pendingAppeals().length === 1 ? 'apelación pendiente' : 'apelaciones pendientes'
                }}
              </span>
            </div>

            <ul class="appeals-inbox__list" role="list">
              @for (item of pendingAppeals(); track item.appealId) {
                <li class="appeals-inbox__item">
                  <app-appeal-card
                    [appeal]="item"
                    [activeAction]="openActionFor(item)"
                    (accept)="onAcceptAppeal(item)"
                    (reject)="onRejectAppeal(item)"
                  >
                    @if (openActionFor(item); as action) {
                      <app-appeal-resolution-form
                        [appeal]="item"
                        [action]="action"
                        (resolved)="onAppealResolved($event)"
                        (alreadyResolved)="onAppealAlreadyResolved()"
                        (noAnswer)="onAppealNoAnswer()"
                        (cancelled)="onResolutionCancelled()"
                        (dirtyChange)="draftDirty.set($event)"
                      />
                    }
                  </app-appeal-card>
                </li>
              }
            </ul>
          } @else if (historyAppeals().length === 0) {
            <div class="appeals-inbox__state-container">
              <generic-empty-state
                title="Sin apelaciones cerradas"
                description="Cuando aceptes o bloquees un mensaje, el resultado queda acá."
              />
            </div>
          } @else {
            <ul class="appeals-inbox__list" role="list">
              @for (item of historyAppeals(); track item.appealId) {
                <li class="appeals-inbox__item">
                  <article
                    class="history-row"
                    [class.history-row--pass]="item.status === 'ACCEPTED'"
                    [class.history-row--block]="item.status === 'REJECTED'"
                  >
                    <header class="history-row__header">
                      <h3 class="history-row__name">
                        @if (placeholderName(item.studentName)) {
                          <app-resolved-person-name
                            [userId]="item.studentId"
                            [fallback]="item.studentName"
                          />
                        } @else {
                          {{ item.studentName }}
                        }
                      </h3>
                      <span
                        class="history-row__status"
                        [class.history-row__status--pass]="item.status === 'ACCEPTED'"
                        [class.history-row__status--block]="item.status === 'REJECTED'"
                      >
                        {{ item.status === 'ACCEPTED' ? 'Pasó' : 'No pasó' }}
                      </span>
                    </header>
                    @if (item.resolutionComment) {
                      <p class="history-row__comment">{{ item.resolutionComment }}</p>
                    }
                  </article>
                </li>
              }
            </ul>
          }
        </div>
      }

      <!-- Unsaved-changes guard: opening another verdict would discard the written rationale. -->
      <generic-confirm-modal
        [(open)]="discardOpen"
        destructive
        [title]="'chat.appealResolution.discardTitle' | t"
        [message]="'chat.appealResolution.discardMessage' | t"
        [confirmLabel]="'chat.appealResolution.discardConfirm' | t"
        [cancelLabel]="'chat.appealResolution.discardCancel' | t"
        (confirmed)="discardAndOpen()"
        (cancelled)="keepWriting()"
      />
    </section>
  `,
  styles: `
    :host {
      display: flex;
      flex: 1 1 auto;
      width: 100%;
      min-height: 100%;
    }

    .appeals-inbox {
      display: grid;
      align-content: start;
      justify-items: stretch;
      gap: 0.85rem;
      width: 100%;
      min-height: 100%;
      padding: 1rem;
      text-align: start;
    }

    .appeals-panel {
      display: grid;
      gap: 0.75rem;
      width: 100%;
      min-width: 0;
    }

    .history-row {
      display: grid;
      gap: 0.4rem;
      padding: 0.7rem 0.8rem;
      border: 1px solid var(--border-subtle, var(--tpi-border));
      border-left-width: 4px;
      border-radius: var(--radius-card, 0.5rem);
      background: var(--bg-surface, var(--tpi-surface));
    }

    .history-row--pass {
      border-left-color: var(--tpi-success);
    }

    .history-row--block {
      border-left-color: var(--tpi-danger);
    }

    .history-row__header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.5rem;
    }

    .history-row__name {
      margin: 0;
      font-size: var(--fs-ui);
      font-weight: 700;
    }

    /* The text keeps the normal text colour on a light tint, so it reads in both themes. */
    .history-row__status {
      flex: 0 0 auto;
      padding: 0.15rem 0.55rem;
      border: 1px solid transparent;
      border-radius: 999px;
      color: var(--text-primary, var(--tpi-text));
      font-size: var(--fs-small);
      font-weight: 700;
    }

    .history-row__status--pass {
      border-color: var(--tpi-success);
      background: color-mix(in srgb, var(--tpi-success) 16%, transparent);
    }

    .history-row__status--block {
      border-color: var(--tpi-danger);
      background: color-mix(in srgb, var(--tpi-danger) 16%, transparent);
    }

    .history-row__comment {
      margin: 0;
      color: var(--text-muted, var(--tpi-text-secondary));
      font-size: var(--fs-small);
      line-height: 1.4;
    }

    .appeals-inbox__sr-only {
      position: absolute;
      width: 1px;
      height: 1px;
      margin: -1px;
      padding: 0;
      overflow: hidden;
      border: 0;
      white-space: nowrap;
      clip-path: inset(50%);
    }

    .appeals-inbox__header,
    .appeals-inbox__list,
    .appeals-inbox__state-container,
    .appeals-inbox__stats-bar,
    .appeals-inbox__course-bar {
      width: 100%;
    }

    .appeals-inbox__header {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 1rem;
      padding-bottom: 1.25rem;
      border-bottom: 1px solid var(--border-subtle, var(--tpi-border));
    }

    .appeals-inbox__title {
      margin: 0 0 0.5rem;
      font-size: 1.5rem;
      font-weight: 700;
      color: var(--text-primary, var(--tpi-text));
    }

    .appeals-inbox__subtitle {
      margin: 0;
      font-size: 0.95rem;
      line-height: 1.5;
      color: var(--text-muted, var(--tpi-text-secondary));
    }

    .appeals-inbox__course-bar {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 0.5rem;
      padding: 0.85rem 1rem;
      border: 1px solid var(--border-subtle, var(--tpi-border));
      border-radius: var(--radius-control, 0.375rem);
      background: var(--bg-surface-alt, var(--tpi-surface));
    }

    .appeals-inbox__course-label {
      font-size: 0.85rem;
      font-weight: 600;
      color: var(--text-muted, var(--tpi-text-secondary));
    }

    .appeals-inbox__course-input-row {
      display: flex;
      gap: 0.5rem;
      align-items: center;
    }

    .appeals-inbox__native-input {
      flex: 1;
      padding: 0.45rem 0.75rem;
      border: 1px solid var(--border-control, var(--tpi-border));
      border-radius: var(--radius-control, 0.375rem);
      background: var(--bg-surface, var(--tpi-surface));
      color: var(--text-primary, var(--tpi-text));
      font-size: 0.9rem;
      outline: none;
    }

    .appeals-inbox__native-input:focus {
      border-color: var(--tpi-primary, #6366f1);
    }

    .appeals-inbox__state-container {
      padding: 2rem 0;
    }

    .appeals-inbox__retry-row {
      margin-top: 0.75rem;
    }

    .appeals-inbox__stats-bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 0.5rem 0;
    }

    .appeals-inbox__badge-count {
      font-size: 0.9rem;
      color: var(--tpi-text-secondary, #9ca3af);
    }

    .appeals-inbox__list {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: 1.25rem;
      margin: 0;
      padding: 0;
      list-style: none;
    }

    .appeals-inbox__item {
      min-width: 0;
      margin: 0;
      padding: 0;
    }

    .appeals-inbox--compact {
      grid-template-columns: minmax(0, 1fr);
      align-content: start;
      justify-items: stretch;
      min-height: 0;
      padding: 0.75rem;
    }

    .appeals-inbox--compact .appeals-inbox__title {
      font-size: var(--fs-body);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProfessorAppealsInboxComponent {
  private readonly appealsService = inject(AppealsService);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nPort);
  private readonly tokenStore = inject(TokenStoreService);
  private readonly route = inject(ActivatedRoute);
  private readonly tabs = viewChild(GenericTabs);
  private readonly injector = inject(Injector);
  private readonly pendingStatus = signal('PENDING');
  private readonly acceptedStatus = signal('ACCEPTED');
  private readonly rejectedStatus = signal('REJECTED');

  /** Optional input when embedding component with predefined course. */
  readonly courseIdInput = input<string | null>(null);
  /**
   * Fits the floating chat panel: shorter header, and the course field stays
   * hidden when the panel already chose a course. An admin has no course, so
   * the field stays visible and the queue can load.
   */
  readonly compact = input(false);

  /** The manual course field is the only way to pick a course when none is bound. */
  readonly showsCourseField = computed(() => !this.compact() || !this.courseIdInput());

  /** Internal signal tracking the currently selected course UUID. */
  private readonly selectedCourseId = signal<string | null>(null);

  /** Resolved course identifier from input, route param or internal selection. */
  readonly activeCourseId = computed(() => {
    if (this.courseIdInput()) {
      return this.courseIdInput();
    }
    if (this.selectedCourseId()) {
      return this.selectedCourseId();
    }
    const paramId = this.route.snapshot.paramMap.get('courseId');
    if (paramId) {
      return paramId;
    }
    const queryId = this.route.snapshot.queryParamMap.get('courseId');
    return queryId ?? null;
  });

  /** RBAC Authority check enforcing BR-01: requires PROFESSOR or ADMIN. */
  readonly isAuthorized = computed(() => {
    const roles = this.tokenStore.roles();
    return roles.includes('PROFESSOR') || roles.includes('ADMIN');
  });

  readonly tab = signal<AppealInboxTab>('pending');

  /** Verdicts from this session, so the comment is visible before the queue reloads. */
  private readonly localClosures = signal<readonly AppealQueueItem[]>([]);

  /** Whether the history tab was opened. Its two queues are not requested before that. */
  private readonly historyOpened = signal(false);
  private readonly historyCourseId = computed(() =>
    this.historyOpened() ? this.activeCourseId() : null,
  );

  /** Declarative reactive resource fetching appeals via httpResource. */
  readonly pendingResource = this.appealsService.getAppealsResource(
    this.activeCourseId,
    this.pendingStatus,
  );
  readonly acceptedResource = this.appealsService.getAppealsResource(
    this.historyCourseId,
    this.acceptedStatus,
  );
  readonly rejectedResource = this.appealsService.getAppealsResource(
    this.historyCourseId,
    this.rejectedStatus,
  );

  readonly tabItems: GenericTabItem[] = [
    { id: 'pending', label: 'Pendientes' },
    { id: 'history', label: 'Historial' },
  ];

  /** Filtered list of pending appeals. */
  readonly pendingAppeals = computed(() =>
    this.itemsOf(this.pendingResource).filter(item => item.status === 'PENDING' || !item.status),
  );

  /** Closed appeals, newest first, with the comment written in this session if the queue omits it. */
  readonly historyAppeals = computed(() => {
    const byId = new Map<string, AppealQueueItem>();
    for (const item of [
      ...this.itemsOf(this.acceptedResource),
      ...this.itemsOf(this.rejectedResource),
    ]) {
      if (item.status === 'ACCEPTED' || item.status === 'REJECTED') {
        byId.set(item.appealId, item);
      }
    }
    for (const item of this.localClosures()) {
      const saved = byId.get(item.appealId);
      const savedComment = saved?.resolutionComment?.trim();
      let resolutionComment = item.resolutionComment;
      if (savedComment) resolutionComment = savedComment;
      byId.set(item.appealId, {
        ...(saved ?? item),
        status: item.status,
        resolutionComment,
        resolvedAt: saved?.resolvedAt ?? item.resolvedAt,
      });
    }
    return [...byId.values()].sort((left, right) =>
      (right.resolvedAt ?? right.createdAt).localeCompare(left.resolvedAt ?? left.createdAt),
    );
  });

  readonly shownCount = computed(() =>
    this.tab() === 'pending' ? this.pendingAppeals().length : this.historyAppeals().length,
  );

  readonly activeLoading = computed(() =>
    this.tab() === 'pending'
      ? this.pendingResource.isLoading()
      : this.acceptedResource.isLoading() || this.rejectedResource.isLoading(),
  );

  readonly activeError = computed(() =>
    this.tab() === 'pending'
      ? this.pendingResource.error()
      : (this.acceptedResource.error() ?? this.rejectedResource.error()),
  );

  /** Status the server returned when the queue could not be loaded. */
  readonly appealErrorDetail = computed(() => {
    const error = this.activeError();
    if (!error) return '';
    if (error instanceof HttpErrorResponse) {
      const body = typeof error.error === 'string' ? error.error : error.message;
      return `${error.status} ${body}`.trim();
    }
    return error instanceof Error ? error.message : '';
  });

  /** Verdict form open inside a card (T06). Only one is open at a time. */
  readonly openVerdict = signal<OpenVerdict | null>(null);

  /** Whether the open form already has a rationale written. */
  readonly draftDirty = signal(false);

  /** Verdict asked for while another card had a rationale written; waits for the guard. */
  readonly queuedVerdict = signal<OpenVerdict | null>(null);
  readonly discardOpen = signal(false);

  /** Button that opened the form, where the focus goes back when it closes. */
  private returnFocusTo: HTMLElement | null = null;

  /** Updates the selected course id from user input. */
  onCourseIdChange(event: Event): void {
    const target = event.target as HTMLInputElement;
    this.selectedCourseId.set(target.value.trim() || null);
  }

  /** Reloads the pending queue and, once the history was opened, the closed history. */
  refreshAppeals(): void {
    this.pendingResource.reload();
    if (this.historyOpened()) {
      this.acceptedResource.reload();
      this.rejectedResource.reload();
    }
  }

  onTabChange(item: GenericTabItem): void {
    const next = item.id === 'history' ? 'history' : 'pending';
    if (next === 'history') this.historyOpened.set(true);
    this.tab.set(next);
  }

  panelIdFor(tabId: string): string {
    return this.tabs()?.panelId(tabId) ?? `appeals-inbox-panel-${tabId}`;
  }

  tabIdFor(tabId: string): string {
    return this.tabs()?.tabId(tabId) ?? `appeals-inbox-tab-${tabId}`;
  }

  placeholderName(name: string): boolean {
    return isPlaceholderPersonName(name);
  }

  /** Verdict whose form is open inside this card, or null. */
  openActionFor(item: AppealQueueItem): AppealVerdict | null {
    const open = this.openVerdict();
    return open?.appeal.appealId === item.appealId ? open.action : null;
  }

  /** "Dejar pasar": opens the verdict form inside the card with ACCEPTED. */
  onAcceptAppeal(appeal: AppealQueueItem): void {
    this.requestVerdict({ appeal, action: 'ACCEPTED' });
  }

  /** "Bloquear": opens the verdict form inside the card with REJECTED. */
  onRejectAppeal(appeal: AppealQueueItem): void {
    this.requestVerdict({ appeal, action: 'REJECTED' });
  }

  /** Confirmed in the guard: drops the written rationale and opens the requested form. */
  discardAndOpen(): void {
    const next = this.queuedVerdict();
    this.queuedVerdict.set(null);
    if (next) this.openForm(next);
  }

  /** Cancelled in the guard: the open form and its rationale stay as they were. */
  keepWriting(): void {
    this.queuedVerdict.set(null);
  }

  /** The teacher closed the form without sending it. */
  onResolutionCancelled(): void {
    this.closeForm();
  }

  /**
   * Somebody resolved this appeal first, or an earlier click of this teacher did and its answer was
   * lost. The card on screen is stale: the form closes, the queue is read again and the teacher is told.
   */
  onAppealAlreadyResolved(): void {
    this.closeForm();
    this.refreshAppeals();
    this.toast.warning(this.i18n.t('chat.appealResolution.errorAlreadyResolved'));
  }

  /**
   * The request got no answer in time. The verdict may have been stored, so the queue is read again:
   * if it was, the card leaves by itself. The form stays open with its rationale so it can be sent again.
   */
  onAppealNoAnswer(): void {
    this.refreshAppeals();
  }

  /** Callback when appeal is successfully resolved. */
  onAppealResolved(result: AppealResolutionResult): void {
    const appeal = this.openVerdict()?.appeal;
    if (appeal) {
      const closed: AppealQueueItem = {
        ...appeal,
        status: result.status,
        resolutionComment: result.resolutionComment ?? '',
        resolvedAt: result.resolvedAt,
      };
      this.localClosures.update(list => [
        closed,
        ...list.filter(item => item.appealId !== closed.appealId),
      ]);
    }
    this.openVerdict.set(null);
    this.draftDirty.set(false);
    this.returnFocusTo = null;
    // The verdict leaves the pending queue and joins one closed queue. The session list
    // already shows it, so only those two are asked again, and the other one is left alone.
    this.pendingResource.reload();
    if (this.historyOpened()) {
      (result.status === 'ACCEPTED' ? this.acceptedResource : this.rejectedResource).reload();
    }
    this.historyOpened.set(true);
    this.tab.set('history');
  }

  private itemsOf(
    resource: HttpResourceRef<AppealQueueItem[] | undefined>,
  ): readonly AppealQueueItem[] {
    if (resource.error()) return [];
    const value = resource.value();
    return Array.isArray(value) ? value : [];
  }

  /**
   * Opens a verdict form. Switching the verdict of the open card keeps its rationale; opening
   * another card while a rationale is written asks first, so it is not lost by accident.
   */
  private requestVerdict(verdict: OpenVerdict): void {
    const active = document.activeElement;
    const next = { ...verdict, trigger: active instanceof HTMLElement ? active : null };
    const open = this.openVerdict();
    if (open && open.appeal.appealId !== next.appeal.appealId && this.draftDirty()) {
      this.queuedVerdict.set(next);
      this.discardOpen.set(true);
      return;
    }
    this.openForm(next);
  }

  private openForm(next: OpenVerdict): void {
    const switchingCard = this.openVerdict()?.appeal.appealId !== next.appeal.appealId;
    if (switchingCard) {
      this.draftDirty.set(false);
      this.returnFocusTo = next.trigger ?? null;
    }
    this.openVerdict.set(next);
  }

  private closeForm(): void {
    const target = this.returnFocusTo;
    this.openVerdict.set(null);
    this.draftDirty.set(false);
    this.returnFocusTo = null;
    if (target) {
      afterNextRender(() => target.focus(), { injector: this.injector });
    }
  }
}
