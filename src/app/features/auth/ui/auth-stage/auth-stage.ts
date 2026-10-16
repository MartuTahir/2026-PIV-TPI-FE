import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';

import {
  AppearanceName,
  AppearanceService,
  GenericSegmented,
  GenericSegmentedOption,
  ThemeName,
  ThemeService,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { MascotComponent, MascotMood } from '../../../../core/ui/mascot/mascot.component';
import { AuthStageController } from './auth-stage.controller';

/**
 * Shared stage of the login steps (`/login`, `/verify-code`): theme and appearance
 * switches, the mascot and the card the active step renders into. It stays mounted
 * between steps, so the card can spin from one step to the next with the mascot on it.
 */
@Component({
  selector: 'app-auth-stage',
  standalone: true,
  imports: [RouterOutlet, GenericSegmented, MascotComponent, TPipe],
  providers: [AuthStageController],
  host: { '(mousedown)': 'onMouseDown($event)', '(click)': 'onClick($event)' },
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './auth-stage.html',
  styleUrl: './auth-stage.css',
})
export class AuthStage {
  protected readonly controller = inject(AuthStageController);
  private readonly themeService = inject(ThemeService);
  private readonly appearanceService = inject(AppearanceService);
  private readonly i18n = inject(I18nPort);

  private readonly router = inject(Router);
  private readonly url = toSignal(
    this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
      map(event => event.urlAfterRedirects),
    ),
    { initialValue: this.router.url },
  );
  /** Login steps keep the mascot. The staff invitation uses the same card without it. */
  protected readonly showMascot = computed(
    () => !this.url().split(/[?#]/)[0].endsWith('/staff-invitation'),
  );

  private readonly mascot = viewChild(MascotComponent);
  private readonly card = viewChild.required<ElementRef<HTMLElement>>('card');

  /** True while a revealed password (or its show/hide button) has the focus. */
  private readonly coveringEyes = signal(false);
  private readonly injector = inject(Injector);

  protected readonly theme = this.themeService.theme;
  protected readonly appearance = this.appearanceService.appearance;

  protected readonly mood = computed<MascotMood>(() => {
    const reaction = this.controller.reaction();
    if (reaction !== 'none') return reaction;
    return this.coveringEyes() ? 'shy' : 'idle';
  });

  protected readonly themeOptions = computed<GenericSegmentedOption[]>(() => {
    this.i18n.lang();
    return [
      { value: 'dark', label: this.i18n.t('auth.stage.dark') },
      { value: 'light', label: this.i18n.t('auth.stage.light') },
    ];
  });

  protected readonly appearanceOptions = computed<GenericSegmentedOption[]>(() => {
    this.i18n.lang();
    return [
      { value: 'arcade', label: this.i18n.t('auth.stage.arcade') },
      { value: 'sober', label: this.i18n.t('auth.stage.fabio') },
    ];
  });

  constructor() {
    // The spin blurs the focused field; once it ends, focus the first field of the new step.
    let wasSpinning = false;
    effect(() => {
      const spinning = this.controller.spinning();
      if (wasSpinning && !spinning) untracked(() => this.focusFirstField());
      wasSpinning = spinning;
    });
  }

  protected setTheme(theme: string): void {
    this.themeService.set(theme as ThemeName);
  }

  protected setAppearance(appearance: string): void {
    this.appearanceService.set(appearance as AppearanceName);
  }

  protected onFocusIn(event: FocusEvent): void {
    const field = event.target;
    this.syncCover(field);
    if (!(field instanceof HTMLInputElement) || isPasswordField(field)) return;
    this.mascot()?.lookAtField(field);
  }

  protected onFocusOut(event: FocusEvent): void {
    this.syncCover(event.relatedTarget);
  }

  protected onInput(event: Event): void {
    const field = event.target;
    if (field instanceof HTMLInputElement && !isPasswordField(field)) {
      this.mascot()?.lookAtField(field);
    }
  }

  /** The show/hide button must not take the focus away from the field on mouse down. */
  protected onMouseDown(event: MouseEvent): void {
    if (event.target instanceof Element && revealToggle(event.target)) event.preventDefault();
  }

  /** The toggle flips the field's type on the next render; read the result then. */
  protected onClick(event: MouseEvent): void {
    if (!(event.target instanceof Element) || !revealToggle(event.target)) return;
    afterNextRender(() => this.syncCover(document.activeElement), { injector: this.injector });
  }

  /** The mascot covers its eyes only while a revealed password holds the focus. */
  private syncCover(focused: EventTarget | null): void {
    this.coveringEyes.set(focused instanceof Element && isRevealedPasswordFocus(focused));
  }

  private focusFirstField(): void {
    this.card()
      .nativeElement.querySelector<HTMLElement>('input:not([readonly]):not([disabled])')
      ?.focus({ preventScroll: true });
  }
}

/** The show/hide button of a revealable `generic-input`, or null. */
function revealToggle(element: Element): HTMLButtonElement | null {
  const button = element.closest<HTMLButtonElement>('button[aria-pressed]');
  return button?.closest('generic-input') ? button : null;
}

/** A password field, whether its value is hidden or revealed. */
function isPasswordField(input: HTMLInputElement): boolean {
  return (
    input.type === 'password' ||
    !!input.closest('generic-input')?.querySelector('button[aria-pressed]')
  );
}

/** True for the input or the toggle button of a revealable field whose value is showing. */
function isRevealedPasswordFocus(element: Element): boolean {
  const toggle = revealToggle(element);
  if (toggle) return toggle.getAttribute('aria-pressed') === 'true';
  if (!(element instanceof HTMLInputElement) || !isPasswordField(element)) return false;
  return element.type === 'text';
}
