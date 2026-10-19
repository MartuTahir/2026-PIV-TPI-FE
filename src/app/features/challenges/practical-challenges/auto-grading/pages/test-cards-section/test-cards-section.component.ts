import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  Injector,
  afterNextRender,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';

import {
  GenericButton,
  GenericCallout,
  GenericDropdown,
  GenericMenuItem,
  GenericText,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { I18nPort } from '../../../../../../core/i18n';
import { TPipe } from '../../../../../../core/i18n/t.pipe';
import { WorkspaceFileDto } from '../../../data-access/practical-challenges.models';
import { AutoGradingStore } from '../../data-access/auto-grading.store';
import { MAX_TEST_CARDS, TestCardMove } from '../../data-access/cards/cards.store-slice';
import { testTreeFromFiles } from '../../data-access/test-tree/test-tree-from-files';
import { TestTreeStatus } from '../../data-access/test-tree/test-tree.models';
import { TestCardComponent } from '../../ui/test-card/test-card.component';
import { TestTotalsComponent } from '../../ui/test-totals/test-totals.component';

let nextSectionId = 0;

/**
 * Container of the "2. Pruebas" section of the auto-grading page (HU-8.3-T5 to T7). It reads the
 * cards from `AutoGradingStore`, derives the test tree from the template files, and turns the card events into
 * store calls, announcing moves and keeping the keyboard focus on the moved card. When the suites of
 * `grading.yml` cannot be cards (HU-8.3-T13) it shows a warning and offers no editing.
 */
@Component({
  selector: 'app-test-cards-section',
  standalone: true,
  imports: [
    GenericButton,
    GenericCallout,
    GenericDropdown,
    GenericText,
    GenericTitle,
    TestCardComponent,
    TestTotalsComponent,
    TPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './test-cards-section.component.html',
  styleUrl: './test-cards-section.component.css',
})
export class TestCardsSectionComponent {
  readonly store = inject(AutoGradingStore);
  private readonly i18n = inject(I18nPort);
  private readonly document = inject(DOCUMENT);
  private readonly injector = inject(Injector);

  /** Id of the section title, unique per instance; focused after a card is removed. */
  readonly titleId = `test-cards-section-${nextSectionId++}-title`;

  /** Working copy of the template files; its private tests provide the classes and methods. */
  readonly testFiles = input<readonly WorkspaceFileDto[]>([]);

  /**
   * Last move, read by the polite live region of the section. Each move gets a new id, so its node
   * is replaced and announced even when the text repeats the previous one.
   */
  readonly moveAnnouncement = signal<readonly { id: number; text: string }[]>([]);

  readonly treeClasses = computed(() => testTreeFromFiles(this.testFiles()));

  readonly treeStatus = computed<TestTreeStatus>(() =>
    this.treeClasses().length > 0 ? 'tree' : 'manual',
  );

  private readonly cardTypes = computed(() => this.store.selectedProfile()?.cardTypes ?? []);

  readonly typeLabels = computed(
    () => new Map(this.cardTypes().map(cardType => [cardType.id, cardType.label])),
  );

  readonly addItems = computed<GenericMenuItem[]>(() =>
    this.cardTypes().map(cardType => ({ id: cardType.id, label: cardType.label })),
  );

  /** Why a card cannot be added, or an empty string when it can. */
  readonly addDisabledReason = computed(() => {
    this.i18n.lang();
    if (this.store.cards().length >= MAX_TEST_CARDS) {
      return this.i18n.t('autoGrading.cards.addMaxReached');
    }
    return this.cardTypes().length === 0 ? this.i18n.t('autoGrading.cards.addNeedsProfile') : '';
  });

  /**
   * Appends a card of the picked type, named after the new card count.
   * @param item picked card type
   */
  onAdd(item: GenericMenuItem): void {
    const name = this.i18n.t('autoGrading.cards.defaultName', {
      n: this.store.cards().length + 1,
    });
    this.store.addCard(item.id, name);
  }

  /**
   * Inserts a copy of the card right after it.
   * @param uid card to copy
   */
  onDuplicate(uid: string): void {
    this.store.duplicateCard(uid, this.i18n.t('autoGrading.cards.copySuffix'));
  }

  /**
   * Removes the card and moves the focus to the section heading, so it is not lost.
   * @param uid card to remove
   */
  onRemove(uid: string): void {
    this.store.removeCard(uid);
    this.focusAfterRender(() => this.document.getElementById(this.titleId));
  }

  /**
   * Moves the card, announces its new position and keeps the focus on its move buttons.
   * @param uid card to move
   * @param direction where it moves
   * @param position its 1-based position before moving
   */
  onMove(uid: string, direction: TestCardMove, position: number): void {
    const total = this.store.cards().length;
    const target = direction === 'up' ? position - 1 : position + 1;
    if (target < 1 || target > total) {
      return;
    }
    this.store.moveCard(uid, direction);
    const text = this.i18n.t('autoGrading.cards.moved', { n: position, m: target, total });
    this.moveAnnouncement.update(previous => [{ id: (previous[0]?.id ?? 0) + 1, text }]);
    this.focusAfterRender(() => {
      const other = direction === 'up' ? 'down' : 'up';
      const same = this.document.getElementById(`test-card-${uid}-move-${direction}`);
      return same instanceof HTMLButtonElement && !same.disabled
        ? same
        : this.document.getElementById(`test-card-${uid}-move-${other}`);
    });
  }

  /**
   * Overwrites the points of every card with the even split.
   * @param points points of each card in order
   */
  onSplit(points: readonly number[]): void {
    this.store.setPoints(points);
  }

  private focusAfterRender(target: () => HTMLElement | null): void {
    afterNextRender(() => target()?.focus(), { injector: this.injector });
  }
}
