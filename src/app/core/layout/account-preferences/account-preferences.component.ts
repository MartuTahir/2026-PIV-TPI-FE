import { ChangeDetectionStrategy, Component, computed, inject, output } from '@angular/core';
import { RouterLink } from '@angular/router';

import {
  AppearanceName,
  AppearanceService,
  GenericSegmented,
  GenericSegmentedOption,
  GenericSwitch,
} from '@2026-p4-fe/ui';

import { DyslexiaModeService } from '../../a11y/dyslexia-mode.service';
import { VisionService } from '../../a11y/vision.service';
import { I18nPort, TPipe } from '../../i18n';
import { LanguageSwitcherComponent } from '../language-switcher/language-switcher.component';

/** Preferences block of the account menu: appearance, color blind and dyslexia modes, language and the palette link. */
@Component({
  selector: 'app-account-preferences',
  standalone: true,
  imports: [RouterLink, GenericSegmented, GenericSwitch, LanguageSwitcherComponent, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './account-preferences.component.html',
  styleUrl: './account-preferences.component.css',
})
export class AccountPreferencesComponent {
  private readonly appearanceService = inject(AppearanceService);
  private readonly visionService = inject(VisionService);
  private readonly dyslexiaMode = inject(DyslexiaModeService);
  private readonly i18n = inject(I18nPort);

  /** The palette link was followed, so the menu that holds this block can close. */
  readonly navigated = output<void>();

  protected readonly appearance = this.appearanceService.appearance;
  protected readonly colorblind = computed(() => this.visionService.mode() === 'colorblind');
  protected readonly dyslexia = this.dyslexiaMode.enabled;

  protected readonly appearanceOptions = computed<GenericSegmentedOption[]>(() => {
    this.i18n.lang();
    return [
      { value: 'arcade', label: this.i18n.t('auth.stage.arcade') },
      { value: 'sober', label: this.i18n.t('navbar.account.sober') },
    ];
  });

  protected setAppearance(appearance: string): void {
    this.appearanceService.set(appearance as AppearanceName);
  }

  protected setColorblind(enabled: boolean): void {
    this.visionService.set(enabled ? 'colorblind' : 'default');
  }

  protected setDyslexia(enabled: boolean): void {
    this.dyslexiaMode.set(enabled);
  }
}
