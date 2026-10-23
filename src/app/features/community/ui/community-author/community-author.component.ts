import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';

import { GenericAvatar, GenericText } from '@2026-p4-fe/ui';

import { I18nPort } from '../../../../core/i18n';

const IDENTIFIER_NAME = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/iu;

/** Shows a person's public name without exposing their internal user identifier. */
@Component({
  selector: 'app-community-author',
  imports: [GenericAvatar, GenericText],
  templateUrl: './community-author.component.html',
  styleUrl: './community-author.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CommunityAuthorComponent {
  private readonly unknownName = inject(I18nPort).translate('community.author.unknown');

  readonly name = input<string | null | undefined>(undefined);
  readonly avatarUrl = input<string | null | undefined>(undefined);
  readonly showAvatar = input(false);
  readonly displayName = computed(() => {
    const name = this.name()?.trim();
    return name && !IDENTIFIER_NAME.test(name) ? name : this.unknownName();
  });
}
