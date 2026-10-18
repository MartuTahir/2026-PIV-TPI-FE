import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';

import { GenericBadge, GenericButton, GenericIcon } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';

import { CourseCohortDetail } from '../../data-access/cohort-detail.models';
import { cohortDisplayName, readCohortSettings } from '../../data-access/cohort-settings.models';
import {
  CohortTutorInfo,
  CurrentUserIdentity,
  extractTutorsList,
} from '../../data-access/cohort-tutors.util';
import { CohortStatus } from '../../data-access/course-cohort.models';
import { StudentCourseStats } from '../../data-access/student-courses.models';
import { CohortStudentPanelComponent } from '../cohort-student-panel/cohort-student-panel.component';
import { CourseTeamChipsComponent } from '../course-team-chips/course-team-chips.component';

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
 * Presentational header component for the professor and student cohort layout.
 * Shows cohort metadata, lifecycle status, role badge, roadmap navigation, gamification HUD, and invitation code.
 */
@Component({
  selector: 'app-cohort-professor-header',
  standalone: true,
  imports: [
    GenericBadge,
    GenericButton,
    GenericIcon,
    CohortStudentPanelComponent,
    CourseTeamChipsComponent,
    TPipe,
  ],
  templateUrl: './cohort-professor-header.component.html',
  styleUrl: './cohort-professor-header.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CohortProfessorHeaderComponent {
  readonly cohort = input.required<CourseCohortDetail>();
  readonly currentUser = input<CurrentUserIdentity | null>(null);
  readonly studentStats = input<StudentCourseStats | null>(null);
  readonly canWrite = input<boolean>(true);
  readonly isStudent = input<boolean>(false);
  /** i18n key of the role label. */
  readonly roleLabel = input<string>('courses.roles.professor');
  readonly isGestor = input<boolean>(false);
  readonly isArchived = input<boolean>(false);
  readonly regenerating = input<boolean>(false);
  /** Whether a custom invitation code is being saved, which also locks the actions. */
  readonly savingCode = input<boolean>(false);
  readonly regenerateError = input<string>('');

  readonly back = output<void>();
  readonly regenerate = output<void>();
  /** Asks the host to open the custom invitation code modal. */
  readonly editCode = output<void>();
  readonly assignProfessors = output<void>();
  readonly manageVitrina = output<void>();

  readonly copySuccess = signal(false);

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

  onBack(): void {
    this.back.emit();
  }

  async copyCode(): Promise<void> {
    const code = this.cohort().invitationCode;
    if (!code) return;

    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard) {
        await navigator.clipboard.writeText(code);
        this.copySuccess.set(true);
        setTimeout(() => this.copySuccess.set(false), 2000);
      }
    } catch {
      this.copySuccess.set(false);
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
