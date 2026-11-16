import { DOCUMENT, NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  Injector,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { Subscription } from 'rxjs';

import {
  GenericButton,
  GenericCallout,
  GenericConfirmModal,
  GenericDrawer,
  GenericEmptyState,
} from '@2026-p4-fe/ui';

import { errorStatus } from '../../../../core/http/user-error-message';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { pollEvery } from '../../../../core/utils/poll-every';
import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import { cohortIdSignal } from '../../data-access/cohort-route';
import { cohortDisplayName } from '../../data-access/cohort-settings.models';
import { NotebookService } from '../../data-access/notebook.service';
import { NotebookAddFailure, NotebookState } from '../../ui/course-notebook/notebook.state';
import {
  NotebookConversation,
  NotebookSource,
  isProcessing,
} from '../../data-access/notebook.models';
import { notebookAddFailure, notebookFailure } from '../../ui/course-notebook/notebook.state';
import {
  NotebookAddSourceModalComponent,
  NotebookNewFile,
  NotebookNewLink,
} from '../../ui/course-notebook/notebook-add-source-modal/notebook-add-source-modal.component';
import {
  DEFAULT_CONVERSATION,
  NotebookChatComponent,
} from '../../ui/course-notebook/notebook-chat/notebook-chat.component';
import {
  NotebookSourceEdit,
  NotebookSourceEditModalComponent,
} from '../../ui/course-notebook/notebook-source-edit-modal/notebook-source-edit-modal.component';
import {
  NotebookSourceRequest,
  NotebookSourcesPanelComponent,
} from '../../ui/course-notebook/notebook-sources-panel/notebook-sources-panel.component';

/** How often the list is read again while a source is being processed. */
export const NOTEBOOK_POLL_MS = 3_000;

/** After this long the list stops being read on its own: a source stuck that long needs a retry. */
export const NOTEBOOK_POLL_LIMIT_MS = 10 * 60_000;

/** Screens up to this wide see the sources in a drawer instead of beside the chat. */
const NARROW_QUERY = '(width <= 820px)';

/** The idempotency key of an add, tied to what it was made for. */
interface AddAttempt {
  readonly key: string;
  /** What was sent: another file or link is another add and needs another key. */
  readonly payload: string;
}

/** Identifies what an add sends, so only the same file or link reuses a key. */
export function addPayload(request: NotebookNewFile | NotebookNewLink): string {
  if ('file' in request) {
    const { name, size, lastModified } = request.file;
    return `file:${name}:${size}:${lastModified}`;
  }
  return `link:${request.url.trim()}`;
}

/**
 * "Mi cuaderno": the chat of the course agent, answering only from the sources the student
 * chooses, among the course material and their own. Container: owns the HTTP resources, the
 * state and the actions; everything it shows is composed from `ui/course-notebook`.
 */
@Component({
  selector: 'app-course-notebook-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    GenericButton,
    GenericCallout,
    GenericConfirmModal,
    GenericDrawer,
    GenericEmptyState,
    NgTemplateOutlet,
    NotebookAddSourceModalComponent,
    NotebookChatComponent,
    NotebookSourceEditModalComponent,
    NotebookSourcesPanelComponent,
    TPipe,
  ],
  templateUrl: './course-notebook-page.component.html',
  styleUrl: './course-notebook-page.component.css',
})
export class CourseNotebookPageComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly service = inject(NotebookService);
  private readonly facade = inject(CohortContextFacade);
  private readonly i18n = inject(I18nPort);
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);
  private readonly document = inject(DOCUMENT);

  /**
   * The course comes from the route: this page sits in a child of `:cohortId`. It is a signal
   * because the router reuses the page when only the course changes.
   */
  private readonly routeCohortId = cohortIdSignal(this.route);
  readonly cohortId = computed(() => this.routeCohortId() ?? '');

  protected readonly state = new NotebookState();

  protected readonly courseName = computed(() => {
    const cohort = this.facade.cohort();
    return cohort?.id === this.cohortId() ? cohortDisplayName(cohort) : '';
  });
  protected readonly creditsLink = computed(() => ['/courses', this.cohortId(), 'my-ai-credits']);

  // Reads: the first answer of each one fills the state; later ones (polling) refresh it.
  private readonly requestCohortId = (): string | undefined => this.cohortId() || undefined;
  protected readonly info = this.service.info(this.requestCohortId);
  protected readonly sourcesRef = this.service.sources(this.requestCohortId);
  protected readonly conversationId = signal(DEFAULT_CONVERSATION);
  protected readonly history = this.service.history(
    this.requestCohortId,
    () => this.conversationId() || undefined,
  );
  protected readonly conversationsRef = this.service.conversations(this.requestCohortId);

  protected readonly conversations = computed<readonly NotebookConversation[]>(() =>
    this.conversationsRef.hasValue() ? (this.conversationsRef.value() ?? []) : [],
  );

  /** The course has no notebook for the student: no AI, the agent or the notebook is off. */
  protected readonly unavailable = computed(
    () =>
      (this.info.hasValue() && this.info.value()?.available === false) ||
      errorStatus(this.info.error()) === 409 ||
      errorStatus(this.history.error()) === 409,
  );
  /** Any read failed for a reason other than "not available": the page offers to read again. */
  protected readonly loadFailed = computed(
    () =>
      !this.unavailable() &&
      (this.info.error() !== undefined ||
        this.sourcesRef.error() !== undefined ||
        this.history.error() !== undefined),
  );
  protected readonly firstLoad = computed(
    () => !this.sourcesRef.hasValue() && this.sourcesRef.isLoading(),
  );

  // Own sources: what is being added, edited or deleted, and what each try answered.
  protected readonly addOpen = signal(false);
  protected readonly adding = signal(false);
  protected readonly addFailure = signal<NotebookAddFailure | null>(null);
  protected readonly editing = signal<NotebookSource | null>(null);
  protected readonly editOpen = signal(false);
  protected readonly editBusy = signal(false);
  protected readonly editFailed = signal(false);
  protected readonly deleting = signal<NotebookSource | null>(null);
  protected readonly deleteOpen = signal(false);
  protected readonly sourceActionFailed = signal(false);

  // Conversations (F5).
  protected readonly conversationBusy = signal(false);
  protected readonly conversationFailed = signal(false);
  protected readonly deletingConversation = signal(false);

  // Narrow screens: the sources open as a drawer.
  protected readonly narrow = signal(false);
  protected readonly drawerOpen = signal(false);

  /** Bumped when a source starts being read again, so a poll that gave up starts over. */
  private readonly pollRound = signal(0);

  private addAttempt: AddAttempt | null = null;
  private inFlight: Subscription | null = null;

  protected readonly conversationTitle = computed(
    () => this.conversations().find(item => item.id === this.conversationId())?.title ?? '',
  );

  /** The failure the chat tells; `forbidden` reads as "not available", as there is nothing to retry. */
  protected readonly chatFailure = computed(() => {
    const failure = this.state.failure();
    return failure === 'forbidden' ? 'unavailable' : failure;
  });

  constructor() {
    this.watchNarrowScreens();
    this.resetOnCourseChange();

    effect(() => {
      if (this.info.hasValue()) {
        const info = this.info.value();
        if (info) untracked(() => this.state.loadInfo(info));
      }
    });
    effect(() => {
      if (!this.sourcesRef.hasValue()) return;
      const sources = this.sourcesRef.value();
      if (sources) untracked(() => this.state.loadSources(sources.items, sources.labels));
    });
    effect(() => {
      if (!this.history.hasValue()) return;
      const chat = this.history.value();
      if (chat) untracked(() => this.state.load(chat));
    });

    // While a source is being read the list is asked for again; it stops by itself, and starts
    // over when a source is added or retried.
    effect(onCleanup => {
      this.pollRound();
      if (!this.state.polling()) return;
      const started = Date.now();
      const stop = pollEvery(
        () => {
          if (Date.now() - started > NOTEBOOK_POLL_LIMIT_MS) stop();
          else this.sourcesRef.reload();
        },
        {
          intervalMs: NOTEBOOK_POLL_MS,
          isBusy: () => this.sourcesRef.isLoading(),
          injector: this.injector,
        },
      );
      onCleanup(stop);
    });
  }

  /** Another course in the same page: nothing of the previous one carries over. */
  private resetOnCourseChange(): void {
    let previous: string | null = null;
    effect(() => {
      const id = this.cohortId();
      untracked(() => {
        if (previous !== null && previous !== id) {
          this.inFlight?.unsubscribe();
          this.inFlight = null;
          this.addAttempt = null;
          this.state.reset();
          this.conversationId.set(DEFAULT_CONVERSATION);
          this.addOpen.set(false);
          this.editOpen.set(false);
          this.deleteOpen.set(false);
          this.deletingConversation.set(false);
          this.drawerOpen.set(false);
          this.sourceActionFailed.set(false);
          this.conversationFailed.set(false);
        }
        previous = id;
      });
    });
  }

  private watchNarrowScreens(): void {
    const query = this.document.defaultView?.matchMedia?.(NARROW_QUERY);
    if (!query) return;
    this.narrow.set(query.matches);
    const listener = (event: MediaQueryListEvent): void => {
      this.narrow.set(event.matches);
      if (!event.matches) this.drawerOpen.set(false);
    };
    query.addEventListener('change', listener);
    this.destroyRef.onDestroy(() => query.removeEventListener('change', listener));
  }

  protected reloadAll(): void {
    this.info.reload();
    this.sourcesRef.reload();
    this.history.reload();
  }

  /** Reads the list again and lets the poll start over, as a source is being read again. */
  private refreshProcessing(): void {
    this.pollRound.update(round => round + 1);
    this.sourcesRef.reload();
  }

  // ---- Choosing sources -------------------------------------------------------------------

  protected onSourceChange(change: { id: string; selected: boolean }): void {
    this.state.setSource(change.id, change.selected);
  }

  protected onSourceRequest({ source, action }: NotebookSourceRequest): void {
    this.sourceActionFailed.set(false);
    if (action === 'edit') {
      this.editFailed.set(false);
      this.editing.set(source);
      this.editOpen.set(true);
    } else if (action === 'delete') {
      this.deleting.set(source);
      this.deleteOpen.set(true);
    } else {
      this.service
        .retry(this.cohortId(), source.id)
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: () => this.refreshProcessing(),
          error: () => this.sourceActionFailed.set(true),
        });
    }
  }

  // ---- Adding, editing and deleting an own source ----------------------------------------

  protected openAdd(): void {
    this.addFailure.set(null);
    this.addAttempt = null;
    this.addOpen.set(true);
    this.drawerOpen.set(false);
  }

  protected addFile(request: NotebookNewFile): void {
    const key = this.addKeyFor(request);
    this.startAdding(this.service.addFile(this.cohortId(), request.file, key), request);
  }

  protected addLink(request: NotebookNewLink): void {
    const key = this.addKeyFor(request);
    this.startAdding(this.service.addLink(this.cohortId(), request.url, key), request);
  }

  /** The key of the last try when it sends the same file or link again; a new one otherwise. */
  private addKeyFor(request: NotebookNewFile | NotebookNewLink): string {
    const payload = addPayload(request);
    if (this.addAttempt?.payload !== payload) {
      this.addAttempt = { key: crypto.randomUUID(), payload };
    }
    return this.addAttempt.key;
  }

  private startAdding(
    added: ReturnType<NotebookService['addFile']>,
    extras: { name: string; labelIds: readonly string[] },
  ): void {
    this.adding.set(true);
    this.addFailure.set(null);
    added.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: source => {
        this.addAttempt = null;
        const changes = {
          ...(extras.name && extras.name !== source.name ? { name: extras.name } : {}),
          ...(extras.labelIds.length > 0 ? { labelIds: extras.labelIds } : {}),
        };
        if (Object.keys(changes).length === 0) return this.finishAdding();
        // The source exists already: a failure naming or labelling it does not undo the upload.
        this.service
          .change(this.cohortId(), source.id, changes)
          .pipe(takeUntilDestroyed(this.destroyRef))
          .subscribe({ next: () => this.finishAdding(), error: () => this.finishAdding() });
      },
      error: (error: unknown) => {
        const failure = notebookAddFailure(error);
        // Only a network or server failure keeps the key: the same try may then be repeated.
        if (failure !== 'failed') this.addAttempt = null;
        this.addFailure.set(failure);
        this.adding.set(false);
      },
    });
  }

  private finishAdding(): void {
    this.adding.set(false);
    this.addOpen.set(false);
    this.refreshProcessing();
  }

  protected saveEdit(edit: NotebookSourceEdit): void {
    const source = this.editing();
    if (!source) return;
    this.editBusy.set(true);
    this.editFailed.set(false);
    this.service
      .change(this.cohortId(), source.id, { name: edit.name, labelIds: edit.labelIds })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.editBusy.set(false);
          this.editOpen.set(false);
          this.sourcesRef.reload();
        },
        error: () => {
          this.editBusy.set(false);
          this.editFailed.set(true);
        },
      });
  }

  protected createLabel(name: string): void {
    this.editFailed.set(false);
    this.service
      .createLabel(this.cohortId(), name, null)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.sourcesRef.reload(),
        error: () => this.editFailed.set(true),
      });
  }

  protected confirmDelete(): void {
    const source = this.deleting();
    if (!source) return;
    this.service
      .remove(this.cohortId(), source.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.sourcesRef.reload(),
        error: () => this.sourceActionFailed.set(true),
      });
  }

  // ---- Conversations ----------------------------------------------------------------------

  protected pickConversation(id: string): void {
    if (id === this.conversationId()) return;
    this.inFlight?.unsubscribe();
    this.state.leaveConversation();
    this.conversationId.set(id);
  }

  protected newConversation(): void {
    this.conversationBusy.set(true);
    this.conversationFailed.set(false);
    this.service
      .createConversation(this.cohortId(), this.i18n.t('courses.notebook.chat.newTitle'))
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: created => {
          this.conversationBusy.set(false);
          this.conversationsRef.reload();
          this.pickConversation(created.id);
        },
        error: () => {
          this.conversationBusy.set(false);
          this.conversationFailed.set(true);
        },
      });
  }

  protected askDeleteConversation(): void {
    this.deletingConversation.set(true);
  }

  protected confirmDeleteConversation(): void {
    const id = this.conversationId();
    if (id === DEFAULT_CONVERSATION) return;
    this.conversationBusy.set(true);
    this.service
      .removeConversation(this.cohortId(), id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.conversationBusy.set(false);
          this.pickConversation(DEFAULT_CONVERSATION);
          this.conversationsRef.reload();
        },
        error: () => {
          this.conversationBusy.set(false);
          this.conversationFailed.set(true);
        },
      });
  }

  // ---- Asking -----------------------------------------------------------------------------

  /** Sends the draft, or retries the pending question with its key. */
  protected send(): void {
    const pending = this.state.begin();
    if (!pending) return;
    this.inFlight = this.service
      .ask(this.cohortId(), pending.text, pending.key, {
        ...(pending.documentIds ? { documentIds: pending.documentIds } : {}),
        ...(pending.ownSourceIds.length > 0 ? { ownSourceIds: pending.ownSourceIds } : {}),
        ...(this.conversationId() ? { conversationId: this.conversationId() } : {}),
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: turn => {
          this.state.succeed(turn);
          if (this.conversationId()) this.conversationsRef.reload();
        },
        error: (error: unknown) => {
          const failure = notebookFailure(error);
          this.state.fail(failure);
          // A chosen source is gone or not ready: the list comes again to pick another.
          if (failure === 'noSources' || failure === 'sourcesNotReady') this.sourcesRef.reload();
          // A 409 may mean the turn was being saved: the history then brings it back.
          if (failure === 'unavailable' || errorStatus(error) === 409) this.history.reload();
        },
      });
  }

  protected readonly isProcessing = isProcessing;
}
