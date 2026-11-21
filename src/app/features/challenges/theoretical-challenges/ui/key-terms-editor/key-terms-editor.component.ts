import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  linkedSignal,
  output,
  signal,
} from '@angular/core';

import { GenericBadge, GenericButton, GenericCallout, GenericInput } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../../core/i18n';
import {
  KEY_TERM_MAX_LENGTH,
  KeyTerm,
  MAX_KEY_TERMS,
  MAX_SYNONYMS,
} from '../../data-access/corrector-inputs.models';

/**
 * The key terms of an open question, as the professor adjusts them while grading (llm 4.109.0):
 * remove a term that does not matter, add one the corrector missed, and give a term the other
 * words that count as it. Saving applies them to every answer of the question.
 *
 * Presentational (AGENTS.md §2): the page reads and saves the terms and tells how it went.
 */
@Component({
  selector: 'app-key-terms-editor',
  imports: [GenericBadge, GenericButton, GenericCallout, GenericInput, TPipe],
  templateUrl: './key-terms-editor.component.html',
  styleUrl: './key-terms-editor.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class KeyTermsEditorComponent {
  /** The terms the editor starts with: the kept ones, or the ones of the suggestion. */
  readonly initial = input.required<readonly KeyTerm[]>();
  /** Whether the terms are the professor's own (else they come from the suggestion). */
  readonly own = input(false);
  /** The save is on its way. */
  readonly saving = input(false);
  /** Why the last save failed, if it did. */
  readonly error = input('');

  /** The terms to keep for every answer of the question. */
  readonly saved = output<KeyTerm[]>();
  /** The professor closes the editor without saving. */
  readonly cancelled = output<void>();

  /** The terms being edited. */
  protected readonly terms = linkedSignal(() =>
    this.initial().map(term => ({ term: term.term, synonyms: [...term.synonyms] })),
  );
  /** What is typed in the field of a new term. */
  protected readonly newTerm = signal('');
  /** What is typed in the field of a new synonym, by term position. */
  protected readonly newSynonyms = signal<Record<number, string>>({});

  protected readonly maxLength = KEY_TERM_MAX_LENGTH;
  protected readonly atTermLimit = computed(() => this.terms().length >= MAX_KEY_TERMS);

  /**
   * Adds the typed term, unless it is empty, too long or already there.
   */
  protected addTerm(): void {
    const term = this.newTerm().trim();
    if (!this.acceptable(term) || this.atTermLimit() || this.has(term)) return;
    this.terms.update(terms => [...terms, { term, synonyms: [] }]);
    this.newTerm.set('');
  }

  /**
   * Removes a term.
   * @param index its position
   */
  protected removeTerm(index: number): void {
    this.terms.update(terms => terms.filter((_, i) => i !== index));
    this.newSynonyms.set({});
  }

  /**
   * Adds the synonym typed for a term, unless it is empty, too long, repeated or the term itself.
   * @param index the position of the term
   */
  protected addSynonym(index: number): void {
    const synonym = (this.newSynonyms()[index] ?? '').trim();
    const target = this.terms()[index];
    if (!target || !this.acceptable(synonym) || target.synonyms.length >= MAX_SYNONYMS) return;
    const known = [target.term, ...target.synonyms].map(word => word.toLocaleLowerCase());
    if (known.includes(synonym.toLocaleLowerCase())) return;
    this.terms.update(terms =>
      terms.map((term, i) =>
        i === index ? { ...term, synonyms: [...term.synonyms, synonym] } : term,
      ),
    );
    this.typeSynonym(index, '');
  }

  /**
   * Removes a synonym of a term.
   * @param index the position of the term
   * @param synonym the synonym to remove
   */
  protected removeSynonym(index: number, synonym: string): void {
    this.terms.update(terms =>
      terms.map((term, i) =>
        i === index ? { ...term, synonyms: term.synonyms.filter(word => word !== synonym) } : term,
      ),
    );
  }

  /**
   * Keeps what is typed for a new synonym of a term.
   * @param index the position of the term
   * @param value what is typed
   */
  protected typeSynonym(index: number, value: string): void {
    this.newSynonyms.update(typed => ({ ...typed, [index]: value }));
  }

  /** Sends the terms to keep. */
  protected save(): void {
    this.saved.emit(this.terms().map(term => ({ term: term.term, synonyms: [...term.synonyms] })));
  }

  private acceptable(word: string): boolean {
    return word.length > 0 && word.length <= KEY_TERM_MAX_LENGTH;
  }

  private has(word: string): boolean {
    const key = word.toLocaleLowerCase();
    return this.terms().some(term => term.term.toLocaleLowerCase() === key);
  }
}
