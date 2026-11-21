import { ChallengeImportAssetsService } from '../../data-access/challenge-import-assets.service';
import {
  GenericBadge,
  GenericButton,
  GenericIcon,
  GenericIconName,
  GenericImportButton,
  GenericDrawer,
  GenericTabItem,
  GenericTabs,
  GenericTextarea,
  Tone,
} from '@2026-p4-fe/ui';
import { DOCUMENT } from '@angular/common';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  Injector,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';
import { I18nPort, TPipe } from '../../../../core/i18n';
import {
  ChallengeCreateFormValues,
  ChallengeImportCatalogs,
  ChallengeImportResult,
  exportChallenge,
  parseImport,
} from '../../utils/challenge-import-export.util';

type DrawerTab = 'load' | 'ai' | 'save';

interface ReportRow {
  kind: 'ok' | 'warn' | 'bad';
  icon: '✓' | '⚠' | '✕';
  iconName: GenericIconName;
  text: string;
}

const SAMPLE = {
  format: 'tpi.challenge-create/v1',
  title: 'Pila con arreglos',
  description: 'Implementá insertion sort y pasá las pruebas.',
  type: 'PRACTICAL',
  difficulty: 'BASIC',
  retries: 3,
  approvalThreshold: 60,
  practical: { language: 'RUST', practicalType: 'ALGORITHMS_WITH_AUTOMATIC_TESTS' },
  settings: {
    timeLimitMinutes: 60,
    onTimeLimit: 'SUBMIT',
    gradingMode: 'AUTOMATIC',
    itemsAllowed: true,
    scoreRounding: 'HALF_UP',
    coins: 40,
    xpPoints: null,
  },
} as const;

/** Client side import/export drawer for portable challenge definitions. */
@Component({
  selector: 'app-challenge-import-export-drawer',
  standalone: true,
  imports: [
    GenericDrawer,
    GenericTabs,
    GenericButton,
    GenericImportButton,
    GenericTextarea,
    GenericBadge,
    GenericIcon,
    OverlayFocusDirective,
    TPipe,
  ],
  templateUrl: './challenge-import-export-drawer.component.html',
  styleUrl: './challenge-import-export-drawer.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChallengeImportExportDrawerComponent {
  private readonly i18n = inject(I18nPort);
  private readonly assets = inject(ChallengeImportAssetsService);
  private readonly document = inject(DOCUMENT);
  private readonly injector = inject(Injector);
  private readonly importBtn = viewChild<GenericImportButton>('importBtn');

  readonly open = input(false);
  readonly formValue = input.required<ChallengeCreateFormValues>();
  readonly catalogs = input.required<ChallengeImportCatalogs>();
  readonly openChange = output<boolean>();
  readonly apply = output<ChallengeCreateFormValues>();

  readonly activeTab = signal<DrawerTab>('load');
  readonly rawJson = signal('');
  readonly fileName = signal('');
  readonly result = signal<ChallengeImportResult | null>(null);
  readonly applied = signal(false);

  readonly tabs = computed<GenericTabItem[]>(() => {
    this.i18n.lang();
    return [
      { id: 'load', label: this.i18n.t('challengeCreate.io.importTab'), icon: 'upload' },
      { id: 'ai', label: this.i18n.t('challengeCreate.io.ai'), icon: 'bot' },
      { id: 'save', label: this.i18n.t('challengeCreate.io.exportTab'), icon: 'arrow-up' },
    ];
  });

  readonly exported = computed(() => exportChallenge(this.formValue()));

  readonly reportTone = computed<Tone>(() => {
    const res = this.result();
    if (!res) return 'neutral';
    if (!res.ok) return 'danger';
    return res.warnings.length > 0 ? 'gold' : 'success';
  });

  readonly reportLabel = computed(() => {
    const res = this.result();
    if (!res) return '';
    if (!res.ok) return this.i18n.t('challengeCreate.io.report.invalid');
    return res.warnings.length > 0
      ? this.i18n.t('challengeCreate.io.report.warnings')
      : this.i18n.t('challengeCreate.io.report.ready');
  });

  readonly reportRows = computed<ReportRow[]>(() => {
    const result = this.result();
    if (!result) return [];
    const rows: ReportRow[] = [];
    if (result.ok) {
      rows.push({
        kind: 'ok',
        icon: '✓',
        iconName: 'check',
        text: this.i18n.t('challengeCreate.io.report.valid'),
      });
      result.warnings.forEach(key =>
        rows.push({ kind: 'warn', icon: '⚠', iconName: 'alert', text: this.i18n.t(key) }),
      );
    } else {
      result.errors.forEach(key =>
        rows.push({ kind: 'bad', icon: '✕', iconName: 'close', text: this.i18n.t(key) }),
      );
      result.warnings.forEach(key =>
        rows.push({ kind: 'warn', icon: '⚠', iconName: 'alert', text: this.i18n.t(key) }),
      );
    }
    return rows;
  });

  readonly changes = computed(() => {
    const values = this.result()?.values;
    if (!values) return [];
    return (Object.keys(values) as (keyof ChallengeCreateFormValues)[])
      .filter(key => !Object.is(values[key], this.formValue()[key]))
      .map(key => ({
        label: this.i18n.t(`challengeCreate.io.fields.${key}`),
        current: String(this.formValue()[key] ?? '—'),
        next: String(values[key] ?? '—'),
      }));
  });

  onJsonChange(value: string): void {
    this.rawJson.set(value);
    this.result.set(null);
    this.applied.set(false);
  }

  async onFilesSelected(files: FileList | File[]): Promise<void> {
    const file = files[0];
    if (!file) return;
    this.fileName.set(file.name);
    let text: string;
    try {
      text = await file.text();
    } catch {
      // The file can vanish or lose its permission after being picked: report it, do not throw.
      this.onJsonChange('');
      this.result.set({
        ok: false,
        values: null,
        warnings: [],
        errors: ['challengeCreate.io.errors.unreadableFile'],
      });
      this.focusReportAction();
      return;
    }
    this.onJsonChange(text);
    this.review();
  }

  review(): void {
    this.fileName.set(this.fileName() || this.i18n.t('challengeCreate.io.pastedJson'));
    this.result.set(parseImport(this.stripFence(this.rawJson()), this.catalogs()));
    this.focusReportAction();
  }

  onPaste(event: ClipboardEvent): void {
    const text = event.clipboardData?.getData('text');
    if (text?.trim()) {
      window.setTimeout(() => {
        this.rawJson.set(text);
        this.review();
      });
    }
  }

  tryExample(): void {
    this.fileName.set(this.i18n.t('challengeCreate.io.sampleName'));
    this.rawJson.set(JSON.stringify(SAMPLE, null, 2));
    this.review();
  }

  chooseAnother(): void {
    this.result.set(null);
    this.rawJson.set('');
    this.fileName.set('');
    this.applied.set(false);
  }

  applyImport(): void {
    const result = this.result();
    if (!result?.ok || !result.values || this.applied()) return;
    this.applied.set(true);
    this.apply.emit(result.values);
    this.openChange.emit(false);
  }

  selectTab(tab: string, focus = false): void {
    if (tab === 'load' || tab === 'ai' || tab === 'save') {
      this.activeTab.set(tab);
      if (focus) {
        this.document.getElementById(`tab${tab[0].toUpperCase()}${tab.slice(1)}`)?.focus();
      }
    }
  }

  goToPaste(): void {
    this.selectTab('load');
    afterNextRender(
      () => {
        const el = this.document.getElementById('pasteBox');
        const input = el?.querySelector<HTMLElement>('textarea') ?? el;
        input?.focus();
      },
      { injector: this.injector },
    );
  }

  onDropClick(event: MouseEvent): void {
    const target = event.target as HTMLElement | null;
    if (target?.closest('generic-import-button')) return;
    this.importBtn()?.openPicker();
  }

  onDropKeydown(event: KeyboardEvent): void {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    this.importBtn()?.openPicker();
  }

  onTabKeydown(event: KeyboardEvent, current: DrawerTab): void {
    const tabs: DrawerTab[] = ['load', 'ai', 'save'];
    const index = tabs.indexOf(current);
    const target =
      event.key === 'ArrowRight'
        ? (index + 1) % tabs.length
        : event.key === 'ArrowLeft'
          ? (index + tabs.length - 1) % tabs.length
          : event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? tabs.length - 1
              : -1;
    if (target < 0) return;
    event.preventDefault();
    this.selectTab(tabs[target]);
  }

  async copyInstructions(target?: EventTarget | null): Promise<void> {
    const prompt = await this.loadAsset(() => this.promptText());
    if (prompt === null) {
      this.flashFailure(target);
      return;
    }
    let copied: boolean;
    try {
      await navigator.clipboard.writeText(prompt);
      copied = true;
    } catch {
      // The text is already here: only the clipboard failed, so copy it the old way.
      const textarea = this.document.createElement('textarea');
      textarea.value = prompt;
      this.document.body.appendChild(textarea);
      textarea.select();
      copied = this.document.execCommand('copy');
      textarea.remove();
    }
    this.flashTarget(
      target,
      this.i18n.t(
        copied ? 'challengeCreate.io.promptCopied' : 'challengeCreate.io.promptCopyError',
      ),
    );
  }

  async downloadPrompt(target?: EventTarget | null): Promise<void> {
    const button = target ?? this.document.querySelector<HTMLElement>('#dlPrompt button');
    const prompt = await this.loadAsset(() => this.promptText());
    if (prompt === null) {
      this.flashFailure(button);
      return;
    }
    this.download('instrucciones-ia-desafio.md', prompt, 'text/markdown');
    this.flashTarget(button, this.i18n.t('challengeCreate.io.downloaded'));
  }

  async downloadTemplate(target?: EventTarget | null): Promise<void> {
    const button = target ?? this.document.querySelector<HTMLElement>('#dlTemplate button');
    const template = await this.loadAsset(() => firstValueFrom(this.assets.template()));
    if (template === null) {
      this.flashFailure(button);
      return;
    }
    this.download('plantilla-desafio.json', template, 'application/json');
    this.flashTarget(button, this.i18n.t('challengeCreate.io.downloaded'));
  }

  downloadExport(): void {
    this.download(this.exported().filename, this.exported().json, 'application/json');
  }

  onDrop(event: DragEvent): void {
    event.preventDefault();
    const file = event.dataTransfer?.files[0];
    if (file) void this.onFilesSelected([file]);
  }

  close(): void {
    this.openChange.emit(false);
  }

  onDrawerKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      event.preventDefault();
      this.close();
    }
  }

  /** Moves the focus to the report's next step: apply when valid, otherwise try another file. */
  private focusReportAction(): void {
    afterNextRender(
      () => {
        const id = this.result()?.ok ? 'impApply' : 'impBack';
        const el = this.document.getElementById(id);
        const btn = el?.querySelector<HTMLElement>('button') ?? el;
        btn?.focus();
      },
      { injector: this.injector },
    );
  }

  private stripFence(text: string): string {
    return text
      .trim()
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/, '');
  }

  /** Reads an asset of the drawer; null when it cannot be read, so the caller says so. */
  private async loadAsset(read: () => Promise<string>): Promise<string | null> {
    try {
      return await read();
    } catch {
      return null;
    }
  }

  private promptText(): Promise<string> {
    return firstValueFrom(this.assets.prompt());
  }

  /** What the live region says: the text of the button alone is not announced by a screen reader. */
  protected readonly announcement = signal('');

  /** Shows the failure on the button and says it to a screen reader for as long as it shows. */
  private flashFailure(target: EventTarget | null | undefined): void {
    const text = this.i18n.t('challengeCreate.io.assetError');
    this.flashTarget(target, text);
    this.announcement.set(text);
    window.setTimeout(() => this.announcement.set(''), 2200);
  }

  private flashTarget(target: EventTarget | null | undefined, text: string): void {
    const el: HTMLElement | null =
      target instanceof HTMLElement
        ? (target.closest('button') ?? target)
        : (this.document.querySelector<HTMLElement>('#copyPrompt button') ??
          this.document.querySelector<HTMLElement>('#copyPrompt'));
    if (!el) return;
    const original = el.dataset['label'] ?? el.textContent ?? '';
    el.dataset['label'] = original;
    el.textContent = text;
    el.classList.add('done');
    window.setTimeout(() => {
      el.textContent = original;
      el.classList.remove('done');
    }, 2200);
  }

  private download(name: string, text: string, type: string): void {
    const link = this.document.createElement('a');
    link.href = URL.createObjectURL(new Blob([text], { type }));
    link.download = name;
    this.document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }
}
