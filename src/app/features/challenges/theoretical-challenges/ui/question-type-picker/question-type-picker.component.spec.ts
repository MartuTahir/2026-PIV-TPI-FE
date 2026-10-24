import { ComponentFixture, TestBed } from '@angular/core/testing';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { TheoryItemType } from '../../data-access/theory-bank.models';
import {
  QUESTION_TYPE_PAGE_SIZE,
  QUESTION_TYPE_PRIORITY,
  QuestionTypeChoice,
  QuestionTypePickerComponent,
} from './question-type-picker.component';

describe('QuestionTypePickerComponent (HU122)', () => {
  let fixture: ComponentFixture<QuestionTypePickerComponent>;
  let component: QuestionTypePickerComponent;

  /** One row per type of the priority list, given in the reverse order to prove the sort. */
  const CHOICES: QuestionTypeChoice[] = [...QUESTION_TYPE_PRIORITY]
    .reverse()
    .map(type => ({ type, title: `Título ${type}`, description: `Descripción ${type}` }));

  const host = (): HTMLElement => fixture.nativeElement as HTMLElement;

  const rows = (): HTMLButtonElement[] =>
    Array.from(host().querySelectorAll<HTMLButtonElement>('.type-row'));

  const rowTypes = (): string[] =>
    rows().map(row => row.querySelector('.type-title')?.textContent?.trim() ?? '');

  const rowOf = (type: TheoryItemType): HTMLButtonElement =>
    rows().find(row => row.querySelector('.type-title')?.textContent?.trim() === `Título ${type}`)!;

  const setInputs = (values: Record<string, unknown>): void => {
    for (const [name, value] of Object.entries(values)) fixture.componentRef.setInput(name, value);
    fixture.detectChanges();
  };

  beforeEach(() => {
    TestBed.configureTestingModule({});
    fixture = TestBed.createComponent(QuestionTypePickerComponent);
    component = fixture.componentInstance;
    setInputs({ choices: CHOICES, value: null, label: 'Tipos de pregunta' });
  });

  it('shows the first page in the priority order, whatever the order of the choices', () => {
    expect(rowTypes()).toEqual(
      QUESTION_TYPE_PRIORITY.slice(0, QUESTION_TYPE_PAGE_SIZE).map(type => `Título ${type}`),
    );
  });

  it('shows six types per page and the rest on the second page', () => {
    expect(QUESTION_TYPE_PAGE_SIZE).toBe(6);

    component.page.set(1);
    fixture.detectChanges();

    expect(rowTypes()).toEqual(
      QUESTION_TYPE_PRIORITY.slice(QUESTION_TYPE_PAGE_SIZE).map(type => `Título ${type}`),
    );
  });

  it('turns to the page of the type being written when it is on another page', () => {
    // CLOZE is the ninth of the priority list: the second page.
    setInputs({ value: 'CLOZE' });

    expect(component.page()).toBe(1);
    expect(rowOf('CLOZE').getAttribute('aria-pressed')).toBe('true');
  });

  it('emits the type of the row clicked and marks it with aria-pressed once it is the value', () => {
    const picked = vi.fn();
    component.picked.subscribe(picked);

    rowOf('TRUE_FALSE').click();
    expect(picked).toHaveBeenCalledExactlyOnceWith('TRUE_FALSE');

    setInputs({ value: 'TRUE_FALSE' });

    expect(rowOf('TRUE_FALSE').getAttribute('aria-pressed')).toBe('true');
    expect(rowOf('TRUE_FALSE').classList.contains('selected')).toBe(true);
    expect(rowOf('MULTIPLE_CHOICE').getAttribute('aria-pressed')).toBe('false');
  });
});
