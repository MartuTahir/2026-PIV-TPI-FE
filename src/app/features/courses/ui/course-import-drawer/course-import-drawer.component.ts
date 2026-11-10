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
import { firstValueFrom } from 'rxjs';

import {
  GenericButton,
  GenericCallout,
  GenericDrawer,
  GenericImportButton,
  GenericTabItem,
  GenericTabs,
  GenericTextarea,
} from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';
import { I18nPort, TPipe } from '../../../../core/i18n';
import {
  CourseImportAssetsService,
  CourseImportLanguage,
} from '../../data-access/course-import/course-import-assets.service';
import type { CourseImportKeyLanguage } from '../../data-access/course-import/course-import.aliases';
import { parseCourseImport } from '../../data-access/course-import/course-import.parser';
import {
  CourseImportDocument,
  CourseImportParseResult,
  courseImportIssueKey,
} from '../../data-access/course-import/course-import.schema';

type DrawerTab = 'load' | 'template' | 'ai';

/** One row of the error list: the path the teacher wrote and the translated problem. */
interface IssueRow {
  readonly path: string;
  readonly message: string;
}

/** Name the template gets when the browser downloads it. */
const TEMPLATE_FILE_NAME = 'plantilla-curso.json';

/**
 * Drawer to create a whole course from one JSON document: paste or pick the file, review it
 * (nothing is created here), then apply it to the cohort form. The AI tab offers the template and
 * the prompt for an AI assistant, which the teacher can download or copy.
 */
@Component({
  selector: 'app-course-import-drawer',
  standalone: true,
  imports: [
    GenericButton,
    GenericCallout,
    GenericDrawer,
    GenericImportButton,
    GenericTabs,
    GenericTextarea,
    OverlayFocusDirective,
    TPipe,
  ],
  templateUrl: './course-import-drawer.component.html',
  styleUrl: './course-import-drawer.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CourseImportDrawerComponent {
  private readonly i18n = inject(I18nPort);
  private readonly assets = inject(CourseImportAssetsService);
  private readonly document = inject(DOCUMENT);

  readonly open = input(false);
  readonly openChange = output<boolean>();
  readonly apply = output<CourseImportDocument>();
  /** Language of the keys of the applied document, sent just before `apply` so the form can name paths. */
  readonly applyLanguages = output<Readonly<Record<string, CourseImportKeyLanguage>>>();

  readonly activeTab = signal<DrawerTab>('load');
  readonly rawJson = signal('');
  readonly fileName = signal('');
  readonly result = signal<CourseImportParseResult | null>(null);
  /** Set when the picked file cannot be read: the browser refused it, not the document. */
  readonly readError = signal('');
  /** Text the AI tab says after a copy or a download. Also read by screen readers. */
  readonly feedback = signal('');
  /** Prompt shown read-only in the AI tab; empty until the tab is first opened. */
  readonly promptText = signal('');
  private promptLang: CourseImportLanguage | null = null;
  /** Template shown read-only in its tab; empty until the tab is first opened. */
  readonly templateText = signal('');
  private templateLang: CourseImportLanguage | null = null;
  /** Text the picked file held; a review of any other text is a review of pasted or edited text. */
  private fileText = '';

  readonly tabs = computed<GenericTabItem[]>(() => {
    this.i18n.lang();
    return [
      { id: 'load', label: this.i18n.t('courses.import.ui.tabs.load') },
      { id: 'template', label: this.i18n.t('courses.import.ui.tabs.template') },
      { id: 'ai', label: this.i18n.t('courses.import.ui.tabs.ai') },
    ];
  });

  /** The assets ship in es, en and pt; any other language gets Spanish. */
  private readonly assetLang = computed<CourseImportLanguage>(() => {
    const lang = this.i18n.lang();
    return lang === 'en' || lang === 'pt' ? lang : 'es';
  });

  readonly canApply = computed(() => this.result()?.ok === true);

  /** The reviewed document has a practical, which the Motor creates only once GitHub is linked. */
  readonly hasPractical = computed(() =>
    (this.result()?.document?.units ?? []).some(unit =>
      unit.challenges.some(challenge => challenge.type === 'PRACTICAL'),
    ),
  );

  /** Issues listed at most; a document with many broken units would otherwise flood the drawer. */
  private static readonly MAX_ISSUE_ROWS = 50;

  private readonly allErrorRows = computed<IssueRow[]>(() => {
    this.i18n.lang();
    return (this.result()?.errors ?? []).map(issue => ({
      path: issue.path === '' ? this.i18n.t('courses.import.ui.load.rootPath') : issue.path,
      message: this.i18n.t(courseImportIssueKey(issue.code, issue.params), issue.params),
    }));
  });

  readonly errorRows = computed<IssueRow[]>(() =>
    this.allErrorRows().slice(0, CourseImportDrawerComponent.MAX_ISSUE_ROWS),
  );

  /** Issues not listed because of the cap. */
  readonly hiddenErrorCount = computed(() => this.allErrorRows().length - this.errorRows().length);

  readonly warningRows = computed<string[]>(() => {
    this.i18n.lang();
    return (this.result()?.warnings ?? []).map(issue =>
      this.i18n.t(courseImportIssueKey(issue.code, issue.params), issue.params),
    );
  });

  onJsonChange(value: string): void {
    this.rawJson.set(value);
    this.result.set(null);
    this.readError.set('');
    if (value === '') {
      this.fileName.set('');
      this.fileText = '';
    }
  }

  async onFilesSelected(files: FileList | File[]): Promise<void> {
    const file = files[0];
    if (!file) return;
    this.fileName.set(file.name);
    try {
      const text = await file.text();
      this.fileText = text;
      this.rawJson.set(text);
    } catch {
      // The file can vanish or lose its permission after being picked: say so, do not throw.
      this.fileText = '';
      this.rawJson.set('');
      this.result.set(null);
      this.readError.set(this.i18n.t('courses.import.ui.load.unreadableFile'));
      return;
    }
    this.review();
  }

  /**
   * Reads the text as a course document. Nothing is created or applied here. The header keeps the
   * file name only while the text is still the picked file's; other text was pasted or edited.
   */
  review(): void {
    this.readError.set('');
    if (!this.fileName() || this.rawJson() !== this.fileText) {
      this.fileName.set(this.i18n.t('courses.import.ui.load.pastedText'));
    }
    this.result.set(parseCourseImport(this.rawJson()));
  }

  onDrop(event: DragEvent): void {
    event.preventDefault();
    const file = event.dataTransfer?.files[0];
    if (file) void this.onFilesSelected([file]);
  }

  applyImport(): void {
    const parsed = this.result();
    if (!parsed?.ok || !parsed.document) return;
    this.applyLanguages.emit(parsed.keyLanguages ?? {});
    this.apply.emit(parsed.document);
    this.openChange.emit(false);
  }

  selectTab(tab: string): void {
    if (tab !== 'load' && tab !== 'template' && tab !== 'ai') return;
    this.activeTab.set(tab);
    if (tab === 'ai') void this.loadPromptPreview();
    if (tab === 'template') void this.loadTemplatePreview();
  }

  /** Reads the prompt once per language so the AI tab can show it before it is copied. */
  private async loadPromptPreview(): Promise<void> {
    const lang = this.assetLang();
    if (this.promptLang === lang) return;
    this.promptLang = lang;
    const prompt = await this.readAsset(() => firstValueFrom(this.assets.prompt(lang)));
    if (prompt === null) {
      this.promptLang = null;
      return this.failAsset();
    }
    this.promptText.set(prompt);
  }

  /** Reads the template once per language so its tab can show it before it is downloaded. */
  private async loadTemplatePreview(): Promise<void> {
    const lang = this.assetLang();
    if (this.templateLang === lang) return;
    this.templateLang = lang;
    const template = await this.readAsset(() => firstValueFrom(this.assets.template(lang)));
    if (template === null) {
      this.templateLang = null;
      return this.failAsset();
    }
    this.templateText.set(template);
  }

  close(): void {
    this.openChange.emit(false);
  }

  async copyPrompt(): Promise<void> {
    const prompt = await this.readAsset(() => firstValueFrom(this.assets.prompt(this.assetLang())));
    if (prompt === null) return this.failAsset();
    const copied = await this.copyText(prompt);
    this.feedback.set(
      this.i18n.t(copied ? 'courses.import.ui.ai.copied' : 'courses.import.ui.ai.copyFailed'),
    );
  }

  async copyTemplate(): Promise<void> {
    const template = await this.readAsset(() =>
      firstValueFrom(this.assets.template(this.assetLang())),
    );
    if (template === null) return this.failAsset();
    const copied = await this.copyText(template);
    this.feedback.set(
      this.i18n.t(copied ? 'courses.import.ui.ai.copied' : 'courses.import.ui.ai.copyFailed'),
    );
  }

  async downloadTemplate(): Promise<void> {
    const template = await this.readAsset(() =>
      firstValueFrom(this.assets.template(this.assetLang())),
    );
    if (template === null) return this.failAsset();
    this.download(TEMPLATE_FILE_NAME, template, 'application/json');
    this.feedback.set(this.i18n.t('courses.import.ui.ai.downloaded'));
  }

  /** Reads an asset; null when it cannot be read, so the caller says so on screen. */
  private async readAsset(read: () => Promise<string>): Promise<string | null> {
    try {
      return await read();
    } catch {
      return null;
    }
  }

  private failAsset(): void {
    this.feedback.set(this.i18n.t('courses.import.ui.ai.assetError'));
  }

  /** Clipboard first; a hidden textarea and `execCommand` when the browser refuses the clipboard. */
  private async copyText(text: string): Promise<boolean> {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      const textarea = this.document.createElement('textarea');
      textarea.value = text;
      this.document.body.appendChild(textarea);
      textarea.select();
      const copied = this.document.execCommand('copy');
      textarea.remove();
      return copied;
    }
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
