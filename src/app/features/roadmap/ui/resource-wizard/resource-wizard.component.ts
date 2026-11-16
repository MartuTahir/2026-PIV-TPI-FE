import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  computed,
  inject,
  output,
  signal,
} from '@angular/core';
import { DomSanitizer, type SafeResourceUrl } from '@angular/platform-browser';

import {
  GenericButton,
  GenericButtonStyle,
  GenericCallout,
  GenericFileModal,
  GenericInput,
  GenericOptionCards,
  GenericSegmented,
  GenericTextarea,
  type GenericIconName,
  type GenericOptionCard,
  type GenericSegmentedOption,
} from '@2026-p4-fe/ui';

import { focusFirstInvalid } from '../../../../core/forms/focus-first-invalid';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { RichHtmlSanitizer } from '../../../../core/ui/html-sanitize/html-sanitize';
import {
  RESOURCE_KINDS,
  ResourceWizardState,
  formatFileSize,
  importFormatOf,
  isYouTubeNoCookieEmbed,
  textPreviewHtml,
  textSourceOf,
  type ContentIssue,
  type ResourceDraft,
  type ResourceKind,
  type TextFormat,
  type WizardStep,
} from './resource-wizard.state';

/** Documents, slides, sheets and images, the same list the course resources accept. */
const RESOURCE_FILE_ACCEPT =
  '.pdf,.ppt,.pptx,.doc,.docx,.odt,.odp,.xls,.xlsx,.txt,.zip,.png,.jpg,.jpeg,.gif,.webp';
const TEXT_IMPORT_ACCEPT = '.md,.markdown,.html,.htm';

const KIND_ICON: Record<ResourceKind, GenericIconName> = {
  file: 'pdf',
  link: 'link',
  video: 'video',
  text: 'book',
};

const STEP_KEYS = [
  'resourceWizard.steps.content',
  'resourceWizard.steps.availability',
  'resourceWizard.steps.requirements',
] as const;

/**
 * Wizard that adds one resource to a unit: a fixed-height screen with a three-step stepper.
 * Step 1 (content) is complete; steps 2 and 3 are placeholders until their own work lands.
 * Not connected to any button yet: the parent listens to `submitted`.
 */
@Component({
  selector: 'app-resource-wizard',
  imports: [
    GenericButton,
    GenericButtonStyle,
    GenericCallout,
    GenericFileModal,
    GenericInput,
    GenericOptionCards,
    GenericSegmented,
    GenericTextarea,
    TPipe,
  ],
  host: {
    class: 'resource-wizard',
  },
  templateUrl: './resource-wizard.component.html',
  styleUrl: './resource-wizard.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ResourceWizardComponent {
  private readonly i18n = inject(I18nPort);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly richHtml = inject(RichHtmlSanitizer);
  private readonly host = inject(ElementRef) as ElementRef<HTMLElement>;
  private readonly injector = inject(Injector);

  /** The wizard's only output for now: the resource as typed, when the last step is confirmed. */
  readonly submitted = output<ResourceDraft>();
  readonly cancelled = output<void>();

  /** Public so the parent and the specs can read the step and the draft. */
  readonly state = new ResourceWizardState();
  protected readonly filePickerOpen = signal(false);
  protected readonly importPickerOpen = signal(false);

  protected readonly steps = STEP_KEYS.map((key, index) => ({
    number: (index + 1) as WizardStep,
    key,
  }));
  protected readonly resourceFileAccept = RESOURCE_FILE_ACCEPT;
  protected readonly textImportAccept = TEXT_IMPORT_ACCEPT;

  protected readonly kindOptions = computed<GenericOptionCard[]>(() => {
    this.i18n.lang();
    return RESOURCE_KINDS.map(kind => ({
      value: kind,
      title: this.i18n.t(`resourceWizard.kinds.${kind}`),
      icon: KIND_ICON[kind],
    }));
  });

  protected readonly formatOptions = computed<GenericSegmentedOption[]>(() => {
    this.i18n.lang();
    return [
      { value: 'markdown', label: this.i18n.t('resourceWizard.text.formatMarkdown') },
      { value: 'html', label: this.i18n.t('resourceWizard.text.formatHtml') },
    ];
  });

  /** Only a youtube-nocookie embed reaches the trust call; anything else renders no frame. */
  protected readonly trustedEmbed = computed<SafeResourceUrl | null>(() => {
    const url = this.state.embedUrl();
    if (!url || !isYouTubeNoCookieEmbed(url)) return null;
    return this.sanitizer.bypassSecurityTrustResourceUrl(url);
  });

  /** The text the student would see, sanitized before it reaches the page. */
  protected readonly textPreview = computed(() => {
    const draft = this.state.draft();
    return this.richHtml.trust(
      textPreviewHtml(textSourceOf(draft, draft.textFormat), draft.textFormat),
    );
  });

  protected readonly keptText = computed(() => {
    this.i18n.lang();
    const labels = this.state
      .leftoverKinds()
      .map(kind => this.i18n.t(`resourceWizard.kinds.${kind}`));
    return labels.length < 2
      ? labels.join('')
      : `${labels.slice(0, -1).join(', ')} y ${labels[labels.length - 1]}`;
  });

  protected fileSize(file: File): string {
    return formatFileSize(file.size);
  }

  protected setKind(value: string | undefined): void {
    if (value && (RESOURCE_KINDS as readonly string[]).includes(value)) {
      this.state.pickKind(value as ResourceKind);
    }
  }

  /** Reason of the content issue for one field, shown only after the first attempt to continue. */
  protected issueFor(field: ContentIssue['field']): ContentIssue['reason'] | null {
    if (!this.state.contentErrorsShown()) return null;
    return this.state.issues().find(issue => issue.field === field)?.reason ?? null;
  }

  protected onResourceFilePicked(files: readonly File[]): void {
    const file = files[0];
    if (file) this.state.patch({ file });
  }

  protected removeFile(): void {
    this.state.patch({ file: null });
  }

  protected onTextImportPicked(files: readonly File[]): void {
    const file = files[0];
    if (!file) return;
    const format = importFormatOf(file.name);
    if (!format) return;
    void file.text().then(text => {
      const result = this.state.replaceText(format, text, 'import');
      if (result === 'applied') this.state.patch({ textFormat: format });
    });
  }

  protected setFormat(value: string): void {
    if (value === 'markdown' || value === 'html') this.state.patch({ textFormat: value });
  }

  protected convertToHtml(): void {
    this.state.convertToHtml();
  }

  protected confirmReplace(): void {
    const pending = this.state.pendingReplace();
    pending?.apply();
  }

  protected next(): void {
    if (!this.state.goTo((this.state.step() + 1) as WizardStep)) {
      focusFirstInvalid(this.host.nativeElement, this.injector);
    }
  }

  protected back(): void {
    this.state.back();
  }

  protected goTo(step: WizardStep): void {
    if (!this.state.goTo(step)) {
      focusFirstInvalid(this.host.nativeElement, this.injector);
    }
  }

  protected finish(): void {
    if (!this.state.contentValid()) {
      this.goTo(1);
      return;
    }
    this.submitted.emit(this.state.draft());
  }

  protected cancel(): void {
    this.cancelled.emit();
  }

  protected textValue(format: TextFormat): string {
    return textSourceOf(this.state.draft(), format);
  }

  protected onTextInput(value: string): void {
    const format = this.state.draft().textFormat;
    this.state.patch(format === 'markdown' ? { markdown: value } : { html: value });
  }

  /** True when the other format also holds text, so the hint tells the teacher it is kept. */
  protected hasOtherFormatText(): boolean {
    const draft = this.state.draft();
    const other: TextFormat = draft.textFormat === 'markdown' ? 'html' : 'markdown';
    return !!textSourceOf(draft, other).trim();
  }

  protected canConvert(): boolean {
    return this.state.draft().markdown.trim().length > 0;
  }
}
