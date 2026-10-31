import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';

import { beforeEach, describe, expect, it } from 'vitest';

import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';
import { TheoryItem, TheoryItemType } from '../../data-access/theory-bank.models';
import { provideOpenAnswerRubricStub } from '../open-answer-criterion/open-answer-criterion.testing';
import { TheoryItemFormComponent } from './theory-item-form.component';

/** The question as the backend returns it when AI or an import made it (HU13, D19). */
const aiOpenAnswer = (): TheoryItem => ({
  itemId: 1,
  itemVersionId: 10,
  versionNumber: 1,
  totalVersions: 1,
  statement: 'Explain dependency inversion',
  type: 'OPEN_ANSWER',
  authorId: 'prof-1',
  createdAt: '2026-09-01T10:00:00Z',
  payload: { instructions: 'Explain it with an example of your own' },
  criterion: {
    rubric: 'Look at the example',
    gradingInstructions: 'Mentions abstractions',
  },
});

describe('TheoryItemFormComponent open answer (D-C, HU13)', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideSpanishI18n(), provideRouter([]), ...provideOpenAnswerRubricStub()],
    });
  });

  const render = (
    type: TheoryItemType,
    item: TheoryItem | null = null,
  ): ComponentFixture<TheoryItemFormComponent> => {
    const fixture = TestBed.createComponent(TheoryItemFormComponent);
    fixture.componentRef.setInput('type', type);
    fixture.componentRef.setInput('item', item);
    fixture.detectChanges();
    return fixture;
  };

  const element = (fixture: ComponentFixture<TheoryItemFormComponent>): HTMLElement =>
    fixture.nativeElement as HTMLElement;

  describe('made by hand', () => {
    it('shows the statement as the only prompt: no folded corrector section, and the criterion stays', () => {
      const fixture = render('OPEN_ANSWER');
      fixture.componentInstance.statement.set('Explain dependency inversion');

      expect(element(fixture).querySelector('.corrector-section')).toBeNull();
      expect(element(fixture).querySelector('app-open-answer-criterion')).not.toBeNull();
      expect(element(fixture).querySelector('.open-hint')?.textContent).toContain(
        'El enunciado es la consigna',
      );
    });

    it('is complete with the statement alone, since the instructions are optional', () => {
      const form = render('OPEN_ANSWER').componentInstance;
      form.statement.set('Explain dependency inversion');

      expect(form.isComplete()).toBe(true);
    });

    it('sends no instructions key when the professor did not write any', () => {
      const form = render('OPEN_ANSWER').componentInstance;
      form.statement.set('Explain dependency inversion');
      const request = form.buildRequest();

      expect(request.payload).toEqual({});
      expect(request.payload).not.toHaveProperty('instructions');
      expect(request).not.toHaveProperty('criterion');
    });

    it('keeps the statement above the answer section', () => {
      const fixture = render('OPEN_ANSWER');
      const statement = element(fixture).querySelector('.statement-section');
      const answer = element(fixture).querySelector('.open-section');

      expect(statement).not.toBeNull();
      expect(answer).not.toBeNull();
      expect(
        statement!.compareDocumentPosition(answer!) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
    });
  });

  describe('made by AI or by an import', () => {
    it('shows the folded corrector section with the saved texts', () => {
      const fixture = render('OPEN_ANSWER', aiOpenAnswer());
      const form = fixture.componentInstance;
      const section = element(fixture).querySelector('.corrector-section');

      expect(section).not.toBeNull();
      expect(section?.textContent).toContain('Para el corrector (IA)');
      expect(form.openInstructions()).toBe('Explain it with an example of your own');
      expect(form.openRubric()).toBe('Look at the example');
      expect(form.openGradingInstructions()).toBe('Mentions abstractions');
    });

    it('starts the folded section closed', () => {
      const fixture = render('OPEN_ANSWER', aiOpenAnswer());
      const disclosure = fixture.debugElement.query(By.css('generic-disclosure'));
      const state = disclosure.componentInstance as { open: () => boolean };

      expect(state.open()).toBe(false);
    });

    it('keeps the saved instructions in the request when they are not changed', () => {
      const form = render('OPEN_ANSWER', aiOpenAnswer()).componentInstance;

      expect(form.buildRequest().payload).toEqual({
        instructions: 'Explain it with an example of your own',
      });
    });

    it('omits the instructions when the professor clears them', () => {
      const form = render('OPEN_ANSWER', aiOpenAnswer()).componentInstance;
      form.openInstructions.set('   ');

      expect(form.buildRequest().payload).toEqual({});
    });
  });

  describe('the skeleton of every type', () => {
    const types: TheoryItemType[] = [
      'MULTIPLE_CHOICE',
      'TRUE_FALSE',
      'MATCHING',
      'ORDERING',
      'SHORT_ANSWER',
      'NUMERIC',
      'MISSING_WORD',
      'OPEN_ANSWER',
      'CLOZE',
      'CALCULATED',
    ];

    it.each(types)('%s: statement on top, then the answer under the same heading', type => {
      const fixture = render(type);
      const statement = element(fixture).querySelector('.statement-section');
      const answer = element(fixture).querySelector('.answer-section');

      expect(statement?.querySelector(':scope > legend.section-legend')).not.toBeNull();
      expect(answer?.querySelector(':scope > legend.section-legend')).not.toBeNull();
      expect(
        statement!.compareDocumentPosition(answer!) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
    });

    it.each([
      'TRUE_FALSE',
      'SHORT_ANSWER',
      'NUMERIC',
      'MISSING_WORD',
      'OPEN_ANSWER',
      'CALCULATED',
    ] as TheoryItemType[])('%s: the answer heading is the shared question header', type => {
      const fixture = render(type);
      const header = element(fixture).querySelector(
        '.answer-section > legend.section-legend > app-question-header',
      );

      expect(header).not.toBeNull();
      expect(header?.querySelector('.legend-text')?.textContent?.trim()).not.toBe('');
    });

    it('the statement heading is the shared question header too', () => {
      const fixture = render('SHORT_ANSWER');
      const header = element(fixture).querySelector(
        '.statement-section > legend.section-legend > app-question-header',
      );

      expect(header?.querySelector('.legend-text')?.textContent?.trim()).toBe('Enunciado');
    });
  });
});
