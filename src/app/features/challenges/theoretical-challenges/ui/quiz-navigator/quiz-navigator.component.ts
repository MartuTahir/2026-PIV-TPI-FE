import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';

import { GenericBadge, GenericCard } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../../core/i18n';
import { QuizNavigatorItem } from './quiz-navigator.models';

/**
 * Compact navigation sidebar / index that presents questions being composed,
 * showing their draft/complete status, points, and allowing direct navigation.
 * Presentational: receives question states and emits the target question index.
 */
@Component({
  selector: 'app-quiz-navigator',
  imports: [GenericBadge, GenericCard, TPipe],
  templateUrl: './quiz-navigator.component.html',
  styleUrl: './quiz-navigator.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class QuizNavigatorComponent {
  readonly items = input.required<QuizNavigatorItem[]>();
  readonly activeIndex = input<number | null>(null);

  readonly selectQuestion = output<number>();

  readonly filterIncompleteOnly = signal(false);

  readonly completeCount = computed(() => this.items().filter(item => item.isComplete).length);
  readonly incompleteCount = computed(() => this.items().filter(item => !item.isComplete).length);

  readonly visibleItems = computed(() => {
    const all = this.items();
    if (this.filterIncompleteOnly()) {
      return all.filter(item => !item.isComplete);
    }
    return all;
  });

  toggleFilter(): void {
    this.filterIncompleteOnly.update(current => !current);
  }

  onSelect(index: number): void {
    this.selectQuestion.emit(index);
  }
}
