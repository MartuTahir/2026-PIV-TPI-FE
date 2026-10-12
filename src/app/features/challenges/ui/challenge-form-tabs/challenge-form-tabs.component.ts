import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';

import { GenericTabItem, GenericTabs } from '@2026-p4-fe/ui';

import { I18nPort } from '../../../../core/i18n';
import {
  CHALLENGE_FORM_SECTIONS,
  CHALLENGE_SETTINGS_SECTIONS,
} from '../../types/challenge-form-sections';

/**
 * Tab strip shared by the challenge creation and edition pages.
 * Every tab maps to one panel of the routed form, so both pages stay identical.
 */
@Component({
  selector: 'app-challenge-form-tabs',
  imports: [GenericTabs],
  template: `
    <generic-tabs
      idPrefix="challenge-form"
      [tabs]="tabs()"
      [activeId]="activeId()"
      (activeIdChange)="activeIdChange.emit($event)"
    />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChallengeFormTabsComponent {
  private readonly i18n = inject(I18nPort);

  readonly activeId = input.required<string>();
  readonly disabled = input(false);
  /** Keeps the settings tabs visible but unselectable until advanced mode is on. */
  readonly settingsLocked = input(false);
  /** Adds the publication panel, only present while the challenge is still a draft. */
  readonly showPublish = input(false);
  readonly activeIdChange = output<string>();

  readonly tabs = computed<GenericTabItem[]>(() => {
    this.i18n.lang();
    const tabs: (GenericTabItem & { locked?: boolean })[] = [
      ...CHALLENGE_FORM_SECTIONS.map(section => ({
        id: section.id,
        label: this.i18n.t(section.labelKey),
      })),
      ...CHALLENGE_SETTINGS_SECTIONS.map(id => ({
        id,
        label: this.i18n.t(`challengeSettings.${id}.title`),
        locked: this.settingsLocked(),
      })),
    ];
    if (this.showPublish()) {
      tabs.push({ id: 'publish', label: this.i18n.t('challengeForm.publishTab') });
    }
    return tabs.map(({ locked, ...tab }) => ({ ...tab, disabled: this.disabled() || !!locked }));
  });
}
