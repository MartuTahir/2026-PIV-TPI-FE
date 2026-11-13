import {
  ApplicationRef,
  ChangeDetectionStrategy,
  Component,
  computed,
  createComponent,
  DestroyRef,
  EnvironmentInjector,
  inject,
  input,
  OnInit,
  output,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable } from 'rxjs';

import { GenericCallout, GenericCheckbox, GenericConfirmModal } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../../../core/i18n';
import { FunctionModelsService } from '../../data-access/function-models.service';
import {
  FunctionMode,
  FunctionPolicyImpact,
  LlmFunction,
} from '../../data-access/function-models.models';

/** What the dialog is asked about: the function and the mode it would move to. */
export interface FunctionPolicyImpactDialogData {
  readonly function: LlmFunction;
  readonly mode: FunctionMode;
  readonly courseId?: string;
  readonly courseIds?: readonly string[];
}

/** How the dialog closed. `acknowledgeDependents` goes straight into `FunctionPolicyChange`. */
export interface FunctionPolicyImpactDialogResult {
  readonly confirmed: boolean;
  readonly acknowledgeDependents: boolean;
}

const CANCELLED: FunctionPolicyImpactDialogResult = {
  confirmed: false,
  acknowledgeDependents: false,
};

/**
 * Confirmation of a function-mode change: shows how many courses, tutors/agents and teacher keys
 * it reaches. When the Moderator stops being served by the organization the tutor and the agent
 * block (fail closed), so confirming needs the admin to acknowledge it. If the impact cannot be
 * calculated the dialog still opens, without numbers, and can be confirmed.
 */
@Component({
  selector: 'app-function-policy-impact-dialog',
  imports: [GenericCallout, GenericCheckbox, GenericConfirmModal, TPipe],
  templateUrl: './function-policy-impact-dialog.component.html',
  styleUrl: './function-policy-impact-dialog.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FunctionPolicyImpactDialogComponent implements OnInit {
  private readonly models = inject(FunctionModelsService);
  private readonly destroyRef = inject(DestroyRef);

  readonly function = input.required<LlmFunction>();
  readonly mode = input.required<FunctionMode>();
  readonly courseId = input<string>();
  readonly courseIds = input<readonly string[]>();

  /** Emits once, when the admin confirms or cancels. */
  readonly resolved = output<FunctionPolicyImpactDialogResult>();

  protected readonly impact = signal<FunctionPolicyImpact | null>(null);
  protected readonly loading = signal(true);
  protected readonly failed = signal(false);
  protected readonly acknowledged = signal(false);

  /** The Moderator leaving the organization blocks the tutor and the agent: needs the checkbox. */
  protected readonly needsAcknowledge = computed(
    () => this.function() === 'MODERATOR' && this.mode() !== 'ORGANIZATION',
  );

  protected readonly canConfirm = computed(
    () => !this.loading() && (!this.needsAcknowledge() || this.acknowledged()),
  );

  protected readonly dependents = computed(() => this.impact()?.dependentFunctions ?? []);

  protected readonly nothingAffected = computed(() => {
    const impact = this.impact();
    return (
      !!impact &&
      impact.coursesAffected === 0 &&
      !impact.coursesWithoutTutor &&
      !impact.teacherKeysAffected &&
      !this.dependents().length
    );
  });

  ngOnInit(): void {
    const courseId = this.courseId();
    const courseIds = this.courseIds();
    (courseIds?.length
      ? this.models.bulkCoursePolicyImpact(this.function(), courseIds, this.mode())
      : courseId
        ? this.models.coursePolicyImpact(this.function(), courseId, this.mode())
        : this.models.policyImpact(this.function(), this.mode())
    )
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: impact => {
          this.impact.set(impact);
          this.loading.set(false);
        },
        error: () => {
          this.failed.set(true);
          this.loading.set(false);
        },
      });
  }

  protected confirm(): void {
    if (!this.canConfirm()) return;
    this.resolved.emit({ confirmed: true, acknowledgeDependents: this.needsAcknowledge() });
  }

  protected cancel(): void {
    this.resolved.emit(CANCELLED);
  }
}

/**
 * Opens the dialog on the page and emits its result once (then completes and removes it).
 * Unsubscribing closes it without a result. Call it from an injection context (the injector and
 * the application ref default to the ambient ones), or pass them in.
 */
export function openFunctionPolicyImpactDialog(
  data: FunctionPolicyImpactDialogData,
  injector: EnvironmentInjector = inject(EnvironmentInjector),
  appRef: ApplicationRef = inject(ApplicationRef),
): Observable<FunctionPolicyImpactDialogResult> {
  return new Observable<FunctionPolicyImpactDialogResult>(subscriber => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const ref = createComponent(FunctionPolicyImpactDialogComponent, {
      environmentInjector: injector,
      hostElement: host,
    });
    ref.setInput('function', data.function);
    ref.setInput('mode', data.mode);
    if (data.courseId) ref.setInput('courseId', data.courseId);
    if (data.courseIds?.length) ref.setInput('courseIds', data.courseIds);
    appRef.attachView(ref.hostView);
    const sub = ref.instance.resolved.subscribe(result => {
      subscriber.next(result);
      subscriber.complete();
    });
    return () => {
      sub.unsubscribe();
      appRef.detachView(ref.hostView);
      ref.destroy();
      host.remove();
    };
  });
}
