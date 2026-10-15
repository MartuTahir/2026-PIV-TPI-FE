import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';

import {
  GenericButton,
  GenericIcon,
  GenericPopover,
  GenericStatusIcon,
  GenericTitle,
  PopoverPlacement,
} from '@2026-p4-fe/ui';

import { AuthService } from '../../auth/auth.service';
import { TPipe } from '../../i18n';
import { HELP_MASCOT_SOURCE, HelpAudience, HelpTopic } from './help-hint.models';

/**
 * Info button next to a concept that opens a short help, step by step.
 *
 * Built only from the library: `GenericPopover` (placement, focus, `Esc`, outside click),
 * `GenericStatusIcon` (the "i"), `GenericButton` and `GenericTitle`. The topic comes from the
 * feature (`help-topics.ts`) and every text goes through the translation dictionaries.
 *
 * Keyboard: `Enter` or `→` goes forward, `←` goes back, `Esc` closes and the focus returns to
 * the button. Only the student gets a mascot, and only when a source provides one.
 */
@Component({
  selector: 'app-help-hint',
  standalone: true,
  imports: [GenericButton, GenericIcon, GenericPopover, GenericStatusIcon, GenericTitle, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './help-hint.component.html',
  styleUrl: './help-hint.component.css',
  host: { '(document:keydown)': 'onDocumentKeydown($event)' },
})
export class HelpHintComponent {
  private readonly auth = inject(AuthService);
  private readonly mascotSource = inject(HELP_MASCOT_SOURCE);
  private readonly root = viewChild<ElementRef<HTMLElement>>('root');

  /** What to explain. */
  readonly topic = input.required<HelpTopic>();

  /** Side of the button where the pop opens (it flips by itself when there is no room). */
  readonly placement = input<PopoverPlacement>('right');

  protected readonly open = signal(false);
  protected readonly index = signal(0);

  private readonly role = computed<string | null>(() => this.auth.currentUser()?.role ?? null);

  /** The audience filter: without `audience` everyone sees the help. */
  protected readonly visible = computed(() => {
    const audience = this.topic().audience;
    if (!audience) return true;
    const role = this.role();
    return role !== null && audience.includes(role as HelpAudience);
  });

  /** Only students see the mascot, and only when the source has one. */
  protected readonly mascot = computed(() =>
    this.role() === 'student' ? this.mascotSource.mascot() : null,
  );

  protected readonly stepKeys = computed(() => this.topic().stepKeys);
  protected readonly total = computed(() => this.stepKeys().length);
  protected readonly stepKey = computed(() => this.stepKeys()[this.index()]);
  protected readonly isFirst = computed(() => this.index() === 0);
  protected readonly isLast = computed(() => this.index() === this.total() - 1);

  /** Forward; on the last step it closes ("Entendido"). */
  protected next(): void {
    if (this.isLast()) {
      this.open.set(false);
      return;
    }
    this.index.update(value => value + 1);
  }

  /** Back, never past the first step. */
  protected previous(): void {
    if (!this.isFirst()) this.index.update(value => value - 1);
  }

  /** Always starts from the first step the next time it opens. */
  protected onClosed(): void {
    this.index.set(0);
  }

  protected close(): void {
    this.open.set(false);
  }

  /**
   * The panel lives in the overlay (outside this component's DOM), so the keys are read from the
   * document and only count when the event comes from inside this hint's own panel.
   */
  protected onDocumentKeydown(event: KeyboardEvent): void {
    if (!this.open() || event.defaultPrevented || event.isComposing) return;
    const panel = this.root()?.nativeElement.closest<HTMLElement>('[role="dialog"]');
    const target = event.target as HTMLElement | null;
    if (!panel || !target || !panel.contains(target)) return;

    // A focused control (a button, a link) handles Enter by itself: do not do it twice.
    const onControl = target.closest('button, a, input, select, textarea') !== null;
    if (event.key === 'Enter' && !onControl) {
      event.preventDefault();
      this.next();
    } else if (event.key === 'ArrowRight' && !this.isLast()) {
      event.preventDefault();
      this.next();
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      this.previous();
    }
  }
}
