import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';

import {
  ChallengePublishMessageComponent,
  ChallengePublishMessagePayload,
} from './challenge-publish-message.component';

describe('ChallengePublishMessageComponent', () => {
  let fixture: ComponentFixture<ChallengePublishMessageComponent>;
  let component: ChallengePublishMessageComponent;

  const host = (): HTMLElement => fixture.nativeElement as HTMLElement;

  const textarea = (): HTMLTextAreaElement => {
    const element = host().querySelector('generic-textarea textarea');
    if (!element) {
      throw new Error('generic-textarea textarea not found');
    }
    return element as HTMLTextAreaElement;
  };

  const typeInto = (element: HTMLTextAreaElement, value: string): void => {
    element.value = value;
    element.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ChallengePublishMessageComponent],
      providers: [provideSpanishI18n()],
    }).compileComponents();

    fixture = TestBed.createComponent(ChallengePublishMessageComponent);
    fixture.componentRef.setInput('title', 'Desafío de arrays');
    fixture.componentRef.setInput('dueDate', '2026-10-15T18:30:00Z');
    fixture.detectChanges();
    component = fixture.componentInstance;
  });

  it('rendersGenericTextareaWithNativeMaxLength300_forCounterAndTruncation', () => {
    expect(textarea().getAttribute('maxlength')).toBe('300');
  });

  it('composedBody_blankCustomText_showsFallbackComposition', () => {
    expect(component.composedBody()).toContain('Nuevo desafío: Desafío de arrays');
  });

  it('customText_startsSeededWithTheFallbackMessage_editableAndNotEmpty', () => {
    expect(component.customText()).toBe(component.composedBody());
    expect(textarea().value).toBe(component.composedBody());
  });

  it('editingTheSeededText_replacesItRatherThanAppending_noDuplicatedTitle', () => {
    typeInto(textarea(), 'No te lo pierdas!');

    expect(component.composedBody()).toBe(
      'Desafío de arrays — No te lo pierdas! (Vence: ' + component.formattedDueDate() + ')',
    );
    expect(component.composedBody()).not.toContain('Nuevo desafío');
  });

  it('focusingThePristineField_selectsAllText_soTypingReplacesInsteadOfAppending', () => {
    textarea().dispatchEvent(new Event('focusin', { bubbles: true }));
    fixture.detectChanges();

    expect(textarea().selectionStart).toBe(0);
    expect(textarea().selectionEnd).toBe(textarea().value.length);
  });

  it('focusingAnAlreadyEditedField_doesNotReselectAndWipeTheDocentesEdits', () => {
    typeInto(textarea(), 'Mi propio texto');
    textarea().setSelectionRange(3, 3);

    textarea().dispatchEvent(new Event('focusin', { bubbles: true }));
    fixture.detectChanges();

    expect(textarea().selectionStart).toBe(3);
    expect(textarea().selectionEnd).toBe(3);
  });

  it('clearingTheFieldEntirely_stillFallsBackToTheDefaultComposition', () => {
    typeInto(textarea(), 'texto propio');
    typeInto(textarea(), '');

    expect(component.customText()).toBe('');
    expect(component.composedBody()).toContain('Nuevo desafío: Desafío de arrays');
  });

  it('confirmingWithoutEditing_emitsBlankCustomText_notTheVisibleSeedText', () => {
    let emitted: ChallengePublishMessagePayload | undefined;
    component.confirmed.subscribe(payload => (emitted = payload));

    host().querySelector<HTMLButtonElement>('generic-button button')?.click();
    fixture.detectChanges();

    expect(emitted?.customText).toBe('');
    expect(emitted?.sanitizedText).toBe('');
    expect(emitted?.composedBody).toContain('Nuevo desafío: Desafío de arrays');
  });

  it('composedBody_and_sanitizedText_updateReactively_asCustomTextChanges', () => {
    typeInto(textarea(), 'No te lo pierdas!');

    expect(component.customText()).toBe('No te lo pierdas!');
    expect(component.sanitizedText()).toBe('No te lo pierdas!');
    expect(component.composedBody()).toContain('No te lo pierdas!');
    expect(component.composedBody()).toContain('Desafío de arrays —');
  });

  it('onConfirm_click_emitsTheComposedPayload', () => {
    let emitted: ChallengePublishMessagePayload | undefined;
    component.confirmed.subscribe(payload => (emitted = payload));

    typeInto(textarea(), 'Dale que se puede!');
    const confirmButton = host().querySelector<HTMLButtonElement>('generic-button button');
    confirmButton?.click();
    fixture.detectChanges();

    expect(emitted).toEqual({
      title: 'Desafío de arrays',
      dueDate: '2026-10-15T18:30:00Z',
      customText: 'Dale que se puede!',
      sanitizedText: 'Dale que se puede!',
      composedBody: component.composedBody(),
    });
  });

  it('pastingHtml_neverRendersAsMarkup_previewShowsPlainTextOnly', () => {
    typeInto(textarea(), '<b>Importante</b>');
    fixture.detectChanges();

    expect(component.sanitizedText()).toBe('Importante');
    expect(host().querySelector('b')).toBeNull();

    const renderedText = host().textContent ?? '';
    expect(renderedText).toContain('Importante');
    expect(renderedText).not.toContain('<b>');
    expect(renderedText).not.toContain('&lt;');
    expect(renderedText).not.toContain('&gt;');
  });
});
