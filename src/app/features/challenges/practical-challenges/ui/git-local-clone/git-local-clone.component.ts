import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericDisclosure,
  GenericDrawer,
  GenericInput,
  GenericSelect,
  GenericSelectOption,
  GenericTabItem,
  GenericTabs,
} from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../../core/a11y/overlay-focus.directive';
import { LocalDateTimePipe } from '../../../../../core/format';
import { I18nPort, TPipe } from '../../../../../core/i18n';
import {
  commandForPlatform,
  type TeacherGitAuthorization,
  type TeacherGitCommandPlatform,
} from '../../data-access/teacher-git-authorization.models';

type CommandFormat = 'short' | 'long';
type CopyFeedback = 'success' | 'error' | null;
type AuthorizationStatus = 'active' | 'expired';

/**
 * Drawer that lets a teacher clone the challenge repository on their own computer.
 * It only presents the server-provided command: it never builds a URL or a script.
 */
@Component({
  selector: 'app-git-local-clone',
  imports: [
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericDisclosure,
    GenericDrawer,
    GenericInput,
    GenericSelect,
    GenericTabs,
    LocalDateTimePipe,
    OverlayFocusDirective,
    TPipe,
  ],
  templateUrl: './git-local-clone.component.html',
  styleUrl: './git-local-clone.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GitLocalCloneComponent {
  readonly open = input(false);
  readonly ready = input(false);
  readonly canWrite = input(false);
  readonly authorization = input<TeacherGitAuthorization | null>(null);
  readonly loading = input(false);
  readonly error = input<string | null>(null);

  readonly generate = output<string>();
  readonly closed = output<void>();
  readonly copied = output<string>();
  readonly retry = output<void>();

  private readonly i18n = inject(I18nPort);
  private readonly document = inject(DOCUMENT);

  readonly deviceLabel = signal('');
  readonly feedback = signal<CopyFeedback>(null);
  readonly platform = signal<TeacherGitCommandPlatform>('windows');
  readonly tab = signal<CommandFormat>('short');

  readonly options = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return [
      { value: 'windows', label: this.i18n.t('gitLocalClone.windows') },
      { value: 'bash', label: this.i18n.t('gitLocalClone.bash') },
    ];
  });

  readonly tabs = computed<GenericTabItem[]>(() => {
    this.i18n.lang();
    return [
      { id: 'short', label: this.i18n.t('gitLocalClone.tabs.short') },
      { id: 'long', label: this.i18n.t('gitLocalClone.tabs.long') },
    ];
  });

  /** The server only hands out a command once the environment is ready and writing is allowed. */
  readonly available = computed(() => this.ready() && this.canWrite());
  readonly canGenerate = computed(
    () => this.available() && !this.loading() && this.deviceLabel().trim().length > 0,
  );

  /** The command actually shown: the chosen platform and format, or `null` when there is none. */
  readonly command = computed(() => {
    const authorization = this.authorization();
    if (!authorization) {
      return null;
    }
    return commandForPlatform(authorization, this.platform(), this.tab() === 'short');
  });

  /** A malformed or missing expiry is shown as expired, so it never looks usable. */
  readonly authorizationStatus = computed<AuthorizationStatus>(() => {
    const expiresAt = this.authorization()?.expires_at;
    if (!expiresAt) {
      return 'expired';
    }
    const timestamp = Date.parse(expiresAt);
    return Number.isFinite(timestamp) && timestamp > Date.now() ? 'active' : 'expired';
  });

  readonly statusTone = computed<'success' | 'gold'>(() =>
    this.authorizationStatus() === 'active' ? 'success' : 'gold',
  );

  readonly statusLabel = computed(() => {
    this.i18n.lang();
    return this.i18n.t(`gitLocalClone.status.${this.authorizationStatus()}`);
  });

  setDeviceLabel(value: string): void {
    this.deviceLabel.set(value);
    this.feedback.set(null);
  }

  setPlatform(value: string): void {
    this.platform.set(value === 'bash' ? 'bash' : 'windows');
    this.feedback.set(null);
  }

  setTab(id: string): void {
    this.tab.set(id === 'long' ? 'long' : 'short');
    this.feedback.set(null);
  }

  onSubmit(event: Event): void {
    event.preventDefault();
    const label = this.deviceLabel().trim();
    if (!label || !this.canGenerate()) {
      return;
    }
    this.generate.emit(label);
  }

  async copy(): Promise<void> {
    const value = this.command();
    if (!value) {
      return;
    }
    const copied = await this.writeToClipboard(value);
    this.feedback.set(copied ? 'success' : 'error');
    if (copied) {
      this.copied.emit(value);
    }
  }

  onOpenChange(open: boolean): void {
    if (open) {
      return;
    }
    this.feedback.set(null);
    this.closed.emit();
  }

  private async writeToClipboard(value: string): Promise<boolean> {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(value);
        return true;
      }
    } catch {
      // The manual path below still lets the person copy the visible command.
    }
    return this.copyWithSelection(value);
  }

  private copyWithSelection(value: string): boolean {
    const textarea = this.document.createElement('textarea');
    textarea.value = value;
    textarea.setAttribute('readonly', '');
    textarea.setAttribute('aria-hidden', 'true');
    textarea.style.position = 'fixed';
    textarea.style.top = '0';
    textarea.style.opacity = '0';
    this.document.body.appendChild(textarea);
    textarea.select();
    try {
      return this.document.execCommand('copy');
    } catch {
      return false;
    } finally {
      textarea.remove();
    }
  }
}
