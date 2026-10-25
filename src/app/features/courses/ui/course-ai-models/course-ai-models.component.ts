import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  TemplateRef,
} from '@angular/core';

import { GenericButton, GenericCallout, GenericSkeleton } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { HelpHintComponent } from '../../../../core/ui/help-hint/help-hint.component';
import {
  CourseAssignment,
  CourseDeployment,
  FunctionSpec,
  FUNCTIONS,
  LlmFunction,
  PersonalKeyActivation,
  PersonalKeyUse,
} from '../../../admin/slices/10-llm-models/data-access/function-models.models';
import { FUNCTION_OF_USE } from '../../../admin/slices/10-llm-models/data-access/personal-key-uses';
import {
  CourseFunctionState,
  LlmFunctionCardComponent,
} from '../../../admin/slices/10-llm-models/ui/llm-function-card/llm-function-card.component';

/** The personal-key use each function runs: every card carries the controls of one. */
const PERSONAL_USE_OF = Object.fromEntries(
  Object.entries(FUNCTION_OF_USE).map(([use, fn]) => [fn, use]),
) as Readonly<Partial<Record<LlmFunction, PersonalKeyUse>>>;

/** Functions a course may not have: the platform only assigns them when it runs them there. */
const OPTIONAL_FUNCTIONS: readonly LlmFunction[] = [
  'PRACTICAL_GRADER',
  'AUTHORING',
  'OPEN_ANSWER_GRADER',
  'AGENT',
];

/** One function of the course with how it stands, ready for its read-only card. */
export interface CourseModelCard {
  readonly spec: FunctionSpec;
  readonly state: CourseFunctionState;
}

/**
 * "Modelos del curso" for a teacher: the same function cards as the platform screen, read only.
 * Since 2026-10-21 only an ADMIN changes them; a teacher's personal key may answer any function
 * (for the whole course, or only their own requests for the generator), and the card says so.
 */
@Component({
  selector: 'app-course-ai-models',
  imports: [
    GenericButton,
    GenericCallout,
    GenericSkeleton,
    HelpHintComponent,
    LlmFunctionCardComponent,
    TPipe,
  ],
  templateUrl: './course-ai-models.component.html',
  styleUrl: './course-ai-models.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CourseAiModelsComponent {
  private readonly i18n = inject(I18nPort);

  readonly assignments = input.required<readonly CourseAssignment[]>();
  readonly deployments = input<readonly CourseDeployment[]>([]);
  /** The personal keys turned on in the course (the teacher's own, or whoever runs the tutor). */
  readonly activations = input<readonly PersonalKeyActivation[]>([]);
  /** Extra drawer content per function: the personal key controls of the tutor and the generator. */
  readonly drawerExtras = input<Partial<Record<LlmFunction, TemplateRef<unknown>>>>({});
  readonly loading = input(false);
  readonly failed = input(false);
  /** The models behind the cards could not be loaded: the cards stay, without the model name. */
  readonly deploymentsFailed = input(false);
  readonly retry = output<void>();

  readonly cards = computed<CourseModelCard[]>(() => {
    this.i18n.lang();
    // The same functions as the ADMIN screen; Embeddings is infrastructure, not a choice to show.
    return FUNCTIONS.filter(spec => spec.key !== 'EMBEDDING' && this.shown(spec.key)).map(spec => ({
      spec,
      state: this.stateOf(spec.key),
    }));
  });

  /** The optional functions only show when the course has an assignment for them, as for ADMIN. */
  private shown(fn: LlmFunction): boolean {
    if (!OPTIONAL_FUNCTIONS.includes(fn)) {
      return true;
    }
    return this.assignments().some(item => item.function === fn);
  }

  private stateOf(fn: LlmFunction): CourseFunctionState {
    const personal = this.personalKeyOf(fn);
    const assignment = this.assignments().find(item => item.function === fn);
    const pending = assignment?.activationState === 'PENDING_CALIBRATION';
    if (personal) {
      return {
        source: 'COURSE',
        pending,
        currentModel:
          personal.model?.modelId ?? this.i18n.t('courses.aiSettings.functions.personalTutor'),
        currentProvider: personal.model?.credentialName ?? null,
        currentLabel: personal.model
          ? `${personal.model.credentialName} · ${personal.model.modelId}`
          : '',
        assignedLabel: this.i18n.t(
          personal.mine
            ? 'courses.aiSettings.functions.personalMine'
            : 'courses.aiSettings.functions.personalOther',
        ),
      };
    }
    const deployment = this.deployments().find(
      item => item.id === assignment?.principalModelDeploymentId,
    );
    const provider = deployment ? (deployment.credentialName ?? deployment.provider) : null;
    return {
      source: assignment?.source ?? 'GLOBAL',
      pending,
      currentModel: deployment?.modelId ?? this.i18n.t('courses.aiSettings.functions.unknownModel'),
      currentProvider: provider,
      currentLabel: deployment && provider ? `${provider} · ${deployment.modelId}` : '',
      // A read-only card shows only this line under the model, with no dangling separator.
      assignedLabel: this.i18n.t('courses.aiSettings.functions.setByAdmin'),
    };
  }

  /** The personal key that answers a function in this course, if there is one. */
  private personalKeyOf(fn: LlmFunction): PersonalKeyActivation | null {
    const use = PERSONAL_USE_OF[fn];
    if (!use) {
      return null;
    }
    // Every use is one per course except the generator: another teacher's one only answers that
    // teacher's requests, so it is not shown.
    return (
      this.activations().find(
        item =>
          item.function === use && item.status === 'ACTIVE' && (use !== 'generator' || item.mine),
      ) ?? null
    );
  }
}
