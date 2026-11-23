import { computed, DestroyRef, inject, Injectable, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  catchError,
  finalize,
  Observable,
  of,
  Subscription,
  switchMap,
  throwError,
  tap,
} from 'rxjs';

import { I18nPort } from '../../../../core/i18n';
import { failureAnswer } from '../calibration.models';
import { mayRetry } from '../course-calibration-api';
import { CopilotApi, newIdempotencyKey } from './copilot-api';
import {
  CopilotPointer,
  clearCopilotPointer,
  readCopilotPointer,
  writeCopilotPointer,
} from './copilot-memory';
import { COPILOT_POLL_CLOCK, pollTurn, TurnPollState } from './copilot-polling';
import {
  CopilotErrorCode,
  CopilotPatchOp,
  CopilotStage,
  CopilotTurnNotice,
  GuideMode,
  isCopilotErrorCode,
  isCopilotTurnNotice,
  OPEN_COPILOT_STAGES,
  SessionView,
  SKILL_ERROR_CODES,
  SkillErrorCode,
  TurnView,
} from './copilot.models';

/** From this many messages with the model on, the screen warns that few are left. */
export const NEAR_LIMIT_TURNS = 35;

/**
 * What the screen shows when a request or a turn fails. Always a code: the store never keeps the
 * backend's `detail` or `title` (the screen translates the code). `NETWORK`, `STILL_THINKING` and
 * `UNEXPECTED` are the front's own.
 */
export type CopilotNotice = CopilotErrorCode | 'NETWORK' | 'STILL_THINKING' | 'UNEXPECTED';

/**
 * What the header says about the last write: nothing yet, in flight, saved, or the last one failed.
 * Only a successful write says "saved": the first load is `idle`, and a failure stays `error` until
 * the next write starts.
 */
export type CopilotSaveState = 'idle' | 'saving' | 'saved' | 'error';

/**
 * The server's reason for one skill of the draft. `index` is its position in `skills[]` (the one it
 * would have if it were accepted); null when the reason is not tied to a position.
 */
export interface SkillProblem {
  readonly index: number | null;
  readonly code: SkillErrorCode;
}

/**
 * @param failure a failed `PATCH .../draft`
 * @returns the skill reasons of its `errors[]` (path `skills[i]`), never the text of the backend
 */
export function skillProblemsOf(failure: unknown): readonly SkillProblem[] {
  const errors = failureAnswer(failure)?.body?.['errors'];
  if (!Array.isArray(errors)) return [];
  const found: SkillProblem[] = [];
  for (const entry of errors as readonly unknown[]) {
    const record = (entry ?? {}) as Record<string, unknown>;
    const code = record['code'];
    if (!(SKILL_ERROR_CODES as readonly unknown[]).includes(code)) continue;
    const path = record['path'] ?? record['field'];
    const match = typeof path === 'string' ? /^skills\[(\d+)\]$/.exec(path) : null;
    found.push({ index: match ? Number(match[1]) : null, code: code as SkillErrorCode });
  }
  return found;
}

/** A message the teacher sent and the server has not accepted yet: kept to retry it. */
interface SendIntent {
  text: string;
  focus: string | null;
  /** The revision the teacher saw when sending: a retry sends the same body. */
  revision: number;
  /** The Idempotency-Key of this message: a retry reuses it, a new message gets a new one. */
  key: string;
}

/**
 * The reason a case request or a rehearsal was rejected, per field (`errors[].path` +
 * `errors[].code`). The store never keeps the backend `message`: the screen translates the code.
 */
export interface CaseProblem {
  readonly path: string;
  readonly code: string;
}

/** The reason a proposal edit was rejected, by its path inside the PATCH (`/patch/{i}/{field}`). */
export interface FieldProblem {
  readonly path: string;
  readonly code: string;
}

/** The closed list of case-request reasons the server sends in `errors[]`. */
export const CASE_ERROR_CODES = [
  'STAGE_REQUIRED',
  'TOO_FEW_CASES',
  'TOO_MANY_CASES',
  'DIMENSIONS_REQUIRED',
  'DIMENSIONS_MISMATCH',
  'SCORE_OUT_OF_RANGE',
  'NO_CASES',
  'CASE_INDEX_OUT_OF_RANGE',
] as const;
export type CaseErrorCode = (typeof CASE_ERROR_CODES)[number];

/** @returns whether a code is one of the case-request reasons. */
export function isCaseErrorCode(value: unknown): value is CaseErrorCode {
  return typeof value === 'string' && (CASE_ERROR_CODES as readonly string[]).includes(value);
}

/** The fields of a draft patch a rejected edit can point at. */
const FIELD_PATH =
  /^\/patch\/\d+\/(name|weight|description|markdown|(low|medium|high)\/(behavior|example))$/;

/** A path of a case request (`stage`, `cases[0].targets.x`, `index`...). */
const CASE_PATH = /^(stage|cases|dimensions|index)(\[|\.|$)/;

/** @returns whether a path points at a field of a case request. */
function isCasePath(path: string): boolean {
  return CASE_PATH.test(path);
}

/**
 * @param failure a rejected case or rehearsal request
 * @returns its `errors[]` as path and code, never the text of the backend; an unknown code on a
 *   case path is kept so the screen can still say something useful
 */
export function caseProblemsOf(failure: unknown): readonly CaseProblem[] {
  const errors = failureAnswer(failure)?.body?.['errors'];
  if (!Array.isArray(errors)) return [];
  const found: CaseProblem[] = [];
  for (const entry of errors as readonly unknown[]) {
    const record = (entry ?? {}) as Record<string, unknown>;
    const code = record['code'];
    const path = record['path'] ?? record['field'];
    if (typeof code !== 'string' || typeof path !== 'string') continue;
    if (isCaseErrorCode(code) || isCasePath(path)) found.push({ path, code });
  }
  return found;
}

/**
 * @param failure a rejected `PATCH .../draft`
 * @returns its field reasons (`/patch/{op}/{field}`), so the proposal editor marks the field
 */
export function fieldProblemsOf(failure: unknown): readonly FieldProblem[] {
  const errors = failureAnswer(failure)?.body?.['errors'];
  if (!Array.isArray(errors)) return [];
  const found: FieldProblem[] = [];
  for (const entry of errors as readonly unknown[]) {
    const record = (entry ?? {}) as Record<string, unknown>;
    const code = record['code'];
    const path = record['path'] ?? record['field'];
    if (typeof code !== 'string' || typeof path !== 'string') continue;
    if (FIELD_PATH.test(path)) found.push({ path, code });
  }
  return found;
}

/** @returns whether a stage is one of the two closing states. */
function isTerminalStage(stage: CopilotStage): boolean {
  return stage === 'DONE' || stage === 'ABANDONED';
}

/** @returns whether a session's expiry date is already behind `now` (an unreadable date is not). */
function isExpired(expiresAt: string, now: number): boolean {
  const at = Date.parse(expiresAt);
  return Number.isFinite(at) && at <= now;
}

/**
 * @param failure a failed request
 * @returns the copilot code of its body, or null when the body has none (or an unknown one)
 */
export function copilotCodeOf(failure: unknown): CopilotErrorCode | null {
  const code = failureAnswer(failure)?.body?.['code'];
  return isCopilotErrorCode(code) ? code : null;
}

/**
 * @param failure a failed handoff
 * @returns the code of the first `errors[]` entry the screen has its own text for (a challenge that
 *   cannot inherit the rubric), never the text of the backend; null when there is none
 */
export function handoffProblemOf(failure: unknown): CopilotErrorCode | null {
  const errors = failureAnswer(failure)?.body?.['errors'];
  if (!Array.isArray(errors)) return null;
  for (const entry of errors as readonly unknown[]) {
    const code = ((entry ?? {}) as Record<string, unknown>)['code'];
    if (code === 'CHALLENGE_RUBRIC_NOT_INHERITABLE') return code;
  }
  return null;
}

/**
 * @param failure a rejected `PATCH .../draft`
 * @returns `SKILLS_NOT_INHERITABLE` when its `errors[]` says a challenge chose the course skills
 *   while the course has no active calibration (path `/patch/{i}/inherit`); null otherwise. Those
 *   paths are neither a skill nor a field, so the other readers of `errors[]` leave them out.
 */
export function skillsInheritProblemOf(failure: unknown): 'SKILLS_NOT_INHERITABLE' | null {
  const errors = failureAnswer(failure)?.body?.['errors'];
  if (!Array.isArray(errors)) return null;
  for (const entry of errors as readonly unknown[]) {
    const record = (entry ?? {}) as Record<string, unknown>;
    const path = record['path'] ?? record['field'];
    if (
      record['code'] === 'SKILLS_NOT_INHERITABLE' &&
      typeof path === 'string' &&
      /^\/patch\/\d+\/inherit$/.test(path)
    ) {
      return 'SKILLS_NOT_INHERITABLE';
    }
  }
  return null;
}

/**
 * State of the calibration copilot screen: one session of one course (and challenge). The store is
 * the only source of truth of the screen; the screen is a set of presentational components. Provided
 * by the page, so leaving it drops the state; the progress itself lives on the server.
 */
@Injectable()
export class CopilotStore {
  private readonly api = inject(CopilotApi);
  private readonly clock = inject(COPILOT_POLL_CLOCK);
  private readonly destroyRef = inject(DestroyRef);
  private readonly i18n = inject(I18nPort);

  private course: string | null = null;
  private sessionId: string | null = null;
  private followSub: Subscription | null = null;
  private followingId: string | null = null;
  private followingKind: 'message' | 'opening' | 'other' = 'opening';
  private intent: SendIntent | null = null;
  private lastRead: (() => void) | null = null;
  private inflight = 0;
  /** What the browser remembers of this course conversation, to restore a finished one (H16). */
  private pointer: CopilotPointer | null = null;

  /** The challenge the session works on (null for the whole course). */
  readonly challengeId = signal<string | null>(null);
  readonly session = signal<SessionView | null>(null);
  readonly loading = signal(false);
  /**
   * When the conversation started (its first turn), if entering resumed a session that already
   * had one; null for a new one. The screen says so, and offers starting again.
   */
  readonly resumedFrom = signal<string | null>(null);
  /** A write is in flight ("Guardando…"). */
  readonly saving = signal(false);
  /** What the header tells about the last write: idle, saving, saved or error (never assumes saved). */
  readonly saveState = signal<CopilotSaveState>('idle');
  /** The copilot's turn in progress (PENDING or RUNNING), restored after a reload too. */
  readonly pendingTurn = signal<TurnView | null>(null);
  /** The last turn that failed, to decide whether to retry it or ask the teacher to reformulate. */
  readonly failedTurn = signal<TurnView | null>(null);
  /** The teacher's message while the server has not accepted it yet. */
  readonly optimisticText = signal<string | null>(null);
  /** The text in the composer. Kept on every failure; cleared only when the turn is accepted. */
  readonly composer = signal('');
  readonly notice = signal<CopilotNotice | null>(null);
  /** True when the last failure came from a stage opening turn (no teacher message to resend). */
  readonly openingFailed = signal(false);
  /** The draft the handoff created: once set, the page navigates to the review by cards. */
  readonly handedOffDraftId = signal<string | null>(null);
  /** The handoff is being sent: the button cannot send it again. */
  readonly handingOff = signal(false);
  /** The calibration draft of the finished conversation, when the browser remembers it. */
  readonly reviewDraftId = signal<string | null>(null);
  /** The key of the handoff in progress or of its last retriable failure. */
  private handoffKey: { intent: string; key: string } | null = null;
  /** The key of the case generation in progress or of its last retriable failure. */
  private generateCasesKey: { intent: string; key: string } | null = null;
  /** The key of the rehearsal in progress or of its last retriable failure. */
  private rehearseKey: { intent: string; key: string } | null = null;
  /**
   * The stage move a 503 could not prepare. The server reverted the stage, so Retry reads the
   * session again and asks for the same move with the revision that came back.
   */
  private retryStage: CopilotStage | null = null;
  /**
   * Why the last edit of the skills was rejected, one entry per skill. The skills task marks each row
   * with it, so the failure is told once and `notice` stays empty.
   */
  readonly skillProblems = signal<readonly SkillProblem[]>([]);
  /** Why a case request or rehearsal was rejected, by field; told once and translated by the page. */
  readonly caseProblems = signal<readonly CaseProblem[]>([]);
  /** Why a proposal edit was rejected, by field inside the PATCH; the editor marks each field. */
  readonly fieldProblems = signal<readonly FieldProblem[]>([]);

  readonly turns = computed(() => this.session()?.turns ?? []);
  readonly stage = computed<CopilotStage | null>(() => this.session()?.stage ?? null);
  readonly revision = computed<number | null>(() => this.session()?.revision ?? null);
  readonly draft = computed(() => this.session()?.bundle_draft ?? null);
  readonly checklist = computed(() => this.session()?.checklist ?? []);
  readonly hasPendingTurn = computed(
    () => this.pendingTurn() !== null || this.optimisticText() !== null,
  );
  /** The conversation was handed off or abandoned: a terminal state, with nothing left to write. */
  readonly finished = computed(() => {
    const stage = this.stage();
    return stage !== null && isTerminalStage(stage);
  });
  /**
   * The conversation cannot take more model messages. The server says it with
   * `turn_limit_reached`; an older server is read from the numbers.
   */
  readonly limitReached = computed(() => {
    const session = this.session();
    if (!session) return false;
    return session.turn_limit_reached ?? session.turn_count >= session.turn_limit;
  });
  /** The notice of the last copilot turn (e.g. a case request made outside the CASES stage). */
  readonly turnNotice = computed<CopilotTurnNotice | null>(() => {
    const last = this.turns().at(-1);
    const notice = last?.notice ?? this.failedTurn()?.notice ?? null;
    return isCopilotTurnNotice(notice) ? notice : null;
  });
  readonly turnsLeft = computed(() => {
    const session = this.session();
    return session ? Math.max(0, session.turn_limit - session.turn_count) : 0;
  });
  readonly nearLimit = computed(() => (this.session()?.turn_count ?? 0) >= NEAR_LIMIT_TURNS);
  /** Whether the checklist of the current stage is complete (the server decides, not the model). */
  readonly stageComplete = computed(() => {
    const stage = this.stage();
    return this.checklist().find(item => item.stage === stage)?.complete ?? false;
  });
  /** One message at a time, in an open stage, while the limit allows it. */
  readonly canSend = computed(() => {
    const session = this.session();
    return (
      session !== null &&
      !this.hasPendingTurn() &&
      OPEN_COPILOT_STAGES.includes(session.stage) &&
      !this.limitReached()
    );
  });

  /**
   * Opens the course session: reads the active one, or creates it when there is none (404). A
   * session with a turn in progress resumes its poll by itself (a reload picks it up).
   *
   * @param courseId the course
   * @param challengeId the challenge, or null for the whole course
   */
  enter(courseId: string, challengeId: string | null = null): void {
    this.lastRead = (): void => this.enter(courseId, challengeId);
    this.course = courseId;
    this.challengeId.set(challengeId);
    this.stopFollowing();
    this.intent = null;
    this.handoffKey = null;
    this.generateCasesKey = null;
    this.rehearseKey = null;
    this.retryStage = null;
    this.optimisticText.set(null);
    this.notice.set(null);
    this.openingFailed.set(false);
    this.failedTurn.set(null);
    this.handedOffDraftId.set(null);
    this.skillProblems.set([]);
    this.caseProblems.set([]);
    this.fieldProblems.set([]);
    this.loading.set(true);
    this.resumedFrom.set(null);
    this.saveState.set('idle');
    // A conversation handed off or abandoned is no longer active: the browser remembers its id so
    // the terminal state is shown again after a reload, without changing what `active` answers.
    this.pointer = readCopilotPointer(courseId, challengeId);
    this.reviewDraftId.set(this.pointer?.draftId ?? null);
    this.api
      .activeSession(courseId, challengeId)
      .pipe(
        tap(session => {
          if (!isTerminalStage(session.stage)) {
            this.resumedFrom.set(session.turns[0]?.created_at ?? null);
          }
        }),
        catchError((failure: unknown) =>
          failureAnswer(failure)?.status === 404
            ? this.resumeRemembered(courseId, challengeId)
            : throwError(() => failure),
        ),
        finalize(() => this.loading.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: session => this.adopt(session),
        error: failure => this.onFailure(failure),
      });
  }

  /**
   * After `active` answers 404: the conversation the browser remembers (which may be finished), or
   * a new one. A remembered conversation of another challenge is not reused.
   */
  private resumeRemembered(courseId: string, challengeId: string | null): Observable<SessionView> {
    const remembered = this.pointer;
    if (!remembered) return this.api.createSession(courseId, challengeId);
    return this.api.session(courseId, remembered.conversationId).pipe(
      catchError((failure: unknown) => {
        if (failureAnswer(failure)?.status === 404) {
          this.pointer = null;
          this.reviewDraftId.set(null);
          return this.api.createSession(courseId, challengeId);
        }
        return throwError(() => failure);
      }),
      switchMap(session => {
        if (session.challenge_id !== challengeId) {
          return this.api.createSession(courseId, challengeId);
        }
        // A closed conversation is shown again even if its date passed (H16 is about seeing the
        // terminal state). An open one that expired is not resurrected: the next turn would fail.
        if (isTerminalStage(session.stage) || !isExpired(session.expires_at, this.clock())) {
          return of(session);
        }
        this.pointer = null;
        this.reviewDraftId.set(null);
        clearCopilotPointer(courseId, challengeId);
        return this.api.createSession(courseId, challengeId);
      }),
    );
  }

  /**
   * Sends a message. It shows as pending at once; the composer clears only when the turn is
   * accepted. A failure keeps the text and the intent, so `retry` sends the same message again.
   *
   * @param text the message
   * @param focus the path the message points at (e.g. `dimensions[claridad].description`), or null
   */
  send(text: string, focus: string | null = null): void {
    const clean = text.trim();
    const session = this.session();
    if (!session || clean === '' || !this.canSend()) return;
    this.intent = { text: clean, focus, revision: session.revision, key: newIdempotencyKey() };
    this.submit();
  }

  /**
   * Sends the last message again with the SAME Idempotency-Key, so the server replays the first
   * answer instead of starting a second one. Also asks again after the poll gave up waiting.
   */
  retry(): void {
    const stage = this.retryStage;
    if (stage !== null && this.notice() === 'SERVICE_UNAVAILABLE') {
      this.retryStage = null;
      this.notice.set(null);
      // The failed move was reverted, so the revision changed: read the session, then ask again.
      this.reload(() => this.goToStage(stage));
      return;
    }
    const pending = this.pendingTurn();
    if (pending && (this.followingId === null || this.notice() === 'STILL_THINKING')) {
      this.notice.set(null);
      this.follow(pending.id);
      return;
    }
    // A failed stage opening is requested again with the key the server stored it with, so the
    // model runs once more instead of opening a second turn (H08). Only when it is retryable.
    const failed = this.failedTurn();
    if (failed?.idempotency_key) {
      if (failed.retryable !== false && !this.hasPendingTurn()) this.retryOpening(failed);
      return;
    }
    if (!this.intent && !pending) {
      this.lastRead?.();
      return;
    }
    if (!this.intent) return;
    if (this.hasPendingTurn() && this.notice() !== 'STILL_THINKING') return;
    this.submit();
  }

  /**
   * Gives up the failed request but keeps its text: the teacher changes it and sends again with a
   * new Idempotency-Key. Used when the turn says it is not retryable (the answer could not be used).
   */
  rephrase(): void {
    this.notice.set(null);
    this.openingFailed.set(false);
    this.failedTurn.set(null);
    this.retryStage = null;
    this.intent = null;
    this.skillProblems.set([]);
    this.caseProblems.set([]);
    this.fieldProblems.set([]);
  }

  /**
   * Saves a manual edit of the draft (no model, no turn limit). A new Idempotency-Key per edit.
   *
   * @param patch the operations to apply, in order
   */
  editDraft(patch: readonly CopilotPatchOp[], onSuccess?: () => void): void {
    const session = this.session();
    if (!session || !this.course || patch.length === 0) return;
    this.notice.set(null);
    this.openingFailed.set(false);
    this.failedTurn.set(null);
    this.retryStage = null;
    this.skillProblems.set([]);
    this.caseProblems.set([]);
    this.fieldProblems.set([]);
    this.mutate(
      this.api.patchDraft(
        this.course,
        session.id,
        { revision: session.revision, patch: [...patch] },
        newIdempotencyKey(),
      ),
      onSuccess,
    );
  }

  /**
   * Registers how the teacher wants to be guided (first time or straight to the point), with the
   * language of the screen. It is a direct edit, so a revision conflict reads the session again.
   *
   * @param mode the chosen way of being guided
   */
  chooseGuideMode(mode: GuideMode): void {
    if (this.session()?.guide_mode === mode) return;
    this.editDraft([{ op: 'set_guide_mode', mode, lang: this.i18n.lang() }]);
  }

  /**
   * Goes to a stage. Back to a reached one always works; forward only when the current one is
   * complete (otherwise the notice says so). The draft stays as it is.
   *
   * @param stage the stage to go to
   */
  goToStage(stage: CopilotStage): void {
    const session = this.session();
    if (!session || !this.course || this.hasPendingTurn()) return;
    this.notice.set(null);
    this.openingFailed.set(false);
    this.failedTurn.set(null);
    this.retryStage = null;
    this.skillProblems.set([]);
    this.caseProblems.set([]);
    this.fieldProblems.set([]);
    this.retryStage = stage;
    this.mutate(this.api.goToStage(this.course, session.id, stage, session.revision), () => {
      this.retryStage = null;
    });
  }

  /**
   * Asks for one conversation per target vector (a turn with progress: "armando el caso n de N").
   * A retry of the same request (session, revision and targets) after a retriable failure reuses
   * its Idempotency-Key.
   *
   * @param targets the score targets of each conversation, by dimension key
   */
  generateCases(targets: readonly Readonly<Record<string, number>>[]): void {
    const session = this.session();
    if (!session || !this.course || targets.length === 0 || this.hasPendingTurn()) return;
    this.notice.set(null);
    this.openingFailed.set(false);
    this.failedTurn.set(null);
    this.followingKind = 'other';
    const intent = `${session.id}|${session.revision}|${JSON.stringify(targets)}`;
    if (this.generateCasesKey?.intent !== intent) {
      this.generateCasesKey = { intent, key: newIdempotencyKey() };
    }
    const key = this.generateCasesKey.key;
    this.startTurn(
      this.api.generateCases(
        this.course,
        session.id,
        {
          revision: session.revision,
          cases: targets.map(vector => ({ targets: vector })),
        },
        key,
      ),
      failure => {
        if (!mayRetry(failure)) this.generateCasesKey = null;
        this.onFailure(failure);
      },
      () => {
        this.generateCasesKey = null;
      },
    );
  }

  /**
   * Rehearses one conversation, or all of them (no index). The scores land in the case status.
   * A retry of the same request (session, revision and index) after a retriable failure reuses
   * its Idempotency-Key.
   *
   * @param index the conversation to rehearse, or none for all
   */
  rehearse(index?: number): void {
    const session = this.session();
    if (!session || !this.course || this.hasPendingTurn()) return;
    this.notice.set(null);
    this.openingFailed.set(false);
    this.failedTurn.set(null);
    this.followingKind = 'other';
    const intent = `${session.id}|${session.revision}|${index ?? 'all'}`;
    if (this.rehearseKey?.intent !== intent) {
      this.rehearseKey = { intent, key: newIdempotencyKey() };
    }
    const key = this.rehearseKey.key;
    this.startTurn(
      this.api.rehearse(this.course, session.id, session.revision, index, key),
      failure => {
        if (!mayRetry(failure)) this.rehearseKey = null;
        this.onFailure(failure);
      },
      () => {
        this.rehearseKey = null;
      },
    );
  }

  /**
   * Hands the calibration over to the review by cards. Does not navigate: it sets
   * `handedOffDraftId`, and a rejected handoff (409, 422) only leaves the notice. One handoff is
   * in flight at a time, and a retry of the same intent (this session, this revision) reuses its
   * Idempotency-Key, so the server creates one calibration draft, never two.
   */
  handoff(): void {
    const session = this.session();
    if (!session || !this.course || this.handingOff()) return;
    this.notice.set(null);
    this.failedTurn.set(null);
    this.retryStage = null;
    const intent = `${session.id}|${session.revision}`;
    if (this.handoffKey?.intent !== intent) {
      this.handoffKey = { intent, key: newIdempotencyKey() };
    }
    const key = this.handoffKey.key;
    this.handingOff.set(true);
    this.api
      .handoff(this.course, session.id, session.revision, key)
      .pipe(
        finalize(() => this.handingOff.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: handed => {
          this.handoffKey = null;
          // Remembered before leaving, so a reload in the review keeps the finished conversation.
          this.rememberPointer(handed.calibration_draft_id);
          this.handedOffDraftId.set(handed.calibration_draft_id);
        },
        error: failure => {
          if (!mayRetry(failure)) this.handoffKey = null;
          this.onFailure(failure);
        },
      });
  }

  /**
   * Starts again: the server deletes the session (its conversation and its draft) and a new one
   * opens in its place.
   */
  abandon(): void {
    const session = this.session();
    const course = this.course;
    if (!session || !course) return;
    this.api
      .abandon(course, session.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.stopFollowing();
          this.intent = null;
          this.optimisticText.set(null);
          this.session.set(null);
          this.sessionId = null;
          this.composer.set('');
          this.notice.set(null);
          this.resumedFrom.set(null);
          this.failedTurn.set(null);
          this.skillProblems.set([]);
          this.caseProblems.set([]);
          this.fieldProblems.set([]);
          this.pointer = null;
          this.reviewDraftId.set(null);
          clearCopilotPointer(course, this.challengeId());
          this.enter(course, this.challengeId());
        },
        error: failure => this.onFailure(failure),
      });
  }

  /**
   * Opens a new conversation in place of the finished one. Used for a conversation already handed
   * off: the delivered calibration is not deleted (H17), just left as it is.
   */
  startNew(): void {
    const course = this.course;
    if (!course) return;
    this.stopFollowing();
    this.intent = null;
    this.optimisticText.set(null);
    this.session.set(null);
    this.sessionId = null;
    this.composer.set('');
    this.notice.set(null);
    this.resumedFrom.set(null);
    this.failedTurn.set(null);
    this.retryStage = null;
    this.skillProblems.set([]);
    this.caseProblems.set([]);
    this.fieldProblems.set([]);
    this.pointer = null;
    this.reviewDraftId.set(null);
    // A new conversation has not written anything yet: it does not inherit the failure of the old one.
    this.saveState.set('idle');
    clearCopilotPointer(course, this.challengeId());
    this.loading.set(true);
    this.api
      .createSession(course, this.challengeId())
      .pipe(
        finalize(() => this.loading.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: session => this.adopt(session),
        error: failure => this.onFailure(failure),
      });
  }

  /**
   * Reads the session again (after a conflict, or when the poll gave up).
   *
   * @param onRead runs after the session was adopted, with the revision it brought back
   */
  reload(onRead?: () => void): void {
    if (!this.course || !this.sessionId) return;
    this.api
      .session(this.course, this.sessionId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: session => {
          this.adopt(session);
          onRead?.();
        },
        error: failure => this.onFailure(failure),
      });
  }

  /** Takes a session as the server has it, and resumes the poll of a turn still in progress. */
  private adopt(session: SessionView): void {
    this.sessionId = session.id;
    this.session.set(session);
    this.rememberPointer();
    const pending = session.pending_turn;
    if (pending && pending.id !== this.followingId) {
      this.followingKind =
        pending.phase === 'GENERATING_CASE' || pending.phase === 'REHEARSING_CASE'
          ? 'other'
          : 'opening';
      this.pendingTurn.set(pending);
      this.follow(pending.id);
    } else if (!pending && this.followingId === null) {
      this.pendingTurn.set(null);
    }
  }

  /**
   * Saves the conversation id (and its draft, when it has one) in the browser, so a reload after
   * the handoff shows the finished conversation instead of opening a new one.
   *
   * @param draftId the draft of a handoff just made; omitted keeps the one already remembered
   */
  private rememberPointer(draftId?: string | null): void {
    if (!this.course || !this.sessionId) return;
    const draft = draftId !== undefined ? draftId : (this.pointer?.draftId ?? null);
    // A different conversation never inherits the draft of the previous one.
    const kept = this.pointer?.conversationId === this.sessionId ? draft : (draftId ?? null);
    this.pointer = { conversationId: this.sessionId, draftId: kept };
    this.reviewDraftId.set(kept);
    writeCopilotPointer(this.course, this.challengeId(), this.pointer);
  }

  /** Requests a failed stage opening again with the key the server stored it with (H08). */
  private retryOpening(turn: TurnView): void {
    const session = this.session();
    const key = turn.idempotency_key;
    if (!this.course || !session || !key) return;
    this.notice.set(null);
    this.openingFailed.set(false);
    this.failedTurn.set(null);
    this.retryStage = null;
    this.skillProblems.set([]);
    this.caseProblems.set([]);
    this.fieldProblems.set([]);
    this.stopFollowing();
    this.followingKind = 'opening';
    this.startTurn(
      this.api.sendTurn(
        this.course,
        session.id,
        { text: '', revision: session.revision, focus: null },
        key,
      ),
      failure => this.onSendFailure(failure),
    );
  }

  /** Sends the intent as it stands (same body, same key). */
  private submit(): void {
    const intent = this.intent;
    const session = this.session();
    if (!intent || !session || !this.course) return;
    this.notice.set(null);
    this.openingFailed.set(false);
    this.failedTurn.set(null);
    this.retryStage = null;
    this.skillProblems.set([]);
    this.caseProblems.set([]);
    this.fieldProblems.set([]);
    this.optimisticText.set(intent.text);
    this.stopFollowing();
    this.followingKind = 'message';
    this.startTurn(
      this.api.sendTurn(
        this.course,
        session.id,
        { text: intent.text, revision: intent.revision, focus: intent.focus },
        intent.key,
      ),
      failure => this.onSendFailure(failure),
    );
  }

  /** Subscribes to a request that starts a turn (202): the turn is then followed until it ends. */
  private startTurn(
    request: Observable<TurnView>,
    onError: (failure: unknown) => void,
    onAccepted?: () => void,
  ): void {
    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: turn => {
        onAccepted?.();
        this.pendingTurn.set(turn);
        this.follow(turn.id);
      },
      error: onError,
    });
  }

  /** Follows a turn until it ends (replacing any poll in progress). */
  private follow(turnId: string): void {
    const sessionId = this.sessionId;
    if (!this.course || !sessionId) return;
    this.followSub?.unsubscribe();
    this.followingId = turnId;
    this.followSub = pollTurn(this.api, this.course, sessionId, turnId, {
      clock: this.clock,
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: state => this.onPoll(state),
        // Nothing is followed now: a reload sees the turn still pending and follows it again.
        error: () => {
          this.followingId = null;
          this.followSub = null;
          this.notice.set('NETWORK');
        },
      });
  }

  private stopFollowing(): void {
    this.followSub?.unsubscribe();
    this.followSub = null;
    this.followingId = null;
    this.pendingTurn.set(null);
  }

  private onPoll(state: TurnPollState): void {
    switch (state.kind) {
      case 'progress':
        this.pendingTurn.set(state.turn);
        return;
      case 'still_thinking':
        this.pendingTurn.set(state.turn);
        this.notice.set('STILL_THINKING');
        return;
      case 'finished':
        this.onFinished(state.turn, state.session);
        return;
    }
  }

  private onFinished(turn: TurnView, session: SessionView | null): void {
    const wasOpening = this.followingKind === 'opening';
    this.followingId = null;
    this.followSub = null;
    this.pendingTurn.set(null);
    this.optimisticText.set(null);
    if (session) {
      this.adopt(session);
    } else {
      this.reload();
    }
    if (turn.status === 'FAILED') {
      // A failed opening has no intent to resend: the page offers retrying the opening or asking
      // for the proposal instead, following `retryable`.
      this.failedTurn.set(turn);
      this.openingFailed.set(wasOpening);
      // A newer server may send a code this front does not know: it never becomes an i18n key.
      this.notice.set(
        isCopilotErrorCode(turn.error_code) ? turn.error_code : 'COPILOT_PROVIDER_UNAVAILABLE',
      );
      return;
    }
    this.failedTurn.set(null);
    this.openingFailed.set(false);
    const sent = this.intent;
    this.intent = null;
    this.notice.set(null);
    if (sent?.text === this.composer()) {
      this.composer.set('');
    }
  }

  /**
   * A send failed. A conflict (stale revision, turn already in progress) reloads the session and
   * keeps the text. A lost answer keeps the intent for `retry`. Any other failure drops it.
   */
  private onSendFailure(failure: unknown): void {
    this.optimisticText.set(null);
    const code = copilotCodeOf(failure);
    if (code === 'COPILOT_REVISION_CONFLICT' || code === 'COPILOT_TURN_IN_PROGRESS') {
      this.intent = null;
      this.notice.set(code);
      this.reload();
      return;
    }
    // A finished conversation is read again so the page shows its terminal state and its action.
    if (code === 'COPILOT_SESSION_FINISHED') {
      this.intent = null;
      this.notice.set(code);
      this.reload();
      return;
    }
    if (mayRetry(failure)) {
      this.notice.set(code ?? 'NETWORK');
      return;
    }
    this.intent = null;
    this.notice.set(code ?? 'UNEXPECTED');
  }

  /** A write (draft, stage) in flight: `saving` stays on until every write ends. */
  private mutate(request: Observable<SessionView>, onSuccess?: () => void): void {
    this.inflight += 1;
    this.saving.set(true);
    this.saveState.set('saving');
    request
      .pipe(
        finalize(() => {
          this.inflight -= 1;
          this.saving.set(this.inflight > 0);
          if (this.inflight > 0) this.saveState.set('saving');
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: session => {
          this.adopt(session);
          this.saveState.set('saved');
          onSuccess?.();
        },
        error: failure => {
          this.saveState.set('error');
          this.onFailure(failure);
        },
      });
  }

  /**
   * A failure of a read or a write. A revision conflict or a turn already running also reloads
   * the session. Only the code reaches the notice, never the body.
   */
  private onFailure(failure: unknown): void {
    const code = copilotCodeOf(failure);
    if (code !== 'SERVICE_UNAVAILABLE') this.retryStage = null;
    this.skillProblems.set([]);
    this.caseProblems.set([]);
    this.fieldProblems.set([]);
    if (code === 'RUBRIC_BUNDLE_INVALID') {
      this.notice.set(handoffProblemOf(failure) ?? code);
      return;
    }
    if (code === 'COPILOT_VALIDATION') {
      const skills = skillProblemsOf(failure);
      if (skills.length > 0) {
        this.skillProblems.set(skills);
        this.notice.set(null);
        return;
      }
      // A rejected proposal edit: the editor marks each field by its path.
      const fields = fieldProblemsOf(failure);
      if (fields.length > 0) {
        this.fieldProblems.set(fields);
        this.notice.set(null);
        return;
      }
      // A rejected case request or rehearsal: the page says what to fix, by field.
      const cases = caseProblemsOf(failure);
      if (cases.length > 0) {
        this.caseProblems.set(cases);
        this.notice.set(null);
        return;
      }
      // A challenge that inherits the skills of a course without calibration: the banner says so.
      const inherit = skillsInheritProblemOf(failure);
      if (inherit) {
        this.notice.set(inherit);
        return;
      }
    }
    if (code === 'COPILOT_REVISION_CONFLICT' || code === 'COPILOT_TURN_IN_PROGRESS') {
      this.notice.set(code);
      this.reload();
      return;
    }
    // A finished conversation is a terminal state, not a conflict: the page shows it.
    if (code === 'COPILOT_SESSION_FINISHED') {
      this.notice.set(code);
      this.reload();
      return;
    }
    this.notice.set(code ?? (mayRetry(failure) ? 'NETWORK' : 'UNEXPECTED'));
  }
}
