import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';

import { GenericTooltip } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { professorInitial } from '../../data-access/student-courses.models';

/** What a chip needs from a teacher, shared by the student and the staff course cards. */
export interface TeamChipMember {
  readonly name: string;
  readonly email?: string;
  readonly role?: string;
  readonly isCurrentUser?: boolean;
}

/** Teaching team of a course as full chips (avatar, name, "you" mark and role). */
@Component({
  selector: 'app-course-team-chips',
  standalone: true,
  imports: [GenericTooltip, TPipe],
  templateUrl: './course-team-chips.component.html',
  styleUrl: './course-team-chips.component.css',
  host: { '[class]': 'size()' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CourseTeamChipsComponent {
  /** Teachers to show; callers drop the ones without a name or email. */
  readonly members = input.required<readonly TeamChipMember[]>();
  /** Shows the "Teaching team" caption above the chips. */
  readonly showLabel = input(true);
  /** `sm` for course cards, `md` for the course header. */
  readonly size = input<'sm' | 'md'>('sm');

  private readonly i18n = inject(I18nPort);

  /** The professor's name or email, or a translated stand-in when the roster has neither. */
  protected label(prof: TeamChipMember): string {
    // A blank name or email counts as missing, so the next candidate is used.
    const filled = [prof.name, prof.email ?? ''].map(text => text.trim()).find(Boolean);
    return filled ?? this.i18n.t('courses.card.unnamedProfessor');
  }

  protected readonly initial = professorInitial;

  /**
   * The course role in the active language when it is a role code (`PROFESSOR`); any other text
   * the cohort settings carry is already the role's name and shows as it is.
   */
  protected roleText(role: string): string {
    const key = `courses.participantRole.${role}`;
    return this.i18n.has(key) ? this.i18n.t(key) : role;
  }
}
