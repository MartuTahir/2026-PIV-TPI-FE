import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { DomSanitizer, type SafeResourceUrl } from '@angular/platform-browser';

import {
  GenericButton,
  GenericButtonStyle,
  GenericCallout,
  GenericCheckbox,
  GenericDateField,
  GenericFileModal,
  GenericIcon,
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
  CONTENT_FILE_ACCEPT,
  MAX_CONTENT_FILE_MB,
} from '../../../courses/data-access/course-content.models';
import {
  RESOURCE_KINDS,
  ResourceWizardState,
  availabilityLabel,
  dayText,
  formatFileSize,
  importFormatOf,
  isYouTubeNoCookieEmbed,
  requirementLabel,
  textPreviewHtml,
  textSourceOf,
  type AvailabilityKind,
  type ContentIssue,
  type RequirementGroup,
  type RequirementKind,
  type ResourceKind,
  type TextFormat,
  type WizardPanelRow,
  type WizardStep,
  type WizardSubmission,
} from './resource-wizard.state';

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

interface RadioChoice<T extends string> {
  readonly value: T;
  readonly title: string;
  readonly description: string;
}

/**
 * Wizard that adds one resource to a unit: a fixed-height screen with a three-step stepper. The
 * parent gives it the unit (its rows and the resources a requirement can pick) and listens to
 * `submitted`; it reports back through `busy` and `errorMessage`.
 */
@Component({
  selector: 'app-resource-wizard',
  imports: [
    GenericButton,
    GenericButtonStyle,
    GenericCallout,
    GenericCheckbox,
    GenericDateField,
    GenericFileModal,
    GenericIcon,
    GenericInput,
    GenericOptionCards,
    GenericSegmented,
    GenericTextarea,
    NgTemplateOutlet,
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

  /** Name of the unit the resource goes into: the panel and the final button name it. */
  readonly unitTitle = input('');
  /** Title of the resource the new one follows in its unit; null when the unit has none. */
  readonly previousTitle = input<string | null>(null);
  /** The rows of the unit as the list shows them, before the new resource. */
  readonly panelRows = input<readonly WizardPanelRow[]>([]);
  /** The resources the requirement can pick, unit by unit. */
  readonly requirementGroups = input<readonly RequirementGroup[]>([]);
  /** The alta is in flight: the final button waits and nothing else can be sent. */
  readonly busy = input(false);
  /** Why the last alta failed; the final button stays so it can be tried again. */
  readonly errorMessage = input('');

  /** The wizard's output: the resource, its availability and its requirement, all valid. */
  readonly submitted = output<WizardSubmission>();
  readonly cancelled = output<void>();

  /** Public so the parent and the specs can read the step and the draft. */
  readonly state = new ResourceWizardState();
  protected readonly filePickerOpen = signal(false);
  protected readonly importPickerOpen = signal(false);
  /** Search of the «Recursos que elijo» list. */
  protected readonly requirementSearch = signal('');

  protected readonly steps = STEP_KEYS.map((key, index) => ({
    number: (index + 1) as WizardStep,
    key,
  }));
  protected readonly resourceFileAccept = CONTENT_FILE_ACCEPT;
  protected readonly textImportAccept = TEXT_IMPORT_ACCEPT;
  protected readonly resourceFileMaxMb = MAX_CONTENT_FILE_MB;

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

  /** The three ways a resource can be visible, worded as the boceto does. */
  protected readonly availabilityChoices = computed<RadioChoice<AvailabilityKind>[]>(() => {
    this.i18n.lang();
    return [
      {
        value: 'always',
        title: this.i18n.t('resourceWizard.availability.always'),
        description: this.i18n.t('resourceWizard.availability.alwaysHint'),
      },
      {
        value: 'from',
        title: this.i18n.t('resourceWizard.availability.from'),
        description: this.i18n.t('resourceWizard.availability.fromHint'),
      },
      {
        value: 'range',
        title: this.i18n.t('resourceWizard.availability.range'),
        description: this.i18n.t('resourceWizard.availability.rangeHint'),
      },
    ];
  });

  /** The three requirements, worded as the boceto does. */
  protected readonly requirementChoices = computed<RadioChoice<RequirementKind>[]>(() => {
    this.i18n.lang();
    return [
      {
        value: 'order',
        title: this.i18n.t('resourceWizard.requirements.order'),
        description: this.i18n.t('resourceWizard.requirements.orderHint'),
      },
      {
        value: 'none',
        title: this.i18n.t('resourceWizard.requirements.none'),
        description: this.i18n.t('resourceWizard.requirements.noneHint'),
      },
      {
        value: 'pick',
        title: this.i18n.t('resourceWizard.requirements.pick'),
        description: this.i18n.t('resourceWizard.requirements.pickHint'),
      },
    ];
  });

  /** The requirement groups filtered by the search, without the empty ones. */
  protected readonly visibleGroups = computed<RequirementGroup[]>(() => {
    const query = this.requirementSearch().trim().toLowerCase();
    return this.requirementGroups()
      .map(group => ({
        ...group,
        options: group.options.filter(
          option => !query || option.title.toLowerCase().includes(query),
        ),
      }))
      .filter(group => group.options.length > 0);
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

  protected readonly availabilityValues: readonly string[] = ['always', 'from', 'range'];
  protected readonly requirementValues: readonly string[] = ['order', 'none', 'pick'];

  protected readonly locale = computed(() => this.i18n.locale());

  /** What the dates say in words, under the date fields: the boceto's «Lo ven del … al …». */
  protected readonly availabilitySummary = computed(() => {
    this.i18n.lang();
    const availability = this.state.availability();
    const t = (key: string, params?: Record<string, string | number>): string =>
      this.i18n.t(key, params);
    if (availability.kind === 'always') return t('resourceWizard.availability.summary.always');
    if (availability.kind === 'from') {
      return availability.from
        ? t('resourceWizard.availability.summary.from', { date: dayText(availability.from) })
        : t('resourceWizard.availability.summary.fromEmpty');
    }
    if (!availability.from || !availability.to || availability.to < availability.from) {
      return t('resourceWizard.availability.summary.rangeEmpty');
    }
    const from = dayText(availability.from);
    const to = dayText(availability.to);
    const days = dayCount(availability.from, availability.to);
    return days === 1
      ? t('resourceWizard.availability.summary.rangeOne', { from, to })
      : t('resourceWizard.availability.summary.range', { from, to, days });
  });

  /** The new resource as the panel shows it while it is being written. */
  protected readonly newPanelRow = computed<WizardPanelRow>(() => {
    const draft = this.state.draft();
    const availability = this.state.availability();
    const requirement = this.state.requirement();
    const previousTitle = this.previousTitle();
    this.i18n.lang();
    return {
      id: 'new',
      title: draft.title.trim() || this.i18n.t('resourceWizard.panel.untitled'),
      icon: draft.kind ? KIND_ICON[draft.kind] : 'book',
      availability: availabilityLabel(availability, (key, params) => this.i18n.t(key, params)),
      requirement: requirementLabel(
        requirement,
        previousTitle ? { title: previousTitle } : null,
        id => this.titleOfPicked(id),
        (key, params) => this.i18n.t(key, params),
      ),
    };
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

  protected setAvailabilityKind(value: string): void {
    const kind = this.availabilityChoices().find(choice => choice.value === value)?.value;
    if (kind) this.state.setAvailability({ kind });
  }

  protected setRequirementKind(value: string): void {
    const kind = this.requirementChoices().find(choice => choice.value === value)?.value;
    if (kind) this.state.setRequirementKind(kind);
  }

  /**
   * Arrows move between the options of a radio group and select the one reached, as the radio
   * pattern asks. The option is found by its value inside the group.
   */
  protected onRadioKeydown(event: KeyboardEvent, values: readonly string[], current: string): void {
    const direction = radioDirection(event.key);
    if (!direction) return;
    event.preventDefault();
    const index = values.indexOf(current);
    const next = values[(index + direction + values.length) % values.length];
    const group = (event.currentTarget as HTMLElement).closest('[role="radiogroup"]');
    const target = group?.querySelector<HTMLButtonElement>(`[data-value="${next}"]`);
    target?.focus();
    target?.click();
  }

  protected isPicked(id: string): boolean {
    return this.state.requirement().picked.includes(id);
  }

  protected togglePicked(id: string, picked: boolean): void {
    this.state.togglePicked(id, picked);
  }

  protected onRequirementSearch(value: string): void {
    this.requirementSearch.set(value);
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

  /** The final button: one submission when the three steps are valid, nothing while it is in flight. */
  protected finish(): void {
    if (this.busy()) return;
    const submission = this.state.submission();
    if (!submission) {
      focusFirstInvalid(this.host.nativeElement, this.injector);
      return;
    }
    this.submitted.emit(submission);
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

  /** Why the availability cannot go on, shown after the first attempt to leave the step. */
  protected availabilityError(): string {
    if (!this.state.availabilityErrorsShown()) return '';
    this.i18n.lang();
    const problem = this.state.availabilityProblem();
    if (problem === 'from-missing') {
      return this.i18n.t('resourceWizard.availability.errors.fromMissing');
    }
    if (problem === 'range-missing') {
      return this.i18n.t('resourceWizard.availability.errors.rangeMissing');
    }
    if (problem === 'range-order') {
      return this.i18n.t('resourceWizard.availability.errors.rangeOrder');
    }
    return '';
  }

  protected requirementError(): string {
    if (!this.state.requirementErrorsShown() || !this.state.requirementProblem()) return '';
    return this.i18n.t('resourceWizard.requirements.errors.pickEmpty');
  }

  /** Message next to the final button: a failed alta, or what the current step still needs. */
  protected footMessage(): string {
    this.i18n.lang();
    if (this.errorMessage()) return this.errorMessage();
    if (this.state.step() === 1 && this.state.contentErrorsShown() && !this.state.contentValid()) {
      return this.i18n.t('resourceWizard.errors.stepContent');
    }
    if (this.state.step() === 2 && this.availabilityError()) {
      return this.i18n.t('resourceWizard.errors.stepAvailability');
    }
    if (this.state.step() === 3 && this.requirementError()) {
      return this.i18n.t('resourceWizard.errors.stepRequirements');
    }
    return '';
  }

  /** Count of the resources picked, in words. */
  protected pickedText(): string {
    this.i18n.lang();
    const count = this.state.requirement().picked.length;
    if (count === 0) return this.i18n.t('resourceWizard.requirements.noneChosen');
    return this.i18n.t('resourceWizard.requirements.chosen', { count });
  }

  /** Label of the final button: it names the unit, and says it waits while the alta runs. */
  protected finishLabel(): string {
    this.i18n.lang();
    if (this.busy()) return this.i18n.t('resourceWizard.actions.adding');
    return this.i18n.t('resourceWizard.actions.finish', { unit: this.unitTitle() });
  }

  protected stepOf(step: WizardStep): string {
    this.i18n.lang();
    return this.i18n.t('resourceWizard.stepOf', { step, total: 3 });
  }

  private titleOfPicked(id: string): string {
    for (const group of this.requirementGroups()) {
      const option = group.options.find(item => item.id === id);
      if (option) return option.title;
    }
    return id;
  }
}

/** Days in a range of two `yyyy-mm-dd` days, both ends counted. */
function dayCount(from: string, to: string): number {
  const day = 864e5;
  return Math.round((Date.parse(to) - Date.parse(from)) / day) + 1;
}

function radioDirection(key: string): 1 | -1 | 0 {
  if (key === 'ArrowDown' || key === 'ArrowRight') return 1;
  if (key === 'ArrowUp' || key === 'ArrowLeft') return -1;
  return 0;
}
