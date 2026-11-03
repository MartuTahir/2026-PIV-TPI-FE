import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  linkedSignal,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { finalize } from 'rxjs';

import { GenericButton, GenericCallout, GenericInput, GenericSkeleton } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { PageComponent } from '../../../../core/layout/page/page.component';
import { ToastService } from '../../../../core/services/toast.service';
import { AUTHORING_SCOPE } from '../../data-access/authoring-scope';
import { blankDraft, CaseDraft, caseProblemCount } from '../../data-access/bundle-draft';
import { authoringErrorCode, RubricAuthoringService } from '../../data-access/rubric-authoring-api';
import {
  AUTHORING_LIMITS,
  GoldenSetConfirmationInput,
  RubricBundle,
} from '../../data-access/rubric-authoring.models';
import { rubricStartOf } from '../../data-access/rubric-start';
import { CasesEditorComponent } from '../../ui/cases-editor/cases-editor.component';

/**
 * "Casos de prueba nuevos" written by hand for a published rubric (P3): the same cases step of the
 * creation flow, on its own. Saving publishes them prepared for the rubric and starts its
 * calibration; the rubric does not change.
 */
@Component({
  selector: 'app-new-cases-page',
  imports: [
    CasesEditorComponent,
    GenericButton,
    GenericCallout,
    GenericInput,
    GenericSkeleton,
    PageComponent,
    TPipe,
  ],
  templateUrl: './new-cases-page.component.html',
  styleUrl: './new-cases-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NewCasesPageComponent {
  /** The course, or the platform for the admin. */
  private readonly scope = inject(AUTHORING_SCOPE);
  private readonly api = inject(RubricAuthoringService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly i18n = inject(I18nPort);
  private readonly toast = inject(ToastService);
  private readonly query = toSignal(this.route.queryParamMap, { requireSync: true });

  readonly courseId = this.scope.id;
  private readonly packs = this.scope.rubrics;

  /** The published rubric the cases are for; null while it loads or when it does not exist. */
  readonly rubric = computed(
    () =>
      (this.packs.value()?.items ?? []).find(
        item => item.id === this.query().get('rubric') && item.state === 'PUBLISHED',
      ) ?? null,
  );
  readonly loading = computed(() => !this.packs.value() && !this.packs.error());
  readonly criteria = computed(() => {
    const rubric = this.rubric();
    return rubric ? rubricStartOf(rubric).criteria : [];
  });
  private readonly count = computed(() => {
    const asked = Number(this.query().get('count')) || AUTHORING_LIMITS.defaultCases;
    return Math.max(AUTHORING_LIMITS.minCases, Math.min(AUTHORING_LIMITS.maxCases, asked));
  });

  // The drafts restart only when the number of criteria or cases changes, not when the rubrics
  // reload and hand back the same rubric as new objects (that would wipe what was written).
  private readonly criteriaCount = computed(() => this.criteria().length);
  readonly cases = linkedSignal<CaseDraft[]>(
    () => blankDraft(this.criteriaCount(), this.count()).cases,
  );
  readonly index = signal(0);
  private readonly defaultName = computed(() => {
    const rubric = this.rubric();
    return rubric
      ? this.i18n.t('calibrationFlow.newCases.defaultName', {
          name: rubric.name,
          version: rubric.version,
          date: new Intl.DateTimeFormat(this.i18n.locale(), {
            day: '2-digit',
            month: '2-digit',
          }).format(new Date()),
        })
      : '';
  });
  readonly name = linkedSignal(() => this.defaultName());

  /** Scores and messages still missing across the cases. */
  readonly missing = computed(() =>
    this.cases().reduce((total, item) => total + caseProblemCount(item), 0),
  );
  readonly saving = signal(false);
  readonly error = signal('');
  /**
   * The last request and its Idempotency-Key. The same content keeps the key, so a double click or
   * a retry after a lost answer starts one run; other content takes a new one, because the server
   * refuses a key that comes back with something else.
   */
  private lastSent: { content: string; key: string } | null = null;

  readonly launchLink = computed(() => [...this.scope.hubLink(), 'launch']);

  updateCase(change: { index: number; value: CaseDraft }): void {
    this.cases.update(list =>
      list.map((item, position) => (position === change.index ? change.value : item)),
    );
  }

  save(): void {
    const courseId = this.courseId();
    const rubric = this.rubric();
    if (!courseId || !rubric || this.missing() || !this.name().trim() || this.saving()) return;
    // The scores go under the rubric's own keys, the ones the cases are prepared for.
    const keys = (rubric.dimensions ?? []).map(item => item.key);
    const goldenCases: RubricBundle['golden_cases'] = this.cases().map(item => ({
      level_hint: item.hint,
      transcript: item.messages.map(message => ({ role: message.role, content: message.text })),
      reference_scores: Object.fromEntries(keys.map((key, i) => [key, item.scores[i] ?? 0])),
      score_justifications: Object.fromEntries(
        keys.map((key, i) => [key, item.justifications[i]?.trim() ?? '']),
      ),
    }));
    const body: GoldenSetConfirmationInput = {
      origin: 'MANUAL',
      name: this.name().trim(),
      golden_cases: goldenCases,
    };
    const content = JSON.stringify([rubric.id, body]);
    if (this.lastSent?.content !== content) {
      this.lastSent = { content, key: crypto.randomUUID() };
    }
    this.saving.set(true);
    this.error.set('');
    this.api
      .confirmCases(courseId, rubric.id, body, this.lastSent.key)
      .pipe(finalize(() => this.saving.set(false)))
      .subscribe({
        next: confirmation => {
          this.toast.success(this.i18n.t('calibrationFlow.confirm.started'));
          void this.router.navigate(this.launchLink(), {
            queryParams: { rubric: rubric.id, run: confirmation.calibration_run_id },
          });
        },
        error: (failure: unknown) => {
          const code = authoringErrorCode(failure);
          if (code === 'LLM_IDEMPOTENCY_KEY_REUSED') this.lastSent = null;
          this.error.set(
            this.i18n.t(
              code === 'LLM_GOLDEN_SET_NAME_TAKEN'
                ? 'calibrationFlow.newCases.nameTaken'
                : code === 'RUBRIC_BUNDLE_INVALID'
                  ? 'calibrationFlow.confirm.invalid'
                  : 'calibrationFlow.confirm.failed',
            ),
          );
        },
      });
  }
}
