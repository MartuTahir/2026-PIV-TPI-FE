import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  output,
  signal,
} from '@angular/core';

import {
  GenericCallout,
  GenericCheckbox,
  GenericInput,
  GenericSelect,
  GenericSelectOption,
} from '@2026-p4-fe/ui';

import { I18nPort } from '../../../../../../core/i18n';
import { TPipe } from '../../../../../../core/i18n/t.pipe';
import { HelpHintComponent } from '../../../../../../core/ui/help-hint/help-hint.component';
import { METHODS_CARD_TYPE_ID } from '../../data-access/cards/test-card.model';
import {
  MethodsError,
  validateClassMethods,
} from '../../data-access/test-tree/class-methods-validation';
import { parseMethodList } from '../../data-access/test-tree/java-names';
import { TestClass, TestTreeStatus } from '../../data-access/test-tree/test-tree.models';
import { AUTO_GRADING_HELP_TOPICS } from '../../help-topics';

let nextSelectorId = 0;

/**
 * Presentational class and methods picker of one test card (HU-8.3-T6). With a test tree it offers
 * the classes in a select and their methods as checkboxes; without one (manual mode) both are typed.
 * It validates like the Sandbox and emits the new class or method list; the container stores them.
 */
@Component({
  selector: 'app-class-methods-selector',
  standalone: true,
  imports: [GenericCallout, GenericCheckbox, GenericInput, GenericSelect, HelpHintComponent, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './class-methods-selector.component.html',
  styleUrl: './class-methods-selector.component.css',
})
export class ClassMethodsSelectorComponent {
  private readonly i18n = inject(I18nPort);
  protected readonly help = AUTO_GRADING_HELP_TOPICS;

  readonly treeStatus = input<TestTreeStatus>('manual');
  readonly classes = input<readonly TestClass[]>([]);
  /** Whether the card selects specific methods; otherwise it selects the whole class. */
  readonly selectsMethods = input(false);
  readonly className = input('');
  readonly methods = input<readonly string[]>([]);
  /** Sandbox error text of `select.classes` (HU-8.3-T9); a local error is shown instead. */
  readonly classServerError = input('');
  /** Sandbox error text of `select.methods` (HU-8.3-T9); a local error is shown instead. */
  readonly methodsServerError = input('');
  readonly allTouched = input(true);

  private readonly touchedFields = signal<Set<string>>(new Set());

  markTouched(field: string): void {
    this.touchedFields.update(s => new Set(s).add(field));
  }

  isTouched(field: string): boolean {
    return this.allTouched() || this.touchedFields().has(field);
  }

  readonly classNameChange = output<string>();
  readonly methodsChange = output<readonly string[]>();

  readonly methodsErrorId = `class-methods-selector-${nextSelectorId++}-methods-error`;

  readonly errors = computed(() =>
    validateClassMethods(
      {
        typeId: this.selectsMethods() ? METHODS_CARD_TYPE_ID : 'class',
        className: this.className(),
        methods: this.methods(),
      },
      { status: this.treeStatus(), classes: this.classes() },
    ),
  );

  /** Classes of the tree, plus the current class when it is no longer there, so it is kept. */
  readonly classOptions = computed<GenericSelectOption[]>(() => {
    const options = this.classes().map(testClass => ({
      value: testClass.name,
      label: testClass.name,
    }));
    const current = this.className();
    if (current !== '' && !options.some(option => option.value === current)) {
      options.push({ value: current, label: current });
    }
    return options;
  });

  /** Methods of the chosen class in the tree. */
  readonly classMethods = computed<readonly string[]>(
    () => this.classes().find(testClass => testClass.name === this.className())?.methods ?? [],
  );

  /**
   * Chosen methods, updated right away on each toggle so quick toggles before the next render do
   * not overwrite each other; it follows the `methods` input whenever that changes.
   */
  readonly chosenMethods = linkedSignal<readonly string[]>(() => this.methods());

  /** Chosen methods the class no longer has; shown checked so they can be unchecked. */
  readonly goneMethods = computed(() =>
    this.chosenMethods().filter(method => !this.classMethods().includes(method)),
  );

  readonly chosenCount = computed(
    () => this.classMethods().filter(method => this.chosenMethods().includes(method)).length,
  );

  readonly classError = computed(() => {
    this.i18n.lang();
    const error = this.errors().className;
    if (error === null || (error === 'required' && !this.isTouched('className'))) {
      return '';
    }
    const key = { required: 'classRequired', invalid: 'classInvalid', notInTree: 'classNotInTree' };
    return this.i18n.t(`autoGrading.testTree.errors.${key[error]}`);
  });

  readonly classHint = computed(() => {
    this.i18n.lang();
    return this.treeStatus() === 'tree' && this.classMethods().length > 0
      ? this.i18n.t('autoGrading.testTree.foundInRepo')
      : '';
  });

  readonly methodsError = computed(() => {
    this.i18n.lang();
    const methodErrors = this.errors().methods.filter(
      err => err.code !== 'required' || this.isTouched('methods'),
    );
    return methodErrors.map(error => this.methodsErrorText(error)).join(' ');
  });

  /** Error shown under the class control: the local one first, else the Sandbox one. */
  readonly shownClassError = computed(() => this.classError() || this.classServerError());

  /** Error shown under the methods: the local one first, else the Sandbox one. */
  readonly shownMethodsError = computed(() => this.methodsError() || this.methodsServerError());

  /** Typed method list; keeps what the user wrote while it still parses to the stored methods. */
  readonly methodsText = linkedSignal<readonly string[], string>({
    source: this.methods,
    computation: (methods, previous) =>
      previous && sameList(parseMethodList(previous.value).methods, methods)
        ? previous.value
        : methods.join(', '),
  });

  /**
   * Emits the chosen class; with a tree, the methods of the previous class no longer apply.
   * @param className the selected or typed class
   */
  onClassChange(className: string): void {
    this.markTouched('className');
    this.classNameChange.emit(className);
    if (this.treeStatus() === 'tree' && this.methods().length > 0) {
      this.methodsChange.emit([]);
    }
  }

  /**
   * Emits the methods after toggling one, in tree order; methods outside the tree are kept last.
   * @param method the toggled method
   * @param checked whether it is now chosen
   */
  onMethodToggle(method: string, checked: boolean): void {
    this.markTouched('methods');
    const chosen = new Set(this.chosenMethods());
    if (checked) {
      chosen.add(method);
    } else {
      chosen.delete(method);
    }
    const inTree = this.classMethods().filter(name => chosen.has(name));
    const outsideTree = [...chosen].filter(name => !this.classMethods().includes(name));
    const next = [...inTree, ...outsideTree];
    this.chosenMethods.set(next);
    this.methodsChange.emit(next);
  }

  /**
   * Keeps the typed text and emits the parsed method list.
   * @param text comma-separated method names
   */
  onMethodsTyped(text: string): void {
    this.markTouched('methods');
    this.methodsText.set(text);
    this.methodsChange.emit(parseMethodList(text).methods);
  }

  private methodsErrorText(error: MethodsError): string {
    const key = error.code === 'required' ? 'methodsRequired' : error.code;
    return this.i18n.t(`autoGrading.testTree.errors.${key}`, { name: error.name ?? '' });
  }
}

function sameList(left: readonly string[], right: readonly string[]): boolean {
  return left.length === right.length && left.every((value, index) => value === right[index]);
}
