import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  output,
} from '@angular/core';

import {
  GenericButton,
  GenericCallout,
  GenericCheckbox,
  GenericInput,
  GenericModal,
  GenericOptionCard,
  GenericOptionCards,
  GenericSelect,
  GenericSelectOption,
} from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../../core/a11y/overlay-focus.directive';
import { I18nPort, TPipe } from '../../../../../core/i18n';

import {
  ComponentAddDiagnostic,
  ComponentAddField,
  ComponentAddIntent,
  ComponentAddTechnology,
  ComponentFunction,
  DISPLAY_NAME_MAX_LENGTH,
  ExistingComponentRef,
  displayNameError,
  isValidComponentName,
  normalizeDisplayName,
  isValidRootPath,
  normalizeRootPath,
  rootsOverlap,
  suggestComponentName,
  suggestRootPath,
} from '../../data-access/component-add.models';
import { ComponentAddStore } from '../../data-access/component-add.store';
import { WebStackOption } from '../../data-access/technology-selection.models';
import { WebStackSelectorComponent } from '../web-stack-selector/web-stack-selector.component';

const FUNCTIONS: readonly ComponentFunction[] = ['BACKEND', 'FRONTEND'];

/** i18n error key of each rejection code the owner of the composition reports; others are generic. */
const DIAGNOSTIC_KEY: Readonly<Record<string, string>> = {
  COMPONENT_ID_CONFLICT: 'nameTaken',
  ROOT_PATH_CONFLICT: 'rootTaken',
  FUNCTION_UNSUPPORTED: 'functionUnsupported',
  DISPLAY_NAME_INVALID: 'displayNameInvalid',
};

const ERROR_PREFIX = 'practicalAuthoringV2.componentAdd.errors.';

interface NameSource {
  readonly open: boolean;
  readonly id: string | null;
  readonly fn: ComponentFunction | null;
  readonly existing: readonly ExistingComponentRef[];
}

interface RootSource {
  readonly open: boolean;
  readonly fn: ComponentFunction | null;
  readonly existing: readonly ExistingComponentRef[];
}

interface StackSource {
  readonly open: boolean;
  readonly fn: ComponentFunction | null;
  readonly technologyId: string | null;
  readonly stacks: readonly WebStackOption[];
}

/**
 * "Agregar componente": asks which function (backend or frontend) and which technology a new
 * component has, plus its id and root folder. It only emits that intent; nothing about files,
 * templates or runtimes is decided here. The technologies come from the capability model and the
 * conflicts found by the owner of the composition arrive as `diagnostics`. Cancelling emits
 * `closed` and nothing else, so no draft changes.
 *
 * A backend component also picks its web stack: the stack already names the language and the
 * persistence, so it replaces a second persistence control instead of duplicating it. The example
 * endpoints are authoring only and never reach the composition document.
 */
@Component({
  selector: 'app-component-add-dialog',
  imports: [
    GenericButton,
    GenericCallout,
    GenericCheckbox,
    GenericInput,
    GenericModal,
    GenericOptionCards,
    GenericSelect,
    OverlayFocusDirective,
    TPipe,
    WebStackSelectorComponent,
  ],
  template: `
    <generic-modal
      size="md"
      [open]="open()"
      [dismissable]="!busy()"
      [title]="'practicalAuthoringV2.componentAdd.title' | t"
      [closeLabel]="'common.actions.close' | t"
      (closed)="closed.emit()"
    >
      <div class="dialog">
        <p class="description">{{ 'practicalAuthoringV2.componentAdd.description' | t }}</p>
        @if (unavailable()) {
          <generic-callout tone="warning" density="compact">
            <p>{{ unavailableText() }}</p>
          </generic-callout>
        }
        <generic-option-cards
          name="component-add-function"
          density="compact"
          [label]="'practicalAuthoringV2.componentAdd.function.label' | t"
          [options]="functionCards()"
          [value]="selectedFunction() ?? undefined"
          (valueChange)="chooseFunction($event)"
        />
        @if (stackChoices().length > 0) {
          <app-web-stack-selector
            size="sm"
            [stacks]="stackChoices()"
            [value]="stackId()"
            [disabled]="busy() || unavailable()"
            (chosen)="chooseStack($event)"
          />
        }
        <generic-select
          [label]="'practicalAuthoringV2.componentAdd.technology.label' | t"
          [options]="technologyOptions()"
          [disabled]="busy() || unavailable() || selectedFunction() === null"
          [required]="true"
          [hint]="technologyHint()"
          [error]="errorText('technology')"
          [value]="technologyId() ?? ''"
          (valueChange)="chooseTechnology($event)"
        />
        <div class="fields">
          <generic-input
            autocomplete="off"
            [label]="'practicalAuthoringV2.componentAdd.name.label' | t"
            [hint]="'practicalAuthoringV2.componentAdd.name.hint' | t"
            [required]="true"
            [disabled]="busy() || unavailable()"
            [error]="errorText('name')"
            [value]="name()"
            (valueChange)="editName($event)"
          />
          <generic-input
            autocomplete="off"
            [label]="'practicalAuthoringV2.componentAdd.rootPath.label' | t"
            [hint]="'practicalAuthoringV2.componentAdd.rootPath.hint' | t"
            [required]="true"
            [disabled]="busy() || unavailable()"
            [error]="errorText('rootPath')"
            [value]="rootPath()"
            (valueChange)="editRootPath($event)"
          />
          <generic-input
            autocomplete="off"
            [label]="'practicalAuthoringV2.componentAdd.displayName.label' | t"
            [hint]="'practicalAuthoringV2.componentAdd.displayName.hint' | t"
            [maxlength]="displayNameMaxLength"
            [disabled]="busy() || unavailable()"
            [error]="errorText('displayName')"
            [value]="displayName()"
            (valueChange)="editDisplayName($event)"
          />
        </div>
        <generic-checkbox
          [label]="'practicalAuthoringV2.componentAdd.exampleEndpoints.label' | t"
          [description]="'practicalAuthoringV2.componentAdd.exampleEndpoints.hint' | t"
          [disabled]="busy() || unavailable()"
          [checked]="includeExamples()"
          (checkedChange)="toggleExamples($event)"
        />
        @if (generalDiagnostic(); as key) {
          <generic-callout tone="danger" density="compact">
            <p>{{ key | t }}</p>
          </generic-callout>
        }
      </div>
      <div footer class="footer">
        <generic-button variant="ghost" [disabled]="busy()" (click)="closed.emit()">
          {{ 'common.actions.cancel' | t }}
        </generic-button>
        <generic-button variant="primary" [disabled]="busy() || unavailable()" (click)="submit()">
          {{
            (busy()
              ? 'practicalAuthoringV2.componentAdd.adding'
              : 'practicalAuthoringV2.componentAdd.add'
            ) | t
          }}
        </generic-button>
      </div>
    </generic-modal>
  `,
  styleUrl: './component-add-dialog.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ComponentAddDialogComponent {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private readonly i18n = inject(I18nPort);
  private readonly componentAdd = inject(ComponentAddStore);

  readonly open = input(false);
  /** Technologies of the capability model, available or not, in the order to show them. */
  readonly technologies = input<readonly ComponentAddTechnology[]>([]);
  /** Components already in the composition; new ids and roots are suggested around them. */
  readonly existingComponents = input<readonly ExistingComponentRef[]>([]);
  /** Rejections of the last intent, reported by the owner of the composition. */
  readonly diagnostics = input<readonly ComponentAddDiagnostic[]>([]);
  /** Text of why no component can be added right now; null when one can. */
  readonly unavailableReason = input<string | null>(null);
  /** The intent is being resolved: nothing can be edited, sent or dismissed. */
  readonly busy = input(false);

  /** The author's request, for the owner of the composition to resolve. */
  readonly add = output<ComponentAddIntent>();
  readonly closed = output<void>();
  /** A field changed, so the diagnostics of the previous intent no longer describe it. */
  readonly edited = output<void>();

  constructor() {
    // The capabilities the stack choice reads are asked for when the dialog opens, and a failed
    // read is retried then; a dialog nobody opened pays for nothing.
    effect(() => {
      if (this.open()) this.componentAdd.openStacks();
    });
  }

  /** Functions that have at least one available technology. */
  protected readonly enabledFunctions = computed(() =>
    FUNCTIONS.filter(fn => this.candidates(fn).length > 0),
  );

  protected readonly unavailable = computed(
    () => this.unavailableReason() !== null || this.enabledFunctions().length === 0,
  );

  protected readonly unavailableText = computed(() => {
    this.i18n.lang();
    return (
      this.unavailableReason() ?? this.i18n.t('practicalAuthoringV2.componentAdd.noTechnology')
    );
  });

  protected readonly selectedFunction = linkedSignal<
    { open: boolean; enabled: readonly ComponentFunction[] },
    ComponentFunction | null
  >({
    source: () => ({ open: this.open(), enabled: this.enabledFunctions() }),
    computation: (source, previous) =>
      previous?.value &&
      previous.source.open === source.open &&
      source.enabled.includes(previous.value)
        ? previous.value
        : (source.enabled[0] ?? null),
  });

  protected readonly technologyId = linkedSignal<
    { open: boolean; fn: ComponentFunction | null },
    string | null
  >({
    source: () => ({ open: this.open(), fn: this.selectedFunction() }),
    computation: (source, previous) => {
      const options = source.fn ? this.candidates(source.fn) : [];
      return previous?.value &&
        previous.source.open === source.open &&
        options.some(option => option.id === previous.value)
        ? previous.value
        : (options[0]?.id ?? null);
    },
  });

  /**
   * Web stacks the dialog offers: only a backend carries one, and only the stacks of a technology
   * the platform can create right now. The framework is chosen first because the stack already
   * names the language; each card names the persistence the stack carries, so there is no second
   * persistence control.
   */
  protected readonly stackChoices = computed<readonly WebStackOption[]>(() => {
    const fn = this.selectedFunction();
    if (fn !== 'BACKEND') return [];
    const offered = new Set(this.candidates(fn).map(technology => technology.id));
    return this.componentAdd.stackOptions().filter(stack => offered.has(stack.technologyId));
  });

  /**
   * The chosen stack, or null for none. It survives only while the chosen technology still backs it,
   * the same rule the creation flow applies: choosing another language drops it instead of hiding
   * it, so a stack the author did not pick again is never sent.
   */
  protected readonly stackId = linkedSignal<StackSource, string | null>({
    source: () => ({
      open: this.open(),
      fn: this.selectedFunction(),
      technologyId: this.technologyId(),
      stacks: this.componentAdd.stackOptions(),
    }),
    computation: (source, previous) => {
      const usable = (id: string | null): boolean =>
        id !== null &&
        source.fn === 'BACKEND' &&
        source.stacks.some(stack => stack.id === id && stack.technologyId === source.technologyId);
      return previous?.source.open === source.open && usable(previous.value)
        ? previous.value
        : null;
    },
  });

  /** Whether the component also asks for the example endpoints the template stages; off by default. */
  protected readonly includeExamples = linkedSignal<boolean, boolean>({
    source: this.open,
    computation: () => false,
  });

  /**
   * The components as values: a reload that delivers equivalent components (new array, same ids and
   * roots) is not a change, so it must not make the suggestions below recompute.
   */
  private readonly existingByValue = computed(() => this.existingComponents(), {
    equal: (a, b) =>
      a.length === b.length &&
      a.every((item, i) => item.id === b[i].id && item.rootPath === b[i].rootPath),
  });

  /**
   * Starts as a suggestion and follows it while the author has not typed. Once the author edits the
   * field it keeps the typed value until the dialog reopens or the function or technology changes.
   */
  protected readonly name = linkedSignal<NameSource, string>({
    source: () => ({
      open: this.open(),
      id: this.technologyId(),
      fn: this.selectedFunction(),
      existing: this.existingByValue(),
    }),
    computation: (source, previous) => {
      const suggest = (s: NameSource): string =>
        s.id && s.fn ? suggestComponentName(s.id, s.fn, s.existing) : '';
      const sameContext =
        previous?.source.open === source.open &&
        previous.source.id === source.id &&
        previous.source.fn === source.fn;
      return sameContext && previous.value !== suggest(previous.source)
        ? previous.value
        : suggest(source);
    },
  });

  /** Optional readable name the student sees; empty on every opening and never suggested. */
  protected readonly displayName = linkedSignal<boolean, string>({
    source: this.open,
    computation: () => '',
  });

  protected readonly displayNameMaxLength = DISPLAY_NAME_MAX_LENGTH;

  protected readonly rootPath = linkedSignal<RootSource, string>({
    source: () => ({
      open: this.open(),
      fn: this.selectedFunction(),
      existing: this.existingByValue(),
    }),
    computation: (source, previous) => {
      const suggest = (s: RootSource): string => (s.fn ? suggestRootPath(s.fn, s.existing) : '');
      const sameContext = previous?.source.open === source.open && previous.source.fn === source.fn;
      return sameContext && previous.value !== suggest(previous.source)
        ? previous.value
        : suggest(source);
    },
  });

  /** Local errors appear on the first try to send; reported ones are always shown. */
  private readonly attempted = linkedSignal<boolean, boolean>({
    source: this.open,
    computation: () => false,
  });

  protected readonly functionCards = computed<GenericOptionCard[]>(() => {
    this.i18n.lang();
    return FUNCTIONS.map(fn => {
      const enabled = this.enabledFunctions().includes(fn);
      return {
        value: fn,
        title: this.i18n.t(`practicalAuthoringV2.componentAdd.function.${fn}`),
        description: this.i18n.t(`practicalAuthoringV2.componentAdd.function.${fn}Hint`),
        disabled: !enabled,
        disabledReason: enabled
          ? undefined
          : this.i18n.t('practicalAuthoringV2.componentAdd.function.none'),
      };
    });
  });

  private readonly forFunction = computed(() => {
    const fn = this.selectedFunction();
    return fn ? this.technologies().filter(tech => tech.functions.includes(fn)) : [];
  });

  protected readonly technologyOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return this.forFunction().map(tech => ({
      value: tech.id,
      label: tech.available
        ? tech.name
        : this.i18n.t('practicalAuthoringV2.componentAdd.technology.unavailable', {
            name: tech.name,
          }),
      disabled: !tech.available,
    }));
  });

  /** Why each unavailable technology of the chosen function cannot be picked. */
  protected readonly technologyHint = computed(() => {
    this.i18n.lang();
    return this.forFunction()
      .filter(tech => !tech.available)
      .map(tech =>
        this.i18n.t('practicalAuthoringV2.componentAdd.technology.reason', {
          name: tech.name,
          reason:
            tech.reason ?? this.i18n.t('practicalAuthoringV2.componentAdd.technology.noReason'),
        }),
      )
      .join(' ');
  });

  private readonly localErrors = computed<Partial<Record<ComponentAddField, string>>>(() => {
    const errors: Partial<Record<ComponentAddField, string>> = {};
    const existing = this.existingComponents();
    const name = this.name().trim();
    const root = this.rootPath();
    if (!this.technologyId()) errors.technology = 'required';
    if (name.length === 0) errors.name = 'required';
    else if (!isValidComponentName(name)) errors.name = 'invalidName';
    else if (existing.some(component => component.id === name)) errors.name = 'nameTaken';
    const displayNameIssue = displayNameError(this.displayName());
    if (displayNameIssue) errors.displayName = displayNameIssue;
    if (normalizeRootPath(root).length === 0) errors.rootPath = 'required';
    else if (!isValidRootPath(root)) errors.rootPath = 'invalidRoot';
    else if (existing.some(component => rootsOverlap(component.rootPath, root))) {
      errors.rootPath = 'rootTaken';
    }
    return errors;
  });

  /** A rejection that is about no field in particular is said in one callout. */
  protected readonly generalDiagnostic = computed(() => {
    const general = this.diagnostics().find(item => item.field === null);
    return general ? `${ERROR_PREFIX}${DIAGNOSTIC_KEY[general.code] ?? 'generic'}` : null;
  });

  protected errorText(field: ComponentAddField): string {
    this.i18n.lang();
    const reported = this.diagnostics().find(item => item.field === field);
    const code = reported
      ? (DIAGNOSTIC_KEY[reported.code] ?? 'generic')
      : this.attempted()
        ? this.localErrors()[field]
        : undefined;
    return code ? this.i18n.t(`${ERROR_PREFIX}${code}`) : '';
  }

  protected chooseFunction(value: string | undefined): void {
    const fn = FUNCTIONS.find(candidate => candidate === value);
    if (!fn || this.busy()) return;
    this.selectedFunction.set(fn);
    this.edited.emit();
  }

  protected chooseTechnology(value: string): void {
    if (this.busy()) return;
    this.technologyId.set(value || null);
    this.edited.emit();
  }

  protected chooseStack(id: string | null): void {
    if (this.busy()) return;
    const stack = id === null ? null : this.stackChoices().find(option => option.id === id);
    if (id !== null && !stack) return;
    // The stack already names the language it runs, so picking the framework picks the
    // technology. Clearing the stack leaves the technology where the author left it.
    if (stack) this.technologyId.set(stack.technologyId);
    this.stackId.set(id);
    this.edited.emit();
  }

  protected toggleExamples(value: boolean): void {
    if (this.busy()) return;
    this.includeExamples.set(value);
    this.edited.emit();
  }

  protected editName(value: string): void {
    this.name.set(value);
    this.edited.emit();
  }

  protected editDisplayName(value: string): void {
    this.displayName.set(value);
    this.edited.emit();
  }

  protected editRootPath(value: string): void {
    this.rootPath.set(value);
    this.edited.emit();
  }

  protected submit(): void {
    if (this.busy() || this.unavailable()) return;
    this.attempted.set(true);
    const fn = this.selectedFunction();
    const technologyId = this.technologyId();
    if (!fn || !technologyId || Object.keys(this.localErrors()).length > 0) {
      this.focusInvalidField();
      return;
    }
    const stackId = this.stackId();
    // An empty name is omitted: it never travels as "" nor null.
    const displayName = normalizeDisplayName(this.displayName());
    this.add.emit({
      technologyId,
      function: fn,
      name: this.name().trim(),
      rootPath: normalizeRootPath(this.rootPath()),
      ...(displayName ? { displayName } : {}),
      ...(stackId ? { stackId } : {}),
      ...(this.includeExamples() ? { includeExamples: true } : {}),
    });
  }

  private candidates(fn: ComponentFunction): readonly ComponentAddTechnology[] {
    return this.technologies().filter(tech => tech.available && tech.functions.includes(fn));
  }

  /** The button holds the focus: hand it to the field the message is about. */
  private focusInvalidField(): void {
    afterNextRender(
      () => {
        const root = this.host.nativeElement;
        (
          root.querySelector<HTMLElement>('[aria-invalid="true"]') ??
          root.querySelector<HTMLElement>('input, select')
        )?.focus();
      },
      { injector: this.injector },
    );
  }
}
