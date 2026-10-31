import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { GenericButton, GenericCallout, GenericDrawer, GenericSelect, GenericSelectOption, GenericTabs, GenericTabItem, GenericInput } from '@2026-p4-fe/ui';
import { I18nPort, TPipe } from '../../../../../core/i18n';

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
  private readonly i18n = inject(I18nPort);
  readonly deviceLabel = signal('');
  readonly feedback = signal<'success' | 'error' | null>(null);
  readonly platform = signal<'windows' | 'bash'>('windows');
  readonly tab = signal<'short' | 'long'>('short');
  readonly options = computed<GenericSelectOption[]>(() => [
    { value: 'windows', label: this.i18n.t('gitLocalClone.windows') },
    { value: 'bash', label: this.i18n.t('gitLocalClone.bash') },
  ]);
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
    try { await navigator.clipboard.writeText(value); this.feedback.set('success'); this.copied.emit(value); } catch { this.feedback.set('error'); }
  }
  onOpenChange(open: boolean): void { if (!open) this.closed.emit(); }
}
