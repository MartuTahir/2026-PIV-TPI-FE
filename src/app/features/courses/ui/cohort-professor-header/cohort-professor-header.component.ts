import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericDropdown,
  GenericIcon,
  GenericMenuItem,
} from '@2026-p4-fe/ui';

import { formatIsoDay } from '../../../../core/format';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { HelpHintComponent } from '../../../../core/ui/help-hint/help-hint.component';

import { CourseCohortDetail } from '../../data-access/cohort-detail.models';
import { cohortDisplayName, readCohortSettings } from '../../data-access/cohort-settings.models';
import {
  CohortTutorInfo,
  CurrentUserIdentity,
  extractTutorsList,
} from '../../data-access/cohort-tutors.util';
import { CohortStatus } from '../../data-access/course-cohort.models';
import { CourseStudentState } from '../../data-access/student-course-overview.service';
import { COURSES_HELP_TOPICS } from '../../help-topics';
import { CourseLevelPillComponent } from '../course-level-pill/course-level-pill.component';
import { CourseTeamChipsComponent } from '../course-team-chips/course-team-chips.component';
import { PracticalEnvironmentButtonComponent } from '../practical-environment-button/practical-environment-button.component';

interface StatusConfig {
  /** i18n key of the status label. */
  label: string;
  tone: 'success' | 'gold' | 'neutral';
  icon: 'check' | 'clock' | 'folder';
}

const STATUS_CONFIGS: Record<CohortStatus, StatusConfig> = {
  ACTIVE: {
    label: 'courses.status.ACTIVE',
    tone: 'success',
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
 * Presentational header component for the professor and student cohort layout.
 * Shows cohort metadata, lifecycle status, the teaching team and the
 * student gamification HUD. Occasional administrative actions (assign professors,
 * manage the storefront, and course configuration) live behind the "Manage course" menu so the
 * header stays a compact identity block.
 */
/** The professor sections reached from the "Administrar curso" menu instead of a tab (NAV-24). */
const MENU_SECTIONS = ['participants', 'market'] as const;
export type CourseMenuSection = (typeof MENU_SECTIONS)[number];

@Component({
  selector: 'app-cohort-professor-header',
  standalone: true,
  imports: [
    GenericBadge,
    GenericButton,
    GenericDropdown,
    GenericIcon,
    CourseLevelPillComponent,
    CourseTeamChipsComponent,
    HelpHintComponent,
    PracticalEnvironmentButtonComponent,
    TPipe,
  ],
  templateUrl: './cohort-professor-header.component.html',
  styleUrl: './cohort-professor-header.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CohortProfessorHeaderComponent {
  readonly cohort = input.required<CourseCohortDetail>();
  readonly currentUser = input<CurrentUserIdentity | null>(null);
  /** The student's standing for the level pill; `null` for any other role. */
  readonly studentState = input<CourseStudentState | null>(null);
  readonly canWrite = input<boolean>(true);
  readonly isStudent = input<boolean>(false);
  readonly isGestor = input<boolean>(false);
  readonly isArchived = input<boolean>(false);
  /** Whether the course content shows its editing controls (NAV-23). */
  readonly editing = input<boolean>(false);
  /** Sections the member's pack cannot open, as the tabs hide them (their endpoints answer 403). */
  readonly hiddenTabs = input<readonly string[]>([]);
  readonly roleLabel = input<string>('');
  /** The cohort has a Git organization, so the student panel offers the practical environment. */
  readonly hasGitOrganization = input<boolean>(false);

  /** Asks the host to open the professor assignment modal. */
  readonly assignProfessors = output<void>();
  /** Asks the host to navigate to the course settings screen. */
  readonly openSettings = output<void>();
  /** Asks the host to open a professor section that is not a tab (NAV-24). */
  readonly openSection = output<CourseMenuSection>();
  /** Asks the host to turn the content editing on or off. */
  readonly toggleEditing = output<void>();
  /** Asks the host to navigate to the course groups screen. */
  readonly openGroups = output<void>();
  /** Asks the host to navigate to the course parameters screen. */
  readonly openParameters = output<void>();
  /** Asks the host to navigate to the question bank of the course (HU111). */
  readonly openQuestionBank = output<void>();
  /** Asks the host to open the course in Adventure Mode (the 3D roadmap). */
  readonly openRoadmap = output<void>();

  readonly teamExpanded = signal(false);

  /** Help of the course status, beside the course name. */
  protected readonly help = COURSES_HELP_TOPICS;

  private readonly i18n = inject(I18nPort);

  readonly settings = computed(() => readCohortSettings(this.cohort().settings));
  readonly displayName = computed(() => cohortDisplayName(this.cohort()));
  readonly longDescription = computed<string>(() => {
    const fromSettings = this.settings().longDescription.trim();
    if (fromSettings) return fromSettings;
    const fromCohort = this.cohort().longDescription?.trim();
    if (fromCohort) return fromCohort;
    const fromSettingsDesc = this.settings().description.trim();
    if (fromSettingsDesc) return fromSettingsDesc;
    const fromBaseLong = this.cohort().courseBaseLongDescription?.trim();
    if (fromBaseLong) return fromBaseLong;
    const fromBaseShort = this.cohort().courseBaseShortDescription?.trim();
    if (fromBaseShort) return fromBaseShort;
    const fromCohortShort = this.cohort().shortDescription?.trim();
    if (fromCohortShort) return fromCohortShort;
    return '';
  });

  readonly statusInfo = computed<StatusConfig>(() => {
    return STATUS_CONFIGS[this.cohort().status] ?? STATUS_CONFIGS.ACTIVE;
  });

  readonly formattedStartDate = computed<string>(() => {
    return this.formatDate(this.cohort().startDate);
  });

  readonly formattedEndDate = computed<string>(() => {
    return this.formatDate(this.cohort().endDate);
  });

  readonly modalityLabel = computed(() => {
    this.i18n.lang();
    const mod = (this.settings().modality ?? '').toUpperCase();
    if (mod === 'VIRTUAL') return this.i18n.t('courses.modality.VIRTUAL');
    if (mod === 'PRESENTIAL' || mod === 'PRESENCIAL')
      return this.i18n.t('courses.modality.PRESENTIAL');
    if (mod === 'HYBRID' || mod === 'HIBRIDA') return this.i18n.t('courses.modality.HYBRID');
    return this.settings().modality ?? '';
  });

  readonly tutorsList = computed<readonly CohortTutorInfo[]>(() => {
    return extractTutorsList(this.cohort().settings, this.currentUser());
  });

  /** Single-line team summary: lead teacher plus how many more there are. */
  readonly teamSummary = computed<string>(() => {
    this.i18n.lang();
    const members = this.tutorsList();
    if (members.length === 0) return '';
    const lead = members[0];
    const extra = members.length - 1;
    const leadLabel = lead.isCurrentUser
      ? `${lead.name} ${this.i18n.t('courses.card.you')}`
      : lead.name;
    if (extra <= 0) {
      return this.i18n.t('courses.header.teamSummaryOnly', { lead: leadLabel });
    }
    return this.i18n.t('courses.header.teamSummary', { lead: leadLabel, count: extra });
  });

  /** The one line a student sees under the course name: the year and the teaching team. */
  readonly studentSubtitle = computed(() =>
    [this.cohort().startDate?.slice(0, 4), this.teamSummary()].filter(Boolean).join(' · '),
  );

  /** Administrative actions and course configuration grouped behind the "Manage course" menu. */
  readonly adminItems = computed<GenericMenuItem[]>(() => {
    this.i18n.lang();
    const items: GenericMenuItem[] = [];
    if (this.canWrite()) {
      const label = this.editing() ? 'courses.header.editOff' : 'courses.header.editOn';
      items.push({ id: 'edit', label: this.i18n.t(label) });
    }
    if (!this.isStudent()) {
      if (!this.hiddenTabs().includes('participants')) {
        items.push({ id: 'participants', label: this.i18n.t('courses.nav.participants') });
      }
      // The course store: only whoever can change it, and never in an archived course.
      if (this.canWrite() && !this.isArchived()) {
        items.push({ id: 'market', label: this.i18n.t('courses.nav.market') });
      }
      // The bank is a tool of the course, not content: it lives in this menu, not in the tabs.
      items.push({ id: 'question-bank', label: this.i18n.t('courses.nav.questionBank') });
      items.push({ id: 'settings', label: this.i18n.t('courses.nav.settings') });
    }
    if (this.isGestor() && !this.isArchived()) {
      items.push({ id: 'assign-professors', label: this.i18n.t('courses.header.assign') });
    }
    return items;
  });

  readonly showAdminMenu = computed(() => this.adminItems().length > 0);

  toggleTeam(): void {
    this.teamExpanded.update(expanded => !expanded);
  }

  onAdminAction(item: GenericMenuItem): void {
    if (item.id === 'assign-professors') {
      this.assignProfessors.emit();
      return;
    }
    const section = MENU_SECTIONS.find(id => id === item.id);
    if (section) {
      this.openSection.emit(section);
      return;
    }
    if (item.id === 'edit') {
      this.toggleEditing.emit();
      return;
    }
    if (item.id === 'settings') {
      this.openSettings.emit();
      return;
    }
    if (item.id === 'groups') {
      this.openGroups.emit();
      return;
    }
    if (item.id === 'parameters') {
      this.openParameters.emit();
      return;
    }
    if (item.id === 'question-bank') {
      this.openQuestionBank.emit();
    }
  }

  private formatDate(dateStr: string): string {
    if (!dateStr) return '—';
    return formatIsoDay(dateStr, this.i18n.locale()) ?? dateStr;
  }
}
