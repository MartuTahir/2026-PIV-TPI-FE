import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  linkedSignal,
  output,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';

import { GenericButton, GenericCallout, GenericDrawer, GenericInput } from '@2026-p4-fe/ui';

import { LocalDateTimePipe } from '../../../../core/format';
import { TPipe } from '../../../../core/i18n';
import {
  GitCredential,
  GitCredentialGroup,
  GitCredentialMetadataPatch,
} from '../../data-access/git-credentials.models';
import { GitGroupPickerComponent, GROUP_PICKER_NONE } from './git-group-picker.component';

/**
 * Detail of one credential as a form: name and group are editable, every other field is shown
 * disabled. Its history lives in the History tab (`viewHistory`).
 */
@Component({
  selector: 'app-git-credential-detail-drawer',
  imports: [
    GenericButton,
    GenericCallout,
    GenericDrawer,
    GenericInput,
    GitGroupPickerComponent,
    LocalDateTimePipe,
    RouterLink,
    TPipe,
  ],
  templateUrl: './git-credential-detail-drawer.component.html',
  styleUrl: './git-credential-detail-drawer.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GitCredentialDetailDrawerComponent {
  readonly open = input(false);
  readonly credential = input<GitCredential | null>(null);
  readonly canWrite = input(false);
  readonly busy = input(false);
  readonly saveError = input<string | null>(null);
  readonly saveNotice = input<string | null>(null);
  readonly challengeHref = input<string | null>(null);

  readonly groups = input<readonly GitCredentialGroup[]>([]);
  readonly groupsTotal = input(0);
  readonly groupsPage = input(0);
  readonly groupsPageSize = input(6);
  readonly groupsLoading = input(false);
  readonly groupsError = input<string | null>(null);

  readonly closed = output<void>();
  readonly saveChange = output<GitCredentialMetadataPatch>();
  readonly reduce = output<void>();
  readonly revoke = output<void>();
  readonly viewHistory = output<void>();
  readonly groupQueryChange = output<string>();
  readonly groupPageChange = output<number>();
  readonly retryGroups = output<void>();

  readonly editName = linkedSignal(() => this.credential()?.deviceLabel ?? '');
  readonly editGroup = linkedSignal(() => this.credential()?.group?.groupId ?? GROUP_PICKER_NONE);
  private readonly selectedGroup = signal<{
    readonly groupId: string;
    readonly name: string;
  } | null>(null);

  readonly statusKey = computed(() => {
    const status = this.credential()?.status;
    return status === 'ACTIVE'
      ? 'active'
      : status === 'EXPIRED'
        ? 'expired'
        : status === 'REVOKED'
          ? 'revoked'
          : 'unknown';
  });
  readonly modeKey = computed(() => {
    const mode = this.credential()?.accessMode;
    return mode === 'READ_ONLY' ? 'readOnly' : mode === 'READ_WRITE' ? 'readWrite' : 'unknown';
  });
  readonly canReduce = computed(
    () =>
      this.canWrite() &&
      this.credential()?.status === 'ACTIVE' &&
      this.credential()?.accessMode === 'READ_WRITE',
  );
  readonly canRevoke = computed(() => this.canWrite() && this.credential()?.status !== 'REVOKED');
  readonly dirty = computed(() => {
    const credential = this.credential();
    if (!credential) {
      return false;
    }
    const name = this.editName().trim();
    const groupId = this.editGroup() === GROUP_PICKER_NONE ? null : this.editGroup();
    return (
      (name.length > 0 && name !== credential.deviceLabel) ||
      groupId !== (credential.group?.groupId ?? null)
    );
  });
  readonly nameError = computed(() => {
    const name = this.editName().trim();
    return name.length === 0 || name.length > 255;
  });
  readonly selectedGroupName = computed(() => {
    const selectedGroupId = this.editGroup();
    if (selectedGroupId === GROUP_PICKER_NONE) {
      return null;
    }
    const selectedGroup = this.groups().find(candidate => candidate.groupId === selectedGroupId);
    if (selectedGroup) {
      return selectedGroup.name;
    }
    const rememberedGroup = this.selectedGroup();
    if (rememberedGroup?.groupId === selectedGroupId) {
      return rememberedGroup.name;
    }
    const originalGroup = this.credential()?.group;
    return originalGroup?.groupId === selectedGroupId ? originalGroup.name : null;
  });

  setEditName(value: string): void {
    this.editName.set(value);
  }

  setEditGroup(value: string): void {
    this.editGroup.set(value);
    const group = this.groups().find(candidate => candidate.groupId === value);
    const originalGroup = this.credential()?.group;
    this.selectedGroup.set(group ?? (originalGroup?.groupId === value ? originalGroup : null));
  }

  save(): void {
    const credential = this.credential();
    if (!credential || this.busy() || !this.dirty() || this.nameError()) {
      return;
    }
    const name = this.editName().trim();
    const groupId = this.editGroup() === GROUP_PICKER_NONE ? null : this.editGroup();
    const patch: GitCredentialMetadataPatch = {
      ...(name !== credential.deviceLabel ? { deviceLabel: name } : {}),
      ...(groupId !== (credential.group?.groupId ?? null) ? { groupId } : {}),
    };
    this.saveChange.emit(patch);
  }

  onOpenChange(open: boolean): void {
    if (!open) {
      this.closed.emit();
    }
  }
}
