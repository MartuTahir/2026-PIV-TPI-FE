import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';

import { GenericBadge, GenericButton, GenericIcon, ViewMode } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';

import { cohortDisplayName, readCohortSettings } from '../../data-access/cohort-settings.models';
import {
  CohortTutorInfo,
  CurrentUserIdentity,
  extractTutorsList,
} from '../../data-access/cohort-tutors.util';
import { CohortRole, CohortStatus, CourseCohortItem } from '../../data-access/course-cohort.models';
import { CourseTagsComponent } from '../course-tags/course-tags.component';
import { CourseTeamChipsComponent } from '../course-team-chips/course-team-chips.component';
import { InvitationCodeChipComponent } from '../invitation-code-chip/invitation-code-chip.component';

interface StatusConfig {
  /** i18n key of the status label. */
  label: string;
  tone: 'green' | 'gold' | 'neutral';
  icon: 'check' | 'clock' | 'folder';
}

const STATUS_CONFIGS: Record<CohortStatus, StatusConfig> = {
  ACTIVE: {
    label: 'courses.status.ACTIVE',
    tone: 'green',
    icon: 'check',
  },
  DRAFT: {
    label: 'courses.status.DRAFT',
    tone: 'gold',
    icon: 'clock',
  },
  ARCHIVED: {
    label: 'courses.status.ARCHIVED',
    tone: 'neutral',
    icon: 'folder',
  },
};

/**
 * Presentational card component representing a course cohort.
 * Accessible via Tab navigation, screen-reader ready, with semantic status representation.
 */
@Component({
  selector: 'app-cohort-card',
  standalone: true,
  imports: [
    GenericBadge,
    GenericButton,
    GenericIcon,
    CourseTagsComponent,
    CourseTeamChipsComponent,
    InvitationCodeChipComponent,
    TPipe,
  ],
  templateUrl: './cohort-card.component.html',
  styleUrl: './cohort-card.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CohortCardComponent {
  private readonly i18n = inject(I18nPort);

  readonly cohort = input.required<CourseCohortItem>();
  readonly currentUser = input<CurrentUserIdentity | null>(null);
  readonly view = input<ViewMode>('cards');

  readonly viewCohort = output<CourseCohortItem>();
  readonly manageCohort = output<CourseCohortItem>();
  readonly cloneCohort = output<CourseCohortItem>();
  readonly deleteCohort = output<CourseCohortItem>();

  readonly settings = computed(() => readCohortSettings(this.cohort().settings));
  readonly displayName = computed(() => cohortDisplayName(this.cohort()));
  readonly color = computed(() => this.settings().color);
  readonly shortDescription = computed<string>(() => {
    return (
      this.cohort().shortDescription ??
      this.settings().shortDescription ??
      this.cohort().courseBaseShortDescription ??
      this.settings().description ??
      ''
    );
  });

  readonly statusInfo = computed<StatusConfig>(() => {
    return STATUS_CONFIGS[this.cohort().status] ?? STATUS_CONFIGS.DRAFT;
  });

  readonly isWriteRole = computed<boolean>(() => {
    const role = this.cohort().professorRole;
    return role === CohortRole.Professor || role === CohortRole.Manager;
  });

  readonly canMutate = this.isWriteRole;

  readonly tutorsList = computed<CohortTutorInfo[]>(() =>
    extractTutorsList(this.cohort().settings, this.currentUser()),
  );

  readonly teamNames = computed(() =>
    this.tutorsList()
      .map(tutor => tutor.name)
      .join(', '),
  );

  /** "Ana, Beto +1": the first two names and how many more there are. */
  readonly teamSummary = computed(() => {
    const names = this.tutorsList().map(tutor => tutor.name);
    const rest = names.length - 2;
    return names.slice(0, 2).join(', ') + (rest > 0 ? ` +${rest}` : '');
  });

  tutorInitial(name: string): string {
    const trimmed = name.trim();
    return trimmed.length > 0 ? trimmed.charAt(0).toUpperCase() : 'T';
  }

  readonly durationLabel = computed<string>(() => {
    this.i18n.lang();
    const start = this.cohort().startDate;
    const end = this.cohort().endDate;
    if (!start || !end) return '';
    const s = new Date(start);
    const e = new Date(end);
    const diffDays = Math.round((e.getTime() - s.getTime()) / (1000 * 60 * 60 * 24));
    if (diffDays <= 0) return '';
    const weeks = Math.round(diffDays / 7);
    if (weeks >= 4) {
      const months = Math.round(diffDays / 30);
      return this.i18n.t('courses.card.durationMonths', {
        months,
        monthsUnit: this.i18n.t(months === 1 ? 'courses.card.month' : 'courses.card.months'),
        weeks,
      });
    }
    return this.i18n.t('courses.card.durationWeeks', {
      weeks,
      weeksUnit: this.i18n.t(weeks === 1 ? 'courses.card.week' : 'courses.card.weeks'),
      days: diffDays,
    });
  });

  readonly professorsDisplay = computed<string>(() => {
    this.i18n.lang();
    const role = this.cohort().professorRole;
    if (role === CohortRole.Manager) return this.i18n.t('courses.card.roles.manager');
    if (role === CohortRole.Professor) return this.i18n.t('courses.card.roles.professor');
    if (role === CohortRole.ReadOnlyProfessor) return this.i18n.t('courses.card.roles.readOnly');
    return this.i18n.t('courses.card.roles.assigned');
  });

  readonly formattedStartDate = computed<string>(() => {
    return this.formatDate(this.cohort().startDate);
  });

  readonly formattedEndDate = computed<string>(() => {
    return this.formatDate(this.cohort().endDate);
  });

  onCardEnter(event: Event): void {
    if (event.target === event.currentTarget) {
      this.onViewCohort();
    }
  }

  onViewCohort(): void {
    this.viewCohort.emit(this.cohort());
  }

  onManageCohort(): void {
    if (this.canMutate()) {
      this.manageCohort.emit(this.cohort());
    }
  }

  onCloneCohort(): void {
    if (this.canMutate()) {
      this.cloneCohort.emit(this.cohort());
    }
  }

  onDeleteCohort(): void {
    if (this.canMutate()) {
      this.deleteCohort.emit(this.cohort());
    }
  }

  private formatDate(dateStr: string): string {
    if (!dateStr) return '—';
    const parts = dateStr.split('-');
    if (parts.length === 3) {
      const [year, month, day] = parts;
      return `${day}/${month}/${year}`;
    }
    return dateStr;
  }
}
