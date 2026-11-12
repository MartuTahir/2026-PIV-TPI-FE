import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable, forkJoin, map, of, switchMap } from 'rxjs';

import { errorStatus } from '../../../core/http';
import { EvidenceStudentService } from '../../challenges/practical-challenges/evidence/data-access/evidence-student.service';
import {
  StudentKeyAvailableModel,
  StudentKeyPolicy,
  StudentKeyPracticeMode,
  StudentKeyRow,
  StudentKeyTotals,
  StudentKeysReport,
} from './student-key-policy.models';
import { STUDENT_KEYS_CHUNK_SIZE, StudentKeyPolicyService } from './student-key-policy.service';

export type StudentKeyPolicyStatus = 'loading' | 'ready' | 'hidden' | 'error';
export type StudentKeyPolicyOperation = 'save' | 'reset';
export type StudentKeyStatusState = 'idle' | 'loading' | 'ready' | 'error';

/** What the last operation told the person: a dictionary key, never raw backend text. */
export interface StudentKeyPolicyFeedback {
  readonly tone: 'success' | 'danger';
  readonly key: string;
}

const FEEDBACK_ROOT = 'courses.studentKeys.feedback';
const EMPTY_TOTALS: StudentKeyTotals = { total: 0, withoutKey: 0, failing: 0 };

function chunksOf<T>(items: readonly T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let start = 0; start < items.length; start += size) {
    chunks.push(items.slice(start, start + size));
  }
  return chunks;
}

/** The deployment shown for each provider: the saved one, or the first model on offer. */
function initialSelection(policy: StudentKeyPolicy): Record<string, string> {
  const selection: Record<string, string> = {};
  for (const provider of policy.admittedProviders) {
    const saved = policy.models.find(model => model.provider === provider);
    const first = policy.availableModels.find(model => model.provider === provider);
    const deploymentId = saved?.deploymentId ?? first?.deploymentId;
    if (deploymentId) selection[provider] = deploymentId;
  }
  return selection;
}

/**
 * State of the course policy for the students' own AI keys and of the key status table. The
 * course id is the cohort id, passed by the caller on every call so this class never guesses it.
 * Any 404 (service not deployed, other organization) hides the whole section.
 */
@Injectable()
export class StudentKeyPolicyFacade {
  private readonly service = inject(StudentKeyPolicyService);
  private readonly roster = inject(EvidenceStudentService);
  private readonly destroyRef = inject(DestroyRef);

  readonly status = signal<StudentKeyPolicyStatus>('loading');
  readonly policy = signal<StudentKeyPolicy | null>(null);
  readonly mode = signal<StudentKeyPracticeMode>('SYSTEM_ONLY');
  /** Deployment picked per provider. */
  readonly selection = signal<Readonly<Record<string, string>>>({});
  readonly busy = signal<StudentKeyPolicyOperation | null>(null);
  readonly feedback = signal<StudentKeyPolicyFeedback | null>(null);

  readonly rows = signal<readonly StudentKeyRow[]>([]);
  readonly totals = signal<StudentKeyTotals>(EMPTY_TOTALS);
  readonly statusState = signal<StudentKeyStatusState>('idle');

  readonly providers = computed(() => this.policy()?.admittedProviders ?? []);
  readonly configured = computed(() => this.policy()?.configured ?? false);
  readonly canSave = computed(() => {
    if (this.busy() || !this.policy()) return false;
    return this.mode() === 'SYSTEM_ONLY' || Object.keys(this.selection()).length > 0;
  });

  /** Models the teacher can pick for a provider. */
  modelsOf(provider: string): readonly StudentKeyAvailableModel[] {
    return (this.policy()?.availableModels ?? []).filter(model => model.provider === provider);
  }

  load(courseId: string): void {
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

  selectModel(provider: string, deploymentId: string): void {
    this.selection.update(current => ({ ...current, [provider]: deploymentId }));
  }

  save(courseId: string): void {
    if (!this.canSave()) return;
    const models = Object.entries(this.selection()).map(([provider, deploymentId]) => ({
      provider,
      deploymentId,
    }));
    this.run('save', this.service.save(courseId, { practiceMode: this.mode(), models }), policy => {
      this.applyPolicy(policy);
      this.feedback.set({ tone: 'success', key: `${FEEDBACK_ROOT}.saved` });
      this.loadStatus(courseId);
    });
  }

  /** "Volver a la key de la plataforma". */
  reset(courseId: string): void {
    if (this.busy()) return;
    this.run('reset', this.service.reset(courseId), () => {
      this.feedback.set({ tone: 'success', key: `${FEEDBACK_ROOT}.reset` });
      this.fetchPolicy(courseId);
    });
  }

  /** Reads the roster and the key state of every student, in chunks. */
  loadStatus(courseId: string): void {
    const policy = this.policy();
    if (!policy?.configured || policy.practiceMode === 'SYSTEM_ONLY') {
      this.rows.set([]);
      this.totals.set(EMPTY_TOTALS);
      this.statusState.set('idle');
      return;
    }
    this.statusState.set('loading');
    this.roster
      .roster(courseId)
      .pipe(
        switchMap(names => this.reportsOf(courseId, names)),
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

  private reportsOf(
    courseId: string,
    names: ReadonlyMap<string, string>,
  ): Observable<{ rows: StudentKeyRow[]; totals: StudentKeyTotals }> {
    const ids = [...names.keys()];
    if (ids.length === 0) return of({ rows: [], totals: EMPTY_TOTALS });
    const requests = chunksOf(ids, STUDENT_KEYS_CHUNK_SIZE).map(chunk =>
      this.service.studentKeys(courseId, chunk),
    );
    return forkJoin(requests).pipe(map(reports => this.joinReports(names, reports)));
  }

  private joinReports(
    names: ReadonlyMap<string, string>,
    reports: readonly StudentKeysReport[],
  ): { rows: StudentKeyRow[]; totals: StudentKeyTotals } {
    const states = new Map(
      reports.flatMap(report => report.students).map(entry => [entry.studentId, entry.status]),
    );
    const rows = [...names].map(([studentId, name]) => ({
      studentId,
      name,
      status: states.get(studentId) ?? 'MISSING',
    }));
    const totals = reports.reduce<StudentKeyTotals>(
      (sum, report) => ({
        total: sum.total + report.total,
        withoutKey: sum.withoutKey + report.withoutKey,
        failing: sum.failing + report.failing,
      }),
      EMPTY_TOTALS,
    );
    return { rows, totals };
  }

  private fetchPolicy(courseId: string): void {
    this.service
      .policy(courseId)
      .pipe(takeUntilDestroyed(this.destroyRef))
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
    operation: StudentKeyPolicyOperation,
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
      error: () => {
        this.busy.set(null);
        this.feedback.set({ tone: 'danger', key: `${FEEDBACK_ROOT}.error` });
      },
    });
  }
}
