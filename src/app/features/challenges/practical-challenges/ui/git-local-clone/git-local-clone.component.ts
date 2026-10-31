import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericCodeBlock,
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
  hasShortCommandForPlatform,
  TEACHER_GIT_DEVICE_LABEL_MAX_LENGTH,
  type TeacherGitAuthorization,
  type TeacherGitCommandPlatform,
} from '../../data-access/teacher-git-authorization.models';

type CommandFormat = 'short' | 'long';
type AuthorizationStatus = 'active' | 'expired';

/** How often the status crosses from active to expired without waiting for another input. */
const EXPIRY_CLOCK_INTERVAL_MS = 1_000;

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
    GenericCodeBlock,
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
  /**
   * Identity of the organization, the challenge and the signed-in person. When any of
   * them changes, the drawer starts clean instead of reusing a one-use command from
   * the previous context.
   */
  readonly contextKey = input('');

  readonly generate = output<string>();
  readonly closed = output<void>();
  readonly retry = output<void>();
  readonly regenerate = output<void>();

  private readonly i18n = inject(I18nPort);

  readonly deviceLabel = signal('');
  readonly platform = signal<TeacherGitCommandPlatform>('windows');
  readonly tab = signal<CommandFormat>('short');
  readonly deviceLabelMaxLength = TEACHER_GIT_DEVICE_LABEL_MAX_LENGTH;

  /** Ticks so an authorization that expires while the drawer is open stops looking usable. */
  private readonly now = signal(Date.now());

  constructor() {
    const timer = setInterval(() => this.now.set(Date.now()), EXPIRY_CLOCK_INTERVAL_MS);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }

  private readonly resetOnContextChange = effect(() => {
    this.contextKey();
    this.deviceLabel.set('');
    this.platform.set('windows');
    this.tab.set('short');
  });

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
  readonly canGenerate = computed(() => {
    const length = this.deviceLabel().trim().length;
    return (
      this.available() &&
      !this.loading() &&
      length > 0 &&
      length <= TEACHER_GIT_DEVICE_LABEL_MAX_LENGTH
    );
  });

  /** One panel per tab, so every tab's `aria-controls` points at an existing panel. */
  readonly commandFormats: readonly CommandFormat[] = ['short', 'long'];

  /** The command shown by the panel of the given format, or `null` when there is none. */
  commandFor(format: CommandFormat): string | null {
    const authorization = this.authorization();
    if (!authorization) {
      return null;
    }
    return commandForPlatform(authorization, this.platform(), format === 'short');
  }

  /**
   * True when the short panel shows the full command because the server published
   * no short command for this platform (the legacy six-field contract).
   */
  isFullCommandFallback(format: CommandFormat): boolean {
    const authorization = this.authorization();
    return Boolean(
      authorization &&
      format === 'short' &&
      this.commandFor(format) &&
      !hasShortCommandForPlatform(authorization, this.platform()),
    );
  }

  /** The command of the selected format, guarding the copy action. */
  readonly command = computed(() => this.commandFor(this.tab()));

  /** The language tag of the code block, so the kit labels the snippet correctly. */
  readonly commandLanguage = computed(() =>
    this.platform() === 'windows' ? 'powershell' : 'bash',
  );

  /** A malformed or missing expiry is shown as expired, so it never looks usable. */
  readonly authorizationStatus = computed<AuthorizationStatus>(() => {
    const expiresAt = this.authorization()?.expiresAt;
    if (!expiresAt) {
      return 'expired';
    }
    const timestamp = Date.parse(expiresAt);
    return Number.isFinite(timestamp) && timestamp > this.now() ? 'active' : 'expired';
  });

  /** Only a live, readable command can be copied; an expired one must be regenerated first. */
  readonly canCopy = computed(
    () => this.authorizationStatus() === 'active' && this.command() !== null,
  );

  /** Regenerating needs the same ready environment and write grant as generating. */
  readonly canRegenerate = computed(
    () =>
      this.authorizationStatus() === 'expired' &&
      this.available() &&
      !this.loading() &&
      this.authorization() !== null,
  );

  readonly statusTone = computed<'success' | 'gold'>(() =>
    this.authorizationStatus() === 'active' ? 'success' : 'gold',
  );

  readonly statusLabel = computed(() => {
    this.i18n.lang();
    return this.i18n.t(`gitLocalClone.status.${this.authorizationStatus()}`);
  });

  setDeviceLabel(value: string): void {
    this.deviceLabel.set(value);
  }

  setPlatform(value: string): void {
    this.platform.set(value === 'bash' ? 'bash' : 'windows');
  }

  setTab(id: string): void {
    this.tab.set(id === 'long' ? 'long' : 'short');
  }

  onSubmit(event: Event): void {
    event.preventDefault();
    const label = this.deviceLabel().trim();
    if (!label || label.length > TEACHER_GIT_DEVICE_LABEL_MAX_LENGTH || !this.canGenerate()) {
      return;
    }
    this.generate.emit(label);
  }

  regenerateCommand(): void {
    if (!this.canRegenerate()) {
      return;
    }
    this.regenerate.emit();
  }

  onOpenChange(open: boolean): void {
    if (!open) {
      this.closed.emit();
    }
  }
}
