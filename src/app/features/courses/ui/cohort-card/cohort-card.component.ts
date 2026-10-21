import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';

import {
  GenericBadge,
  GenericButton,
  GenericButtonStyle,
  GenericIcon,
  ViewMode,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { VisionColorPipe } from '../../../../core/a11y/vision-color.pipe';

import { cohortDisplayName, readCohortSettings } from '../../data-access/cohort-settings.models';
import {
  CohortTutorInfo,
  CurrentUserIdentity,
  extractTutorsList,
} from '../../data-access/cohort-tutors.util';
import { CohortRole, CohortStatus, CourseCohortItem } from '../../data-access/course-cohort.models';
import { CourseTagsComponent } from '../course-tags/course-tags.component';
import { CourseTeamAvatarsComponent } from '../course-team-avatars/course-team-avatars.component';
import { CourseTeamChipsComponent } from '../course-team-chips/course-team-chips.component';
import { InvitationCodeChipComponent } from '../invitation-code-chip/invitation-code-chip.component';

export type CohortCardView = ViewMode | 'summary';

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
    RouterLink,
    GenericBadge,
    GenericButton,
    GenericButtonStyle,
    GenericIcon,
    CourseTagsComponent,
    CourseTeamAvatarsComponent,
    CourseTeamChipsComponent,
    InvitationCodeChipComponent,
    TPipe,
    VisionColorPipe,
  ],
  templateUrl: './cohort-card.component.html',
  styleUrl: './cohort-card.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CohortCardComponent {
  private readonly i18n = inject(I18nPort);

  readonly cohort = input.required<CourseCohortItem>();
  readonly currentUser = input<CurrentUserIdentity | null>(null);
  readonly view = input<CohortCardView>('cards');
  /** Whether the card opens Adventure Mode (true) or the course detail (false). */
  readonly opensAdventure = input(false);

  readonly viewCohort = output<CourseCohortItem>();
  readonly manageCohort = output<CourseCohortItem>();
  readonly cloneCohort = output<CourseCohortItem>();
  readonly deleteCohort = output<CourseCohortItem>();
  /** The student/teacher opens this course in Adventure Mode (the 3D roadmap). */
  readonly openRoadmap = output<CourseCohortItem>();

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

  /** Whether the row shows the whole teaching team instead of just the signed-in user. */
  readonly teamExpanded = signal(false);
  /** Team shown while collapsed: the signed-in professor or manager, else the first one. */
  private readonly collapsedTeam = computed<CohortTutorInfo[]>(() => {
    const team = this.tutorsList();
    const mine = team.filter(member => member.isCurrentUser);
    return mine.length > 0 ? mine : team.slice(0, 1);
  });
  /** Team the row shows right now. */
  readonly rowTeam = computed<CohortTutorInfo[]>(() =>
    this.teamExpanded() ? this.tutorsList() : this.collapsedTeam(),
  );
  /** Teachers hidden while collapsed, offered behind "show more". */
  readonly extraTeamCount = computed(() => this.tutorsList().length - this.collapsedTeam().length);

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
      this.openChosenMode();
    }
  }

  /** The whole card opens the chosen mode, except clicks on its own controls. */
  onCardClick(event: MouseEvent): void {
    const target = event.target as Element | null;
    if (target?.closest('a, button, generic-button, input, select, textarea, [role="dialog"]')) {
      return;
    }
    this.openChosenMode();
  }

  private openChosenMode(): void {
    if (this.opensAdventure()) {
      this.openRoadmap.emit(this.cohort());
    } else {
      this.onViewCohort();
    }
  }

  toggleTeam(): void {
    this.teamExpanded.update(expanded => !expanded);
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
