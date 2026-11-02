import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  linkedSignal,
  output,
} from '@angular/core';

import { GenericButton, GenericCallout, GenericDrawer, GenericInput } from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';
import { TPipe } from '../../../../core/i18n';
import type { GitCredentialGroup } from '../../data-access/git-credentials.models';

export type GroupFormMode = 'create' | 'rename';

/** Small drawer that creates a group or renames one; it never revokes credentials. */
@Component({
  selector: 'app-git-group-form-drawer',
  imports: [
    GenericButton,
    GenericCallout,
    GenericDrawer,
    GenericInput,
    OverlayFocusDirective,
    TPipe,
  ],
  templateUrl: './git-group-form-drawer.component.html',
  styleUrl: './git-group-form-drawer.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GitGroupFormDrawerComponent {
  readonly open = input(false);
  readonly mode = input<GroupFormMode>('create');
  readonly group = input<GitCredentialGroup | null>(null);
  readonly busy = input(false);
  readonly error = input<string | null>(null);

  readonly closed = output<void>();
  readonly submitRequested = output<string>();

  readonly name = linkedSignal(() => this.group()?.name ?? '');
  readonly title = computed(() =>
    this.mode() === 'rename'
      ? 'profile.gitCredentials.groups.renameTitle'
      : 'profile.gitCredentials.groups.createTitle',
  );
  readonly submitLabel = computed(() =>
    this.mode() === 'rename'
      ? 'profile.gitCredentials.groups.form.save'
      : 'profile.gitCredentials.groups.form.create',
  );
  readonly valid = computed(() => {
    const value = this.name().trim();
    return value.length > 0 && value.length <= 80 && !this.busy();
  });

  setName(value: string): void {
    this.name.set(value);
  }

  onSubmit(event: Event): void {
    event.preventDefault();
    if (!this.valid()) {
      return;
    }
    this.submitRequested.emit(this.name().trim());
  }

  onOpenChange(open: boolean): void {
    if (!open) {
      this.closed.emit();
    }
  }
}
