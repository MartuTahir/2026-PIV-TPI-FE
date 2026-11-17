import { CdkDrag, CdkDragDrop, CdkDropList, moveItemInArray } from '@angular/cdk/drag-drop';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  computed,
  inject,
  linkedSignal,
  signal,
  viewChild,
} from '@angular/core';

import {
  GenericButton,
  GenericCallout,
  GenericCard,
  GenericCheckbox,
  GenericInput,
  GenericSelect,
  GenericSelectOption,
  GenericSkeleton,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import { LlmRemoveProviderModalComponent } from '../../../admin/slices/09-llm-providers/ui/llm-remove-provider-modal/llm-remove-provider-modal.component';
import { AssistantKeyFacade } from '../../data-access/assistant-key.facade';
import { AssistantKeyCoursesComponent } from '../../ui/assistant-key-courses/assistant-key-courses.component';
import { AssistantKeyItemComponent } from '../../ui/assistant-key-item/assistant-key-item.component';

/**
 * Perfil → Mi key de IA: the student stores their own key, one per provider some of their courses
 * admits, says which is the primary and which the backup, and sees which key each course will use.
 *
 * The key is write-only and this page never keeps it: there is no signal, form or field with its
 * value. It lives only in the `GenericInput` while the person types; it is read from there when
 * they submit, handed to the facade and cleared from the input right away, and also when the
 * provider changes and when the view is destroyed.
 */
@Component({
  selector: 'app-assistant-key-page',
  imports: [
    AssistantKeyCoursesComponent,
    AssistantKeyItemComponent,
    CdkDrag,
    CdkDropList,
    GenericButton,
    GenericCallout,
    GenericCard,
    GenericCheckbox,
    GenericInput,
    GenericSelect,
    GenericSkeleton,
    GenericTitle,
    LlmRemoveProviderModalComponent,
    TPipe,
  ],
  templateUrl: './assistant-key-page.component.html',
  styleUrl: './assistant-key-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AssistantKeyPageComponent implements OnDestroy {
  protected readonly facade = inject(AssistantKeyFacade);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  /** The key input of the kit: the only place the typed key lives. */
  private readonly keyInput = viewChild(GenericInput);

  protected readonly provider = linkedSignal(
    () => this.facade.offeredProviders()[0]?.provider ?? '',
  );
  protected readonly consentAccepted = signal(false);
  /** Provider whose key the delete confirmation is about; empty when it is closed. */
  protected readonly deleteTarget = signal('');

  protected readonly providerOptions = computed<GenericSelectOption[]>(() =>
    this.facade.offeredProviders().map(item => ({ value: item.provider, label: item.label })),
  );
  protected readonly storedKey = computed(() => this.facade.keyOf(this.provider()));
  protected readonly busy = computed(() => this.facade.busy() !== null);
  /** Only a yes/no about the input, never its content. */
  private readonly hasKey = computed(() => (this.keyInput()?.value() ?? '').trim().length > 0);
  /** Prefix the selected provider's key must start with; `null` when the backend does not validate it. */
  protected readonly keyPrefix = computed(() => this.facade.prefixOf(this.provider()));
  /** Only a yes/no: the typed key starts with something other than the provider's prefix. */
  protected readonly prefixMismatch = computed(() => {
    const prefix = this.keyPrefix();
    const typed = (this.keyInput()?.value() ?? '').trim();
    return prefix !== null && typed.length > 0 && !typed.startsWith(prefix);
  });
  /** Retention of what the selected provider receives, to word what the student consents to. */
  protected readonly retentionClass = computed(() => this.facade.retentionOf(this.provider()));
  protected readonly providerLabel = computed(() => this.facade.labelOf(this.provider()));
  /** Courses of the student where no key can be used, with the reason they give. */
  protected readonly coursesWithoutByok = computed(
    () => this.facade.courses().filter(course => course.byokAvailable === false).length,
  );
  protected readonly canSave = computed(
    () =>
      this.consentAccepted() &&
      this.hasKey() &&
      !this.prefixMismatch() &&
      !this.busy() &&
      this.provider() !== '',
  );
  protected readonly canTest = computed(
    () =>
      (this.hasKey() || this.storedKey() !== undefined) && !this.busy() && this.provider() !== '',
  );
  protected readonly deleteLabel = computed(() => this.facade.labelOf(this.deleteTarget()));
  protected readonly labelOf = (provider: string): string => this.facade.labelOf(provider);

  /** With one provider admitted there is nothing for a backup key to be of. */
  protected readonly singleProvider = computed(() => this.facade.offeredProviders().length === 1);

  constructor() {
    this.facade.load();
    this.facade.loadCourses();
  }

  ngOnDestroy(): void {
    this.clearKey();
  }

  protected selectProvider(provider: string): void {
    this.provider.set(provider);
    // The consent tells what a provider does with the data, so it is given again per provider.
    this.consentAccepted.set(false);
    this.clearKey();
  }

  protected save(): void {
    if (!this.canSave()) return;
    this.facade.save(this.provider(), this.keyInput()?.value() ?? '', this.consentAccepted());
    this.clearKey();
  }

  protected test(): void {
    if (!this.canTest()) return;
    this.facade.test(this.provider(), this.keyInput()?.value() ?? '');
    this.clearKey();
  }

  protected testStored(provider: string): void {
    this.facade.test(provider, '');
  }

  /** "Reemplazar key" in a card: pick that provider and put the cursor in the key field. */
  protected rotate(provider: string): void {
    this.selectProvider(provider);
    this.host.nativeElement.querySelector<HTMLInputElement>('generic-input input')?.focus();
  }

  protected drop(event: CdkDragDrop<unknown>): void {
    this.move(event.previousIndex, event.currentIndex);
  }

  protected move(from: number, to: number): void {
    const providers = this.facade.keys().map(key => key.provider);
    if (to < 0 || to >= providers.length || from === to) return;
    moveItemInArray(providers, from, to);
    this.facade.reorder(providers);
  }

  protected promote(provider: string): void {
    const rest = this.facade.keys().filter(key => key.provider !== provider);
    this.facade.reorder([provider, ...rest.map(key => key.provider)]);
  }

  protected courseCount(provider: string): number {
    return this.facade
      .courses()
      .filter(course => course.levels.some(level => level.provider === provider)).length;
  }

  protected askDelete(provider: string): void {
    this.deleteTarget.set(provider);
  }

  protected confirmDelete(): void {
    this.facade.remove(this.deleteTarget());
    this.deleteTarget.set('');
  }

  private clearKey(): void {
    this.keyInput()?.value.set('');
  }
}
