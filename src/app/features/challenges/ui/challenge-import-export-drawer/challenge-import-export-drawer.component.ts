import { GenericButtonStyle } from '@2026-p4-fe/ui';
import { FocusTrap, FocusTrapFactory } from '@angular/cdk/a11y';
import { DOCUMENT } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  Injector,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { overlayTrigger } from '../../../../core/a11y/overlay-focus.directive';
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
  opensDate: null,
  opensTime: null,
  dueDate: '2026-03-15',
  dueTime: '23:59',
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
  imports: [GenericButtonStyle, TPipe],
  templateUrl: './challenge-import-export-drawer.component.html',
  styleUrl: './challenge-import-export-drawer.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChallengeImportExportDrawerComponent {
  private readonly i18n = inject(I18nPort);
  private readonly http = inject(HttpClient);
  private readonly document = inject(DOCUMENT);
  private readonly injector = inject(Injector);
  private readonly focusTrapFactory = inject(FocusTrapFactory);
  private readonly drawer = viewChild<ElementRef<HTMLElement>>('drawer');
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
  readonly exported = computed(() => exportChallenge(this.formValue()));
  readonly reportRows = computed<ReportRow[]>(() => {
    const result = this.result();
    if (!result) return [];
    const rows: ReportRow[] = [];
    if (result.ok) {
      rows.push({ kind: 'ok', icon: '✓', text: this.i18n.t('challengeCreate.io.report.valid') });
      result.warnings.forEach(key =>
        rows.push({ kind: 'warn', icon: '⚠', text: this.i18n.t(key) }),
      );
    } else {
      result.errors.forEach(key => rows.push({ kind: 'bad', icon: '✕', text: this.i18n.t(key) }));
      result.warnings.forEach(key =>
        rows.push({ kind: 'warn', icon: '⚠', text: this.i18n.t(key) }),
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

  private trap: FocusTrap | null = null;
  private trigger: HTMLElement | null = null;
  private isActive = false;

  constructor() {
    effect(() => {
      const isOpen = this.open();
      this.document.body.classList.toggle('drawer-open', isOpen);
      untracked(() => (isOpen ? this.activateFocus() : this.deactivateFocus()));
    });
    inject(DestroyRef).onDestroy(() => {
      this.document.body.classList.remove('drawer-open');
      this.deactivateFocus();
    });
  }

  onJsonChange(value: string): void {
    this.rawJson.set(value);
    this.result.set(null);
    this.applied.set(false);
  }

  async onFilesSelected(files: FileList | File[]): Promise<void> {
    const file = files[0];
    if (!file) return;
    this.fileName.set(file.name);
    this.onJsonChange(await file.text());
    this.review();
  }

  review(): void {
    this.fileName.set(this.fileName() || this.i18n.t('challengeCreate.io.pastedJson'));
    this.result.set(parseImport(this.stripFence(this.rawJson()), this.catalogs()));
    afterNextRender(
      () => this.document.getElementById(this.result()?.ok ? 'impApply' : 'impBack')?.focus(),
      { injector: this.injector },
    );
  }

  onPaste(textarea: HTMLTextAreaElement): void {
    window.setTimeout(() => {
      this.rawJson.set(textarea.value);
      if (textarea.value.trim()) this.review();
    });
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

  selectTab(tab: DrawerTab, focus = false): void {
    this.activeTab.set(tab);
    if (focus) this.document.getElementById(`tab${tab[0].toUpperCase()}${tab.slice(1)}`)?.focus();
  }

  goToPaste(): void {
    this.selectTab('load');
    afterNextRender(() => this.document.getElementById('pasteBox')?.focus(), {
      injector: this.injector,
    });
  }

  onDropKeydown(event: KeyboardEvent): void {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    this.document.querySelector<HTMLInputElement>('#drop input')?.click();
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
    this.selectTab(tabs[target], true);
  }

  async copyInstructions(button: HTMLButtonElement): Promise<void> {
    let copied = false;
    try {
      const prompt = await this.promptText();
      await navigator.clipboard.writeText(prompt);
      copied = true;
    } catch {
      const textarea = this.document.createElement('textarea');
      textarea.value = await this.promptText();
      this.document.body.appendChild(textarea);
      textarea.select();
      copied = this.document.execCommand('copy');
      textarea.remove();
    }
    this.flashButton(
      button,
      this.i18n.t(
        copied ? 'challengeCreate.io.promptCopied' : 'challengeCreate.io.promptCopyError',
      ),
    );
  }

  async downloadPrompt(button: HTMLButtonElement): Promise<void> {
    this.download('instrucciones-ia-desafio.md', await this.promptText(), 'text/markdown');
    this.flashButton(button, this.i18n.t('challengeCreate.io.downloaded'));
  }

  async downloadTemplate(button: HTMLButtonElement): Promise<void> {
    const template = await firstValueFrom(
      this.http.get('/assets/challenge-create/plantilla-desafio-practico.json', {
        responseType: 'text',
      }),
    );
    this.download('plantilla-desafio.json', template, 'application/json');
    this.flashButton(button, this.i18n.t('challengeCreate.io.downloaded'));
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

  private activateFocus(): void {
    if (this.isActive) return;
    this.isActive = true;
    this.trigger = overlayTrigger(this.document);
    afterNextRender(
      () => {
        const host = this.drawer()?.nativeElement;
        if (!this.isActive || !host) return;
        this.trap = this.focusTrapFactory.create(host);
        void this.trap.focusInitialElementWhenReady();
      },
      { injector: this.injector },
    );
  }

  private deactivateFocus(): void {
    if (!this.isActive) return;
    this.isActive = false;
    this.trap?.destroy();
    this.trap = null;
    if (this.trigger?.isConnected) this.trigger.focus();
    this.trigger = null;
  }

  private stripFence(text: string): string {
    return text
      .trim()
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/, '');
  }

  private promptText(): Promise<string> {
    return firstValueFrom(
      this.http.get('/assets/challenge-create/prompt-desafio-practico.md', {
        responseType: 'text',
      }),
    );
  }

  private flashButton(button: HTMLButtonElement, text: string): void {
    const original = button.dataset['label'] ?? button.textContent ?? '';
    button.dataset['label'] = original;
    button.textContent = text;
    button.classList.add('done');
    window.setTimeout(() => {
      button.textContent = original;
      button.classList.remove('done');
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
