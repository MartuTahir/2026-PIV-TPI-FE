import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable, Subject, catchError, forkJoin, map, of, takeUntil } from 'rxjs';

import { errorBody, errorStatus } from '../../../core/http';
import { RETENTION_CLASSES, RetentionClass } from '../../../core/models/llm-retention.model';
import { EvidenceStudentService } from '../../challenges/practical-challenges/evidence/data-access/evidence-student.service';
import {
  STUDENT_KEY_FUNCTIONS,
  StudentKeyAvailableModel,
  StudentKeyFunction,
  StudentKeyPolicy,
  StudentKeyPracticeMode,
  StudentKeyProviderImpact,
  StudentKeyRow,
  StudentKeyTotals,
  StudentKeysReport,
} from './student-key-policy.models';
import { StudentKeyPolicyService } from './student-key-policy.service';

export type StudentKeyPolicyStatus = 'loading' | 'ready' | 'hidden' | 'error';
export type StudentKeyPolicyOperation = 'save' | 'reset' | 'impact';
export type StudentKeyStatusState = 'idle' | 'loading' | 'ready' | 'error';

/** Why the policy cannot be saved right now; `null` when it can. */
export type StudentKeySaveBlock = 'noModels' | 'pickModel' | 'invalidModel';

/** Deployment picked for each function of a provider; a missing function has no model. */
export type StudentKeyProviderSelection = Readonly<Partial<Record<StudentKeyFunction, string>>>;

/** What the last operation told the person: a dictionary key, never raw backend text. */
export interface StudentKeyPolicyFeedback {
  readonly tone: 'success' | 'danger';
  readonly key: string;
}

const FEEDBACK_ROOT = 'courses.studentKeys.feedback';
const MODEL_NOT_ENABLED = 'BYOK_MODEL_NOT_ENABLED';
const EMPTY_TOTALS: StudentKeyTotals = { total: 0, withoutKey: 0, failing: 0 };

/** The deployments shown: the saved ones, or (a course without policy) the first model on offer. */
function initialSelection(policy: StudentKeyPolicy): Record<string, StudentKeyProviderSelection> {
  const selection: Record<string, Partial<Record<StudentKeyFunction, string>>> = {};
  const fresh = !policy.configured && policy.models.length === 0;
  for (const provider of policy.admittedProviders) {
    const picked: Partial<Record<StudentKeyFunction, string>> = {};
    for (const fn of STUDENT_KEY_FUNCTIONS) {
      const saved = policy.models.find(
        model => model.provider === provider && model.function === fn,
      );
      const first = fresh
        ? policy.availableModels.find(model => model.provider === provider && model.function === fn)
        : undefined;
      const deploymentId = saved?.deploymentId ?? first?.deploymentId;
      if (deploymentId) picked[fn] = deploymentId;
    }
    if (Object.keys(picked).length > 0) selection[provider] = picked;
  }
  return selection;
}

/** The `errors[].code` values of a ProblemDetail, whatever the field they belong to. */
function fieldErrorCodes(error: unknown): string[] {
  const list = errorBody(error)?.['errors'];
  if (!Array.isArray(list)) return [];
  return list.flatMap((entry: unknown) => {
    const code = (entry as { code?: unknown } | null)?.code;
    return typeof code === 'string' ? [code] : [];
  });
}

/** Own dictionary key for the failures a teacher can act on (404 and 422), else the generic one. */
function failureKey(operation: 'save' | 'reset', error: unknown): string {
  const status = errorStatus(error);
  if (status === 404) return `${FEEDBACK_ROOT}.notFound.${operation}`;
  if (status === 422) {
    return fieldErrorCodes(error).includes(MODEL_NOT_ENABLED)
      ? `${FEEDBACK_ROOT}.invalid.modelNotEnabled`
      : `${FEEDBACK_ROOT}.invalid.${operation}`;
  }
  return `${FEEDBACK_ROOT}.error`;
}

/**
 * State of the course policy for the students' own AI keys and of the key status table. The
 * course id is the cohort id, passed by the caller on every call so this class never guesses it.
 * Any 404 (service not deployed, other organization) leaves the section without data: the status
 * is `hidden` and the screen says why instead of showing nothing.
 */
@Injectable()
export class StudentKeyPolicyFacade {
  private readonly service = inject(StudentKeyPolicyService);
  private readonly roster = inject(EvidenceStudentService);
  private readonly destroyRef = inject(DestroyRef);
  /** Each new read cancels the one still in flight, so a late answer never overwrites a newer one. */
  private readonly policyReads$ = new Subject<void>();
  private readonly statusReads$ = new Subject<void>();
  private readonly impactReads$ = new Subject<void>();

  readonly status = signal<StudentKeyPolicyStatus>('loading');
  readonly policy = signal<StudentKeyPolicy | null>(null);
  readonly mode = signal<StudentKeyPracticeMode>('SYSTEM_ONLY');
  /** Deployment picked per provider and function. */
  readonly selection = signal<Readonly<Record<string, StudentKeyProviderSelection>>>({});
  readonly busy = signal<StudentKeyPolicyOperation | null>(null);
  readonly feedback = signal<StudentKeyPolicyFeedback | null>(null);
  /** Providers the teacher is about to remove, with how many students keep each one. */
  readonly pendingRemoval = signal<readonly StudentKeyProviderImpact[] | null>(null);

  readonly rows = signal<readonly StudentKeyRow[]>([]);
  readonly totals = signal<StudentKeyTotals>(EMPTY_TOTALS);
  readonly statusState = signal<StudentKeyStatusState>('idle');

  readonly providers = computed(() => this.policy()?.admittedProviders ?? []);
  readonly configured = computed(() => this.policy()?.configured ?? false);
  readonly effective = computed(() => this.policy()?.effective ?? []);

  /** Saved providers whose models the teacher emptied: saving would remove them. */
  readonly removedProviders = computed(() => {
    const picked = this.selection();
    const saved = new Set((this.policy()?.models ?? []).map(model => model.provider));
    return [...saved].filter(provider => !Object.values(picked[provider] ?? {}).some(Boolean));
  });

  /** At least one picked Ask/Agent model is limited to the Socratic tutor with a student's key. */
  readonly hasAssistedBlocked = computed(() =>
    this.providers().some(provider => this.isAssistedBlocked(provider, 'code_agent')),
  );

  /** A picked model the admin no longer enables blocks saving until it is changed or removed. */
  readonly hasInvalidModel = computed(() =>
    this.providers().some(provider =>
      STUDENT_KEY_FUNCTIONS.some(fn => this.isInvalid(provider, fn)),
    ),
  );

  /** The admin enabled no model at all for the students' keys: no provider offers one. */
  readonly noModelsAvailable = computed(() => {
    const policy = this.policy();
    return !!policy && policy.availableModels.length === 0;
  });

  /**
   * Why saving is blocked, to tell it on screen: the admin enabled no model, no model is picked
   * yet, or a picked model is no longer enabled. `null` when nothing blocks it (a busy save is
   * not a block: it ends by itself).
   */
  readonly saveBlock = computed<StudentKeySaveBlock | null>(() => {
    if (!this.policy()) return null;
    if (this.hasInvalidModel()) return 'invalidModel';
    if (this.mode() === 'SYSTEM_ONLY' || this.pickedCount() > 0) return null;
    return this.noModelsAvailable() ? 'noModels' : 'pickModel';
  });

  readonly canSave = computed(() => !this.busy() && !!this.policy() && this.saveBlock() === null);

  /** Label of a provider from the models the admin enabled; the id while none names it. */
  providerLabelOf(provider: string): string {
    const named = (this.policy()?.availableModels ?? []).find(
      model => model.provider === provider && !!model.providerLabel,
    );
    return named?.providerLabel ?? provider;
  }

  /** The least favorable retention among the enabled models of a provider; `null` without models. */
  retentionOf(provider: string): RetentionClass | null {
    const classes = (this.policy()?.availableModels ?? [])
      .flatMap(model =>
        model.provider === provider && model.retentionClass ? [model.retentionClass] : [],
      )
      .map(retention => RETENTION_CLASSES.indexOf(retention));
    return classes.length > 0 ? RETENTION_CLASSES[Math.max(...classes)] : null;
  }

  /**
   * The picked model of a function is a `code_agent` one the admin did not accept for the Assisted
   * and Agent levels: with a student's key it only serves the Socratic tutor. It is not rejected
   * on save, the student's key is just skipped there.
   */
  isAssistedBlocked(provider: string, fn: StudentKeyFunction): boolean {
    if (fn !== 'code_agent') return false;
    const picked = this.selection()[provider]?.[fn];
    if (!picked) return false;
    return this.modelsOf(provider, fn).some(
      model => model.deploymentId === picked && model.assistedAllowed === false,
    );
  }

  /** Models the teacher can pick for a provider and function. */
  modelsOf(provider: string, fn: StudentKeyFunction): readonly StudentKeyAvailableModel[] {
    return (this.policy()?.availableModels ?? []).filter(
      model => model.provider === provider && model.function === fn,
    );
  }

  /** The pinned model is gone from the admin's list (or the server flagged it as not valid). */
  isInvalid(provider: string, fn: StudentKeyFunction): boolean {
    const picked = this.selection()[provider]?.[fn];
    if (!picked) return false;
    const flagged = (this.policy()?.models ?? []).some(
      model =>
        model.provider === provider &&
        model.function === fn &&
        model.deploymentId === picked &&
        model.valid === false,
    );
    return flagged || !this.modelsOf(provider, fn).some(model => model.deploymentId === picked);
  }

  load(courseId: string): void {
    this.statusReads$.next();
    this.cancelImpact();
    this.status.set('loading');
    this.fetchPolicy(courseId);
  }

  setMode(mode: StudentKeyPracticeMode): void {
    this.mode.set(mode);
  }

  /** "Habilitar": a course without a policy starts with the recommended mode. */
  enable(): void {
    if (!this.configured() && this.mode() === 'SYSTEM_ONLY') {
      this.mode.set('STUDENT_THEN_SYSTEM');
    }
  }

  /** An empty `deploymentId` leaves the function of the provider without a model. */
  selectModel(provider: string, fn: StudentKeyFunction, deploymentId: string): void {
    this.selection.update(current => {
      const rest = { ...(current[provider] ?? {}) };
      delete rest[fn];
      const next: StudentKeyProviderSelection = deploymentId
        ? { ...rest, [fn]: deploymentId }
        : rest;
      return { ...current, [provider]: next };
    });
  }

  /**
   * Saves the policy. When a saved provider is being removed, it first asks how many students
   * keep it and waits for the confirmation (`confirmRemoval`).
   */
  save(courseId: string): void {
    if (!this.canSave()) return;
    const removed = this.removedProviders();
    if (removed.length === 0) {
      this.persist(courseId);
      return;
    }
    this.impactReads$.next();
    this.busy.set('impact');
    this.feedback.set(null);
    forkJoin(removed.map(provider => this.service.providerImpact(courseId, provider)))
      .pipe(takeUntil(this.impactReads$), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: impacts => {
          this.busy.set(null);
          this.pendingRemoval.set(impacts);
        },
        error: () => {
          this.busy.set(null);
          this.feedback.set({ tone: 'danger', key: `${FEEDBACK_ROOT}.impactError` });
        },
      });
  }

  confirmRemoval(courseId: string): void {
    this.pendingRemoval.set(null);
    this.persist(courseId);
  }

  cancelRemoval(): void {
    this.cancelImpact();
  }

  /** "Volver a la key de la plataforma". */
  reset(courseId: string): void {
    if (this.busy()) return;
    this.run('reset', this.service.reset(courseId), () => {
      this.feedback.set({ tone: 'success', key: `${FEEDBACK_ROOT}.reset` });
      this.fetchPolicy(courseId);
    });
  }

  /** Reads the roster names and the key state of every student the server lists. */
  loadStatus(courseId: string): void {
    this.statusReads$.next();
    const policy = this.policy();
    if (!policy?.configured || policy.practiceMode === 'SYSTEM_ONLY') {
      this.rows.set([]);
      this.totals.set(EMPTY_TOTALS);
      this.statusState.set('idle');
      return;
    }
    this.statusState.set('loading');
    forkJoin({
      // Names are optional (a teacher may not read the roster): the table falls back to a text.
      names: this.roster
        .roster(courseId)
        .pipe(catchError(() => of(new Map<string, string>() as ReadonlyMap<string, string>))),
      report: this.service.studentKeys(courseId),
    })
      .pipe(
        map(({ names, report }) => this.joinReport(names, report)),
        takeUntil(this.statusReads$),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: ({ rows, totals }) => {
          this.rows.set(rows);
          this.totals.set(totals);
          this.statusState.set('ready');
        },
        error: (error: unknown) => {
          if (errorStatus(error) === 404) this.status.set('hidden');
          else this.statusState.set('error');
        },
      });
  }

  private pickedCount(): number {
    return Object.values(this.selection()).reduce(
      (sum, picked) => sum + Object.values(picked).filter(Boolean).length,
      0,
    );
  }

  private persist(courseId: string): void {
    const models = Object.entries(this.selection()).flatMap(([provider, picked]) =>
      STUDENT_KEY_FUNCTIONS.flatMap(fn => {
        const deploymentId = picked[fn];
        return deploymentId ? [{ provider, function: fn, deploymentId }] : [];
      }),
    );
    this.run('save', this.service.save(courseId, { practiceMode: this.mode(), models }), policy => {
      // The saved policy is newer than any read still in flight.
      this.policyReads$.next();
      this.applyPolicy(policy);
      this.feedback.set({ tone: 'success', key: `${FEEDBACK_ROOT}.saved` });
      this.loadStatus(courseId);
    });
  }

  private joinReport(
    names: ReadonlyMap<string, string>,
    report: StudentKeysReport,
  ): { rows: StudentKeyRow[]; totals: StudentKeyTotals } {
    const rows = report.students.map(entry => ({
      studentId: entry.studentId,
      name: names.get(entry.studentId) ?? null,
      status: entry.status,
    }));
    return {
      rows,
      totals: { total: report.total, withoutKey: report.withoutKey, failing: report.failing },
    };
  }

  /** Drops a pending removal impact: its late answer must not reopen the confirmation. */
  private cancelImpact(): void {
    this.impactReads$.next();
    if (this.busy() === 'impact') this.busy.set(null);
    this.pendingRemoval.set(null);
  }

  private fetchPolicy(courseId: string): void {
    this.policyReads$.next();
    this.service
      .policy(courseId)
      .pipe(takeUntil(this.policyReads$), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: policy => {
          this.applyPolicy(policy);
          this.status.set('ready');
          this.loadStatus(courseId);
        },
        error: (error: unknown) => this.status.set(errorStatus(error) === 404 ? 'hidden' : 'error'),
      });
  }

  private applyPolicy(policy: StudentKeyPolicy): void {
    this.policy.set(policy);
    this.mode.set(policy.practiceMode);
    this.selection.set(initialSelection(policy));
  }

  private run<T>(
    operation: 'save' | 'reset',
    request: Observable<T>,
    onDone: (value: T) => void,
  ): void {
    this.busy.set(operation);
    this.feedback.set(null);
    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: value => {
        this.busy.set(null);
        onDone(value);
      },
      error: (error: unknown) => {
        this.busy.set(null);
        this.feedback.set({ tone: 'danger', key: failureKey(operation, error) });
      },
    });
  }
}
