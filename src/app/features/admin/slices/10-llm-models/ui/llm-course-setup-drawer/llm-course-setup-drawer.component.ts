import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  linkedSignal,
  output,
  signal,
} from '@angular/core';

import {
  GenericButton,
  GenericCallout,
  GenericCheckbox,
  GenericDrawer,
  GenericSelect,
} from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../../../core/a11y/overlay-focus.directive';
import { TPipe } from '../../../../../../core/i18n';
import {
  CourseSetup,
  COURSE_FUNCTIONS,
  LlmFunction,
  ModelChoice,
} from '../../data-access/function-models.models';

/** One of my keys, as the setup offers it. */
export interface SetupKey {
  readonly id: string;
  readonly displayName: string;
}

/**
 * "Usar en este curso" (HU 10109): one of my keys, a model of it and the course functions that
 * use it, applied in one step. Presentational: the panel posts it and shows the result.
 */
@Component({
  selector: 'app-llm-course-setup-drawer',
  imports: [
    GenericButton,
    GenericCallout,
    GenericCheckbox,
    GenericDrawer,
    GenericSelect,
    OverlayFocusDirective,
    TPipe,
  ],
  templateUrl: './llm-course-setup-drawer.component.html',
  styleUrl: './llm-course-setup-drawer.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LlmCourseSetupDrawerComponent {
  /** My keys ("Mis claves"). */
  readonly keys = input.required<readonly SetupKey[]>();
  /** Models of my keys: registered and the ones the provider offers. */
  readonly models = input.required<readonly ModelChoice[]>();
  /** The request is on its way. */
  readonly busy = input(false);
  /** What the service answered when it failed, already readable. */
  readonly error = input<string | null>(null);
  /** The key to start with: the new one, right after it was typed. */
  readonly preselect = input('');

  readonly submitted = output<CourseSetup>();
  /** "Cargar una clave nueva": the panel opens the provider form on top. */
  readonly addKey = output<void>();
  readonly closed = output<void>();

  readonly keyId = linkedSignal(() => this.preselect());
  readonly modelRef = signal('');
  readonly picked = signal<Readonly<Partial<Record<LlmFunction, boolean>>>>({ TUTOR: true });
  readonly tried = signal(false);

  readonly keyOptions = computed(() =>
    this.keys().map(key => ({ value: key.id, label: key.displayName })),
  );

  readonly modelsOfKey = computed(() =>
    this.models().filter(model => model.credentialId === this.keyId()),
  );

  readonly modelOptions = computed(() =>
    this.modelsOfKey().map(model => ({ value: model.ref, label: model.modelId })),
  );

  readonly model = computed(
    () => this.modelsOfKey().find(model => model.ref === this.modelRef()) ?? null,
  );

  /** Embeddings only takes an embedding model; the other functions, a chat model. */
  readonly functions = computed(() => {
    const kind = this.model()?.kind ?? 'chat';
    return COURSE_FUNCTIONS.filter(spec => spec.kind === kind).map(spec => spec.key);
  });

  readonly chosen = computed(() => this.functions().filter(fn => this.picked()[fn]));

  readonly keyError = computed(() =>
    this.tried() && !this.keyId() ? 'admin.llm.setup.errors.key' : '',
  );
  readonly modelError = computed(() =>
    this.tried() && this.keyId() && !this.model() ? 'admin.llm.setup.errors.model' : '',
  );
  readonly functionsError = computed(() =>
    this.tried() && this.chosen().length === 0 ? 'admin.llm.setup.errors.functions' : '',
  );

  readonly evaluatorPicked = computed(() => this.chosen().includes('EVALUATOR'));

  /** @param id the picked key; the model list changes with it */
  pickKey(id: string): void {
    this.keyId.set(id);
    this.modelRef.set('');
  }

  /**
   * @param fn a function
   * @param checked whether it uses the model
   */
  toggle(fn: LlmFunction, checked: boolean): void {
    this.picked.update(current => ({ ...current, [fn]: checked }));
  }

  submit(): void {
    this.tried.set(true);
    const model = this.model();
    if (!this.keyId() || !model || this.chosen().length === 0 || this.busy()) {
      return;
    }
    this.submitted.emit({
      credentialId: this.keyId(),
      modelId: model.modelId,
      kind: model.kind,
      functions: this.chosen(),
    });
  }
}
