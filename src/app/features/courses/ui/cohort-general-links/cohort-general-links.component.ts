import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';

import { GenericButton, GenericIcon, GenericInput } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';

import { CourseGeneralLink } from '../../data-access/cohort-settings.models';

/** Maximum character length allowed for a general link's description. */
export const MAX_LINK_DESCRIPTION_LENGTH = 150;

/**
 * Presentational component to manage and display course general links
 * (e.g. Discord, Drive, WhatsApp, YouTube) with name, description, and link.
 */
@Component({
  selector: 'app-cohort-general-links',
  standalone: true,
  imports: [GenericButton, GenericIcon, GenericInput, TPipe],
  templateUrl: './cohort-general-links.component.html',
  styleUrl: './cohort-general-links.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CohortGeneralLinksComponent {
  private readonly i18n = inject(I18nPort);

  readonly maxDescriptionLength = MAX_LINK_DESCRIPTION_LENGTH;
  readonly links = input<CourseGeneralLink[]>([]);
  readonly disabled = input<boolean>(false);

  readonly linksChange = output<CourseGeneralLink[]>();
  /**
   * Whether the open form holds text that is not in the list yet. The list is what gets saved,
   * so the page counts it as an unsaved change.
   */
  readonly draftChange = output<boolean>();

  protected readonly isFormOpen = signal<boolean>(false);
  protected readonly editingIndex = signal<number | null>(null);

  protected readonly formName = signal<string>('');
  protected readonly formDescription = signal<string>('');
  protected readonly formUrl = signal<string>('');
  protected readonly formError = signal<string>('');

  private readonly hasDraft = computed(() => {
    if (!this.isFormOpen()) return false;
    const index = this.editingIndex();
    const original = index === null ? undefined : this.links()[index];
    const typed = [this.formName(), this.formDescription(), this.formUrl()].map(text =>
      text.trim(),
    );
    const before = original
      ? [original.name, original.description, original.url].map(text => text.trim())
      : ['', '', ''];
    return typed.some((text, i) => text !== before[i]);
  });

  constructor() {
    effect(() => this.draftChange.emit(this.hasDraft()));
  }

  openAddForm(): void {
    if (this.disabled()) return;
    this.editingIndex.set(null);
    this.formName.set('');
    this.formDescription.set('');
    this.formUrl.set('');
    this.formError.set('');
    this.isFormOpen.set(true);
  }

  openEditForm(index: number): void {
    if (this.disabled()) return;
    const current = this.links()[index];
    if (!current) return;
    this.editingIndex.set(index);
    this.formName.set(current.name);
    this.formDescription.set(current.description);
    this.formUrl.set(current.url);
    this.formError.set('');
    this.isFormOpen.set(true);
  }

  closeForm(): void {
    this.isFormOpen.set(false);
    this.editingIndex.set(null);
    this.formError.set('');
  }

  saveLink(): void {
    if (this.disabled()) return;

    const name = this.formName().trim();
    const description = this.formDescription().trim();
    let url = this.formUrl().trim();

    if (!name) {
      this.formError.set(this.i18n.t('courses.links.nameRequired'));
      return;
    }

    if (description.length > MAX_LINK_DESCRIPTION_LENGTH) {
      this.formError.set(
        this.i18n.t('courses.links.descriptionTooLong', { max: MAX_LINK_DESCRIPTION_LENGTH }),
      );
      return;
    }

    if (!url) {
      this.formError.set(this.i18n.t('courses.links.urlRequired'));
      return;
    }

    if (!/^https?:\/\//i.test(url)) {
      url = `https://${url}`;
    }

    const currentLinks = [...this.links()];
    const index = this.editingIndex();

    if (index !== null && index >= 0 && index < currentLinks.length) {
      currentLinks[index] = {
        ...currentLinks[index],
        name,
        description,
        url,
      };
    } else {
      currentLinks.push({
        id: `link-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
        name,
        description,
        url,
      });
    }

    this.linksChange.emit(currentLinks);
    this.closeForm();
  }

  deleteLink(index: number): void {
    if (this.disabled()) return;
    const currentLinks = this.links().filter((_, i) => i !== index);
    this.linksChange.emit(currentLinks);
  }
}
