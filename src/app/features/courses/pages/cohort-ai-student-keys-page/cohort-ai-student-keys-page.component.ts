import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  untracked,
} from '@angular/core';
import { ActivatedRoute } from '@angular/router';

import { GenericButton, GenericCallout, GenericSkeleton } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import { StudentKeysPanelComponent } from '../../../../shared/student-keys/ui/student-keys-panel/student-keys-panel.component';
import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import { StudentKeyPolicyFacade } from '../../data-access/student-key-policy.facade';
import {
  CourseAiSection,
  CourseAiSectionNavComponent,
} from '../../ui/course-ai-section-nav/course-ai-section-nav.component';
import { CourseAiHeaderComponent } from '../../ui/course-ai-header/course-ai-header.component';

/**
 * Course AI → Keys de alumnos: the teacher chooses which of the models the organization enabled
 * their course offers with a student's own key, and in which order. The shared panel draws it and
 * the facade translates the policy; this page only mounts both inside the course AI shell.
 */
@Component({
  selector: 'app-cohort-ai-student-keys-page',
  imports: [
    CourseAiHeaderComponent,
    CourseAiSectionNavComponent,
    GenericButton,
    GenericCallout,
    GenericSkeleton,
    StudentKeysPanelComponent,
    TPipe,
  ],
  providers: [StudentKeyPolicyFacade],
  templateUrl: './cohort-ai-student-keys-page.component.html',
  styleUrl: './cohort-ai-student-keys-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'data-fit-viewport': '' },
})
export class CohortAiStudentKeysPageComponent {
  private readonly cohort = inject(CohortContextFacade);
  private readonly route = inject(ActivatedRoute);
  protected readonly facade = inject(StudentKeyPolicyFacade);

  /** The route declares the section; the nav uses the same id. */
  protected readonly section = this.route.snapshot.data['section'] as CourseAiSection;
  protected readonly cohortId = computed(() => this.cohort.cohort()?.id);

  constructor() {
    effect(() => {
      const id = this.cohortId();
      if (id) untracked(() => this.facade.load(id));
    });
  }
}
