import { rxResource } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { catchError, of } from 'rxjs';
import {
  BreadcrumbService,
  PageCrumb,
  ParentCrumb,
} from '../../../../../core/layout/breadcrumb/breadcrumb.service';
import { CoursesService } from '../../../../courses/data-access/courses.service';
import { cohortDisplayName } from '../../../../courses/data-access/cohort-settings.models';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  untracked,
} from '@angular/core';

import {
  GenericButton,
  GenericButtonStyle,
  GenericCallout,
  GenericConfirmModal,
  GenericEmptyState,
  GenericPageLoading,
} from '@2026-p4-fe/ui';

import { userErrorMessage } from '../../../../../core/http/user-error-message';
import { I18nPort, TPipe } from '../../../../../core/i18n';
import { httpStatusOf } from '../../../../../core/models/problem-details.model';
import { SokobanGameStore } from '../../data-access/sokoban-game.store';
import { SokobanDirection } from '../../data-access/sokoban.models';
import { SokobanBoardComponent } from '../../ui/sokoban-board/sokoban-board.component';
import { ConfettiComponent } from '../../../../../shared/ui/confetti/confetti.component';
import { SokobanGateDialogComponent } from '../../ui/sokoban-gate-dialog/sokoban-gate-dialog.component';
import { SokobanSidePanelComponent } from '../../ui/sokoban-side-panel/sokoban-side-panel.component';
import { SokobanVictoryComponent } from '../../ui/sokoban-victory/sokoban-victory.component';

/** Keys that move the player. */
const KEY_DIRECTIONS: Readonly<Record<string, SokobanDirection>> = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
};

/** Whether the key press happened somewhere the student is typing. */
function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return (
    target.isContentEditable ||
    ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) ||
    target.closest('.monaco-editor') !== null
  );
}

/**
 * Screen of the student for the "Depósito — Bloques de Código" minigame
 * (`SOKOBAN_CODE_GATES`). It fits one screen: the board takes the space that is
 * left and a single side panel lists the code blocks. It coordinates the
 * store, the keyboard and the popups; the server decides every move and this
 * page only renders the state that comes back.
 *
 * Events (a block opened, a block still locked, the victory) are announced
 * through a polite live region instead of a visible log.
 */
@Component({
  selector: 'app-sokoban-play-page',
  imports: [
    GenericButton,
    GenericButtonStyle,
    GenericCallout,
    GenericConfirmModal,
    RouterLink,
    GenericEmptyState,
    GenericPageLoading,
    SokobanBoardComponent,
    ConfettiComponent,
    SokobanGateDialogComponent,
    SokobanSidePanelComponent,
    SokobanVictoryComponent,
    TPipe,
  ],
  providers: [SokobanGameStore],
  host: { '(document:keydown)': 'onKeydown($event)' },
  templateUrl: './sokoban-play-page.component.html',
  styleUrl: './sokoban-play-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SokobanPlayPageComponent {
  /** Challenge being played, bound from the route. */
  readonly challengeId = input.required<string>();

  readonly store = inject(SokobanGameStore);
  private readonly i18n = inject(I18nPort);

  /** Someone else's attempt or challenge (403) or a missing one (404): retrying will not help. */
  protected readonly loadFailureFinal = computed(() => {
    const status = httpStatusOf(this.store.levelError());
    return status === 403 || status === 404;
  });

  /** The agreed reason of a final failure; a passing one keeps the screen's own text. */
  protected readonly loadFailureText = computed(() => {
    this.i18n.lang();
    return this.loadFailureFinal()
      ? userErrorMessage(this.store.levelError(), this.i18n)
      : this.i18n.t('sokoban.loadError.description');
  });
  private readonly route = inject(ActivatedRoute);
  private readonly breadcrumbs = inject(BreadcrumbService);
  private readonly courses = inject(CoursesService);

  readonly courseCohortId = computed(() => this.route.snapshot.queryParamMap.get('courseId'));

  private readonly crumbCourse = rxResource({
    params: () => this.courseCohortId() ?? undefined,
    stream: ({ params }) =>
      this.courses.getCohortById(params).pipe(catchError(() => of(undefined))),
  });

  readonly parentCrumb = computed<ParentCrumb>(() => {
    const courseId = this.courseCohortId();
    if (courseId) {
      const course = this.crumbCourse.hasValue() ? this.crumbCourse.value() : undefined;
      const courseLabel = course ? cohortDisplayName(course) : null;
      const crumbs: PageCrumb[] = [
        { label: this.i18n.t('navbar.items.courses'), path: '/courses' },
      ];
      if (courseLabel) {
        crumbs.push({
          label: courseLabel,
          path: `/courses/${encodeURIComponent(courseId)}/general`,
        });
      }
      return crumbs;
    }
    return null;
  });

  /** The newest event of the game, as text for the live region. */
  readonly announcement = computed(() => {
    this.i18n.lang();
    const latest = this.store.events()[0];
    return latest ? this.i18n.t(latest.messageKey, latest.params) : '';
  });

  constructor() {
    this.breadcrumbs.bindParentCrumb(() => this.parentCrumb());
    effect(() => {
      const id = this.challengeId();
      untracked(() => this.store.open(id));
    });
  }

  /** Arrow keys move the player, except while typing or while a popup is open. */
  onKeydown(event: KeyboardEvent): void {
    const direction = KEY_DIRECTIONS[event.key];
    if (!direction || event.defaultPrevented) return;
    if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
    if (isTypingTarget(event.target)) return;
    if (this.store.phase() !== 'ready' || this.store.overlayOpen()) return;
    event.preventDefault();
    this.store.move(direction);
  }

  /** A direction of the touch pad moves the player, like the arrow keys, unless a popup is open. */
  move(direction: SokobanDirection): void {
    if (this.store.phase() !== 'ready' || this.store.overlayOpen()) return;
    this.store.move(direction);
  }

  onResetOpenChange(open: boolean): void {
    if (!open) this.store.cancelReset();
  }
}
