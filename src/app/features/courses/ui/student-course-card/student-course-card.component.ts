import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterRenderEffect,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';

import {
  GenericBadge,
  GenericButton,
  GenericButtonStyle,
  GenericIcon,
  GenericInsigniaIcon,
  GenericPopover,
  ViewMode,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { VisionColorPipe } from '../../../../core/a11y/vision-color.pipe';
import { StudentCourse } from '../../data-access/student-courses.models';
import { StudentCourseHudComponent } from '../student-course-hud/student-course-hud.component';

export type StudentCourseCardView = ViewMode | 'summary';

/**
 * Student course card of "Mis Cursos".
 *
 * Displays visible course information for the student:
 * - Course title, description, modality, and period
 * - Gamification stats HUD (lives, coins, XP and level)
 * - Action buttons to enter / continue the course and open Adventure Mode
 *
 * Framed like the teacher's course cards: the kit's `tpi-card tpi-studs` classes carry the
 * look (studs and hard shadow only in arcade), the same square layout serves both
 * appearances and the cohort color is only an accent, never a fill.
 */
@Component({
  selector: 'app-student-course-card',
  standalone: true,
  imports: [
    GenericBadge,
    GenericButton,
    GenericButtonStyle,
    GenericIcon,
    GenericInsigniaIcon,
    RouterLink,
    GenericPopover,
    StudentCourseHudComponent,
    TPipe,
    VisionColorPipe,
  ],
  templateUrl: './student-course-card.component.html',
  styleUrl: './student-course-card.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StudentCourseCardComponent {
  readonly course = input.required<StudentCourse>();
  readonly view = input<StudentCourseCardView>('cards');
  readonly enterLabel = input.required<string>();
  readonly opensAdventure = input(false);
  readonly opened = output<string>();
  readonly chatOpened = output<string>();
  /** The student opens this course in Adventure Mode (the 3D roadmap). */
  readonly openRoadmap = output<string>();

  protected readonly isTruncated = signal(false);
  protected readonly popoverOpen = signal(false);
  private readonly isHovered = signal(false);
  private readonly isKeyboardFocused = signal(false);

  private readonly slotEl = viewChild<ElementRef<HTMLElement>>('slotEl');
  private readonly descEl = viewChild<ElementRef<HTMLElement>>('descEl');

  private readonly i18n = inject(I18nPort);
  private readonly document = inject(DOCUMENT);

  constructor() {
    effect(onCleanup => {
      const slot = this.slotEl()?.nativeElement;
      if (!slot || typeof ResizeObserver === 'undefined') {
        return;
      }
      const observer = new ResizeObserver(() => this.measureClamp());
      observer.observe(slot);
      onCleanup(() => observer.disconnect());
    });

    afterRenderEffect(() => {
      this.measureClamp();
    });
  }

  private measureClamp(): void {
    const el = this.descEl()?.nativeElement;
    if (!el || !this.course().description) {
      this.isTruncated.set(false);
      return;
    }
    this.isTruncated.set(el.scrollHeight - el.clientHeight > 1);
  }

  protected onOpenChange(next: boolean): void {
    this.popoverOpen.set(next);
    if (!next) {
      this.isHovered.set(false);
      this.isKeyboardFocused.set(false);
    }
  }

  protected onTriggerMouseEnter(): void {
    if (this.isTruncated()) {
      this.isHovered.set(true);
      this.popoverOpen.set(true);
    }
  }

  protected onTriggerMouseLeave(): void {
    this.isHovered.set(false);
    if (!this.isKeyboardFocused()) {
      this.popoverOpen.set(false);
      queueMicrotask(() => {
        if (!this.isKeyboardFocused()) {
          const active = this.document.activeElement as HTMLElement | null;
          if (active?.closest('.tpi-popover-trigger')) {
            active.blur();
          }
        }
      });
    }
  }

  protected onPanelMouseEnter(): void {
    this.isHovered.set(true);
  }

  protected onPanelMouseLeave(): void {
    this.onTriggerMouseLeave();
  }

  protected onTriggerFocusIn(): void {
    if (this.isTruncated()) {
      this.isKeyboardFocused.set(true);
      this.popoverOpen.set(true);
    }
  }

  protected onTriggerFocusOut(): void {
    this.isKeyboardFocused.set(false);
    if (!this.isHovered()) {
      this.popoverOpen.set(false);
    }
  }

  protected onPopoverClosed(): void {
    this.isKeyboardFocused.set(false);
    this.isHovered.set(false);
    this.popoverOpen.set(false);
  }

  /** The whole card opens the chosen mode, except clicks on its own controls. */
  protected onCardClick(event: MouseEvent): void {
    const target = event.target as Element | null;
    if (target?.closest('a, button, generic-button, input, select, textarea, [role="dialog"]')) {
      return;
    }
    this.openChosenMode();
  }

  protected onCardEnter(event: Event): void {
    const target = event.target as Element | null;
    if (target?.closest('a, button, generic-button, input, select, textarea, [role="dialog"]')) {
      return;
    }
    event.preventDefault();
    this.openChosenMode();
  }

  private openChosenMode(): void {
    const id = this.course().id;
    if (this.opensAdventure()) {
      this.openRoadmap.emit(id);
    } else {
      this.opened.emit(id);
    }
  }

  protected readonly modalityLabel = computed(() => {
    this.i18n.lang();
    const mod = (this.course().modality ?? '').toUpperCase();
    if (mod === 'VIRTUAL') return this.i18n.t('courses.modality.VIRTUAL');
    if (mod === 'PRESENTIAL' || mod === 'PRESENCIAL')
      return this.i18n.t('courses.modality.PRESENTIAL');
    if (mod === 'HYBRID' || mod === 'HIBRIDA') return this.i18n.t('courses.modality.HYBRID');
    return this.course().modality ?? '';
  });
}
