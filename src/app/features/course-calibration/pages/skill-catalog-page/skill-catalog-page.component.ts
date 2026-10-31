import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  Injector,
  ResourceRef,
  runInInjectionContext,
  signal,
} from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericDisclosure,
  GenericEmptyState,
  GenericSearchField,
  GenericSkeleton,
} from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import { CohortContextFacade } from '../../../courses/data-access/cohort-context.facade';
import { EvaluatorSkillCatalogService } from '../../data-access/catalogs-api';
import { SEARCH_DEBOUNCE_MS } from '../../data-access/catalogs.models';
import { CourseEvaluatorSkillsService } from '../../data-access/evaluator-skills-api';
import { EvaluatorSkillContent } from '../../data-access/evaluator-skills.models';

/** What is known of one skill's instruction. */
type InstructionState =
  { readonly status: 'loading' | 'error' } | { readonly status: 'ready'; readonly text: string };

/**
 * Catalog of evaluator skills (`/courses/:cohortId/ai-consumption/calibration/skills`), read only:
 * every skill the teacher can see, filtered by tag, with its instruction read on demand. Which
 * ones a course uses is chosen in the start form of the calibration.
 */
@Component({
  selector: 'app-skill-catalog-page',
  imports: [
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericDisclosure,
    GenericEmptyState,
    GenericSearchField,
    GenericSkeleton,
    TPipe,
  ],
  templateUrl: './skill-catalog-page.component.html',
  styleUrl: './skill-catalog-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SkillCatalogPageComponent {
  private readonly facade = inject(CohortContextFacade);
  private readonly catalogApi = inject(EvaluatorSkillCatalogService);
  private readonly skillsApi = inject(CourseEvaluatorSkillsService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);

  readonly courseId = computed(() => this.facade.cohort()?.id);
  /** The tag the list is filtered by; empty for every skill. */
  readonly tag = signal('');
  readonly catalog = this.catalogApi.catalogResource(() => this.tag());
  readonly skills = computed(() =>
    [...(this.catalog.value() ?? [])].sort((a, b) => a.name.localeCompare(b.name)),
  );

  /** One resource per skill whose disclosure was opened: its instruction is read once. */
  private readonly instructionResources = signal<
    ReadonlyMap<string, ResourceRef<EvaluatorSkillContent | undefined>>
  >(new Map());
  readonly instructions = computed<Readonly<Record<string, InstructionState>>>(() => {
    const states: Record<string, InstructionState> = {};
    for (const [skillKey, resource] of this.instructionResources()) {
      states[skillKey] = resource.hasValue()
        ? { status: 'ready', text: resource.value().system_instruction }
        : { status: resource.status() === 'error' ? 'error' : 'loading' };
    }
    return states;
  });
  private searchTimer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    this.destroyRef.onDestroy(() => clearTimeout(this.searchTimer));
  }

  /** @param value what is in the search box; it is searched once the typing pauses */
  typed(value: string): void {
    clearTimeout(this.searchTimer);
    if (!value.trim()) {
      this.search('');
      return;
    }
    this.searchTimer = setTimeout(() => this.search(value), SEARCH_DEBOUNCE_MS);
  }

  /** @param value a tag, typed or clicked; it filters at once */
  search(value: string): void {
    clearTimeout(this.searchTimer);
    this.tag.set(value.trim());
  }

  /** @param skillKey a skill @param open whether its disclosure opened */
  toggleInstruction(skillKey: string, open: boolean): void {
    if (!open) {
      return;
    }
    const current = this.instructionResources().get(skillKey);
    if (current) {
      // Opening again retries a failed read; a loaded or loading one is left as it is.
      if (current.status() === 'error') {
        current.reload();
      }
      return;
    }
    const resource = runInInjectionContext(this.injector, () =>
      rxResource({ stream: () => this.skillsApi.content(skillKey) }),
    );
    this.instructionResources.update(resources => new Map(resources).set(skillKey, resource));
  }

  /** @param skillKey a skill @returns what is known of its instruction */
  instruction(skillKey: string): InstructionState | undefined {
    return this.instructions()[skillKey];
  }

  /** @param state an instruction state @returns its text, once it loaded */
  instructionText(state: InstructionState | undefined): string {
    return state?.status === 'ready' ? state.text : '';
  }

  /** Asks once more for an instruction that failed to load. */
  retryInstruction(skillKey: string): void {
    this.toggleInstruction(skillKey, true);
  }
}
