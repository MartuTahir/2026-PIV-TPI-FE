import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import {
  GenericBackLink,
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

/** What is known of one skill's instruction. */
type InstructionState =
  { readonly status: 'loading' | 'error' } | { readonly status: 'ready'; readonly text: string };

/**
 * Catalog of evaluator skills (`/courses/:cohortId/settings/calibration/skills`), read only:
 * every skill the teacher can see, filtered by tag, with its instruction read on demand. Which
 * ones a course uses is chosen in the start form of the calibration.
 */
@Component({
  selector: 'app-skill-catalog-page',
  imports: [
    GenericBackLink,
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

  readonly courseId = computed(() => this.facade.cohort()?.id);
  /** The tag the list is filtered by; empty for every skill. */
  readonly tag = signal('');
  readonly catalog = this.catalogApi.catalogResource(() => this.tag());
  readonly skills = computed(() =>
    [...(this.catalog.value() ?? [])].sort((a, b) => a.name.localeCompare(b.name)),
  );
  readonly backHref = computed(
    () => `/courses/${this.courseId() ?? ''}/settings/calibration?tab=calibration`,
  );

  readonly instructions = signal<Readonly<Record<string, InstructionState>>>({});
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
    const current = this.instructions()[skillKey];
    if (!open || current?.status === 'ready' || current?.status === 'loading') {
      return;
    }
    this.setInstruction(skillKey, { status: 'loading' });
    this.skillsApi
      .content(skillKey)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: content =>
          this.setInstruction(skillKey, { status: 'ready', text: content.system_instruction }),
        error: () => this.setInstruction(skillKey, { status: 'error' }),
      });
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
    this.instructions.update(current => {
      const next = { ...current };
      delete next[skillKey];
      return next;
    });
    this.toggleInstruction(skillKey, true);
  }

  private setInstruction(skillKey: string, state: InstructionState): void {
    this.instructions.update(current => ({ ...current, [skillKey]: state }));
  }
}
