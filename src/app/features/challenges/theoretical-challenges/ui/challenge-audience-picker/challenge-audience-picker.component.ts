import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { Router } from '@angular/router';

import {
  GenericButton,
  GenericCallout,
  GenericCheckbox,
  GenericSearchField,
  GenericSegmented,
  GenericSegmentedOption,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../core/i18n';
import {
  organizationPathPrefix,
  scopeOrganizationPath,
} from '../../../../../core/organization/organization-route.util';
import { CohortGroupsService } from '../../../../courses/data-access/cohort-groups.service';
import { CohortParticipant } from '../../../../courses/data-access/cohort-groups.models';
import {
  ChallengeAudienceMode,
  ChallengeAudienceSelection,
  EVERYONE_AUDIENCE,
  hasPicks,
  isRestricted,
} from '../../data-access/challenge-audience.models';

/** Which list of the restricted audience is on screen. */
type PickerTab = 'groups' | 'students';

/** "Apellido, Nombre" of a student; the email when the name is missing. */
const studentLabel = (participant: CohortParticipant): string => {
  const last = (participant.lastName ?? participant.lastNames ?? '').trim();
  const first = (participant.firstName ?? participant.firstNames ?? '').trim();
  const name = [last, first].filter(Boolean).join(', ');
  return name !== '' ? name : (participant.email?.trim() ?? '');
};

/** Lowercases and drops accents, so "gomez" finds "Gómez". */
const normalize = (text: string): string =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim();

/**
 * Who may start a challenge: every student of the cohort, or only the groups and the students
 * picked. It edits a value and emits it; the page that holds it decides when to save.
 */
@Component({
  selector: 'app-challenge-audience-picker',
  imports: [
    GenericButton,
    GenericCallout,
    GenericCheckbox,
    GenericSearchField,
    GenericSegmented,
    TPipe,
  ],
  templateUrl: './challenge-audience-picker.component.html',
  styleUrl: './challenge-audience-picker.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChallengeAudiencePickerComponent implements OnInit {
  /** The cohort whose groups and students are offered. */
  readonly courseCohortId = input.required<string>();
  /** The audience to start from: empty groups and students mean every student. */
  readonly initial = input<ChallengeAudienceSelection>(EVERYONE_AUDIENCE);
  /** Emits every change of the audience, as the backend will store it. */
  readonly changed = output<ChallengeAudienceSelection>();
  /** Emits false while "some" has nobody picked: that audience cannot be saved. */
  readonly validChanged = output<boolean>();

  private readonly groupsService = inject(CohortGroupsService);
  private readonly i18n = inject(I18nPort);
  private readonly router = inject(Router);

  readonly mode = signal<ChallengeAudienceMode>('ALL');
  readonly tab = signal<PickerTab>('groups');
  readonly groupIds = signal<readonly string[]>([]);
  readonly studentIds = signal<readonly string[]>([]);
  readonly search = signal('');

  readonly modeOptions = computed<GenericSegmentedOption[]>(() => [
    { value: 'ALL', label: this.i18n.t('challengeAudience.everyone') },
    { value: 'RESTRICTED', label: this.i18n.t('challengeAudience.some') },
  ]);
  readonly tabOptions = computed<GenericSegmentedOption[]>(() => [
    { value: 'groups', label: this.i18n.t('challengeAudience.tabGroups') },
    { value: 'students', label: this.i18n.t('challengeAudience.tabStudents') },
  ]);

  /** Groups of the cohort; a failed read is shown inside the picker, not as a toast. */
  readonly groups = this.groupsService.listGroups(() => this.courseCohortId(), { quiet: true });
  /** Students of the cohort, every page of the roster, to name the picks and to search. */
  readonly roster = this.groupsService.listAllStudents(() => this.courseCohortId(), {
    quiet: true,
  });

  readonly loadFailed = computed(() => !!this.groups.error() || !!this.roster.error());
  readonly students = computed(() =>
    this.roster.students().filter(participant => participant.role === 'STUDENT'),
  );
  /**
   * Students whose name contains the search, by surname then name. The id is the user id: it is
   * what the token carries and what the backend compares when a student starts the challenge.
   */
  readonly matchingStudents = computed(() => {
    const term = normalize(this.search());
    return this.students()
      .map(participant => ({
        id: participant.userId ?? '',
        label: studentLabel(participant),
      }))
      .filter(student => student.id && normalize(student.label).includes(term))
      .sort((left, right) => left.label.localeCompare(right.label, 'es'));
  });
  readonly chosenGroups = computed(() =>
    this.groupIds().map(id => ({
      id,
      name:
        this.groups.value()?.find(group => group.id === id)?.name ??
        this.i18n.t('challengeAudience.unknownGroup'),
    })),
  );
  readonly chosenStudents = computed(() =>
    this.studentIds().map(id => {
      const found = this.students().find(participant => participant.userId === id);
      return {
        id,
        // Found: their name. Still reading: loading. Read failed: unidentified, the roster is unknown.
        // Roster read and student absent: they left the cohort, so the picker can remove them.
        label: found
          ? studentLabel(found)
          : this.i18n.t(
              this.roster.loading()
                ? 'challengeAudience.loadingStudent'
                : this.roster.error()
                  ? 'challengeAudience.unidentifiedStudent'
                  : 'challengeAudience.unknownStudent',
            ),
      };
    }),
  );

  /** The value the picker emits: everyone when the mode is "all", the picks otherwise. */
  readonly selection = computed<ChallengeAudienceSelection>(() =>
    this.mode() === 'RESTRICTED'
      ? { mode: 'RESTRICTED', groups: [...this.groupIds()], students: [...this.studentIds()] }
      : EVERYONE_AUDIENCE,
  );

  /** "Some" with no group and no student picked: the page cannot save it, the service refuses it. */
  readonly nobodyPicked = computed(
    () => isRestricted(this.selection()) && !hasPicks(this.selection()),
  );

  /** Starts from the audience the page holds, once its inputs are set: picks open in "some". */
  ngOnInit(): void {
    const initial = this.initial();
    this.groupIds.set([...initial.groups]);
    this.studentIds.set([...initial.students]);
    this.mode.set(isRestricted(initial) ? 'RESTRICTED' : 'ALL');
  }

  setMode(value: string): void {
    this.mode.set(value === 'RESTRICTED' ? 'RESTRICTED' : 'ALL');
    this.emit();
  }

  /**
   * The groups page of the cohort, in the organization of the current URL, to open in a new tab:
   * the picker keeps the picks while the professor creates the groups there.
   */
  manageGroupsHref(): string {
    const path = `/courses/${encodeURIComponent(this.courseCohortId())}/groups`;
    return scopeOrganizationPath(organizationPathPrefix(this.router.url), path);
  }

  setTab(value: string): void {
    this.tab.set(value === 'students' ? 'students' : 'groups');
  }

  toggleGroup(id: string, checked: boolean): void {
    this.groupIds.update(ids => (checked ? [...ids, id] : ids.filter(item => item !== id)));
    this.emit();
  }

  toggleStudent(id: string, checked: boolean): void {
    this.studentIds.update(ids => (checked ? [...ids, id] : ids.filter(item => item !== id)));
    this.emit();
  }

  isGroupChosen(id: string): boolean {
    return this.groupIds().includes(id);
  }

  isStudentChosen(id: string): boolean {
    return this.studentIds().includes(id);
  }

  private emit(): void {
    this.changed.emit(this.selection());
    this.validChanged.emit(!this.nobodyPicked());
  }
}
