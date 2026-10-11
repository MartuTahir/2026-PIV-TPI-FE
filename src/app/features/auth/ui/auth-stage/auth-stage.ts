import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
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
import { AuthMascot, AuthMascotMood } from '../auth-mascot/auth-mascot';
import { AuthStageController } from './auth-stage.controller';

/**
 * Shared stage of the login steps (`/login`, `/verify-code`): theme and appearance
 * switches, the mascot and the card the active step renders into. It stays mounted
 * between steps, so the card can spin from one step to the next with the mascot on it.
 */
@Component({
  selector: 'app-auth-stage',
  standalone: true,
  imports: [RouterOutlet, GenericSegmented, AuthMascot, TPipe],
  providers: [AuthStageController],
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

  private readonly mascot = viewChild(AuthMascot);
  private readonly card = viewChild.required<ElementRef<HTMLElement>>('card');

  /** True while a password field (with its value hidden) has the focus. */
  private readonly passwordFocused = signal(false);

  protected readonly theme = this.themeService.theme;
  protected readonly appearance = this.appearanceService.appearance;

  protected readonly mood = computed<AuthMascotMood>(() => {
    const reaction = this.controller.reaction();
    if (reaction !== 'none') return reaction;
    return this.passwordFocused() ? 'shy' : 'idle';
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
    if (!(field instanceof HTMLInputElement)) return;
    const isHiddenPassword = field.type === 'password';
    this.passwordFocused.set(isHiddenPassword);
    if (!isHiddenPassword) this.mascot()?.lookAtField(field);
  }

  protected onFocusOut(event: FocusEvent): void {
    if (event.target instanceof HTMLInputElement && event.target.type === 'password') {
      this.passwordFocused.set(false);
    }
  }

  protected onInput(event: Event): void {
    const field = event.target;
    if (field instanceof HTMLInputElement && field.type !== 'password') {
      this.mascot()?.lookAtField(field);
    }
  }

  private focusFirstField(): void {
    this.card()
      .nativeElement.querySelector<HTMLElement>('input:not([readonly]):not([disabled])')
      ?.focus({ preventScroll: true });
  }
}
