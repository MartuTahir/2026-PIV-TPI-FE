import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { GenericButton, GenericCallout, GenericDrawer, GenericSelect, GenericSelectOption, GenericTabs, GenericTabItem, GenericInput } from '@2026-p4-fe/ui';
import { TPipe } from '../../../../../core/i18n';

export interface GitLocalAuthorization {
  readonly status?: string;
  readonly expires_at?: string;
  readonly short_command?: string;
  readonly short_bash_command?: string;
  readonly command?: string;
  readonly bash_command?: string;
  readonly error?: string;
}

@Component({
  selector: 'app-git-local-clone',
  imports: [GenericButton, GenericCallout, GenericDrawer, GenericSelect, GenericInput, GenericTabs, TPipe],
  templateUrl: './git-local-clone.component.html',
  styleUrl: './git-local-clone.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GitLocalCloneComponent {
  readonly open = input(false);
  readonly ready = input(false);
  readonly canWrite = input(false);
  readonly authorization = input<GitLocalAuthorization | null>(null);
  readonly loading = input(false);
  readonly error = input<string | null>(null);
  readonly generate = output<string>();
  readonly closed = output<void>();
  readonly copied = output<string>();
  readonly deviceLabel = signal('');
  readonly platform = signal<'windows' | 'bash'>('windows');
  readonly tab = signal<'short' | 'long'>('short');
  readonly options: GenericSelectOption[] = [
    { value: 'windows', label: 'Windows PowerShell' },
    { value: 'bash', label: 'macOS / Linux (Bash)' },
  ];
  readonly tabs: GenericTabItem[] = [
    { id: 'short', label: 'gitLocalClone.tabs.short' },
    { id: 'long', label: 'gitLocalClone.tabs.long' },
  ];
  readonly command = computed(() => {
    const a = this.authorization();
    if (!a) return '';
    return this.platform() === 'windows' ? (a.short_command?.trim() || a.command?.trim() || '') : (a.short_bash_command?.trim() || a.bash_command?.trim() || '');
  });
  readonly available = computed(() => this.ready() && this.canWrite());

  submit(): void {
    const label = this.deviceLabel().trim();
    if (label && this.available() && !this.loading()) this.generate.emit(label);
  }
  async copy(): Promise<void> {
    const value = this.command();
    if (!value) return;
    await navigator.clipboard.writeText(value);
    this.copied.emit(value);
  }
  onOpenChange(open: boolean): void { if (!open) this.closed.emit(); }
}
