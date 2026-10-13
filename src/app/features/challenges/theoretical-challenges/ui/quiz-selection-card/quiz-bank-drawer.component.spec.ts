import { ComponentFixture, TestBed } from '@angular/core/testing';
import { expect, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';
import { TheoryItemSummary } from '../../data-access/theory-bank.models';

import { QuizBankDrawerComponent } from './quiz-bank-drawer.component';
import { QuizBankDrawerItem } from './quiz-bank-drawer.models';

describe('QuizBankDrawerComponent', () => {
  let fixture: ComponentFixture<QuizBankDrawerComponent>;
  let item: TheoryItemSummary;

  beforeEach(async () => {
    item = {
      itemId: 1,
      itemVersionId: 10,
      versionNumber: 1,
      statement: 'Pregunta de prueba',
      type: 'TRUE_FALSE',
      authorId: 'teacher-1',
      totalVersions: 1,
      usedInContents: 0,
      createdAt: '2026-10-01T10:00:00',
    };
    await TestBed.configureTestingModule({
      imports: [QuizBankDrawerComponent],
      providers: [provideSpanishI18n()],
    }).compileComponents();
    fixture = TestBed.createComponent(QuizBankDrawerComponent);
    fixture.componentRef.setInput('open', true);
    fixture.componentRef.setInput('searchInput', '');
    fixture.componentRef.setInput('search', '');
    fixture.componentRef.setInput('typeOptions', [{ value: 'ALL', label: 'Todos' }]);
    fixture.componentRef.setInput('selectedType', 'ALL');
    fixture.componentRef.setInput('items', [bankItem(item)]);
    fixture.detectChanges();
  });

  it('renders bank rows and forwards add and preview actions with their item identity', async () => {
    const component = fixture.componentInstance;
    const add = vi.fn();
    const preview = vi.fn();
    component.addItem.subscribe(add);
    component.previewChange.subscribe(preview);

    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('.bank-list h3')?.textContent?.trim()).toBe('Pregunta de prueba');
    const addButton = Array.from(element.querySelectorAll<HTMLButtonElement>('button')).find(
      button => button.textContent?.includes('Agregar'),
    );
    addButton?.click();

    // GenericDisclosure is backed by <details>; browsers queue its native toggle event.
    element.querySelector<HTMLElement>('generic-disclosure summary')?.click();
    await new Promise<void>(resolve => setTimeout(resolve, 0));
    fixture.detectChanges();

    expect(add).toHaveBeenCalledWith(item);
    expect(preview).toHaveBeenCalledWith({ item, open: true });
  });
});

function bankItem(summary: TheoryItemSummary): QuizBankDrawerItem {
  return {
    summary,
    typeLabel: 'Verdadero o falso',
    modalityLabel: 'Automática',
    added: false,
    previewOpen: false,
    previewLoading: false,
    previewError: false,
    preview: null,
  };
}
