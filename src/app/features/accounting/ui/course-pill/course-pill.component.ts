import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';

import { GenericButtonStyle, GenericPopover } from '@2026-p4-fe/ui';
import type { GenericMenuItem } from '@2026-p4-fe/ui';

import { RegionalFormatService } from '../../../../core/format';
import { I18nPort, TPipe } from '../../../../core/i18n';
import type { SwitchableCourse } from '../../../../shared/ui/course-switcher/course-switcher.component';

/** Radius of the ring of the level, in the 28.08px box of the design. */
const RING_RADIUS = 10.92;
const RING_LENGTH = 2 * Math.PI * RING_RADIUS;

/**
 * Pill of the course of the student backpack screen (Figma "Pastilla del curso"): the ring with the
 * level, the name of the course, the lives, the coins and an arrow that opens the other courses.
 * With no other course it is the same pill without the arrow, as plain information. It takes the
 * list of courses of the course switcher, so the page picks one the same way.
 */
@Component({
  selector: 'app-course-pill',
  imports: [GenericButtonStyle, GenericPopover, NgTemplateOutlet, TPipe],
  templateUrl: './course-pill.component.html',
  styleUrl: './course-pill.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CoursePillComponent {
  private readonly i18n = inject(I18nPort);
  private readonly format = inject(RegionalFormatService);

  /** Every course of the student, the current one included. */
  readonly courses = input.required<readonly SwitchableCourse[]>();
  readonly courseId = input.required<string>();
  readonly currentName = input.required<string>();
  /** Level of the student in the course; `null` when Roadmap did not answer. */
  readonly level = input<number | null>(null);
  /** How far the student is in the level, from 0 to 1: the arc of the ring. */
  readonly progress = input(0);
  readonly lives = input.required<number>();
  readonly coins = input.required<number>();

  /** Id of the course the student picked; never the current one. */
  readonly courseChange = output<string>();

  protected readonly open = signal(false);
  protected readonly ringLength = RING_LENGTH;
  protected readonly ringRadius = RING_RADIUS;

  /** The other courses, as the menu lists them. */
  protected readonly others = computed((): GenericMenuItem[] =>
    this.courses()
      .filter(course => course.id !== this.courseId())
      .map(course => ({ id: course.id, label: course.name })),
  );

  /** Length of the painted arc of the ring. */
  protected readonly arc = computed(() => {
    const done = Math.min(1, Math.max(0, this.progress()));
    return `${(done * RING_LENGTH).toFixed(2)} ${RING_LENGTH.toFixed(2)}`;
  });

  /** Coins as the design shows them, short when they are many: `1 M`, `12,5 mil`. */
  protected readonly coinsText = computed(() =>
    new Intl.NumberFormat(this.format.numberLocale(), {
      notation: 'compact',
      maximumFractionDigits: 1,
    }).format(this.coins()),
  );

  /** What a screen reader hears of the whole pill: the course and what the student has in it. */
  protected readonly summary = computed(() => {
    this.i18n.lang();
    const level = this.level();
    return this.i18n.t(
      level === null ? 'accounting.coursePill.summaryNoLevel' : 'accounting.coursePill.summary',
      {
        name: this.currentName(),
        level: level ?? 0,
        lives: this.lives(),
        coins: this.format.number(this.coins()),
      },
    );
  });

  protected pick(id: string): void {
    this.open.set(false);
    this.courseChange.emit(id);
  }
}
