import { TestBed } from '@angular/core/testing';

import { beforeEach, describe, expect, it } from 'vitest';

import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';
import { TheoryItemType } from '../../data-access/theory-bank.models';
import { TheoryItemFormComponent } from './theory-item-form.component';

describe('TheoryItemFormComponent authoring operations', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideSpanishI18n()] });
  });

  const render = (type: TheoryItemType): TheoryItemFormComponent => {
    const fixture = TestBed.createComponent(TheoryItemFormComponent);
    fixture.componentRef.setInput('type', type);
    fixture.detectChanges();
    fixture.componentInstance.statement.set('An authored question');
    return fixture.componentInstance;
  };

  const matching = (): TheoryItemFormComponent => {
    const form = render('MATCHING');
    form.matchingLeft.set(['TCP', 'UDP']);
    form.matchingRight.set(['Reliable', 'Datagrams']);
    form.setMatchingPair('TCP', 'Reliable');
    form.setMatchingPair('UDP', 'Datagrams');
    return form;
  };

  it('shows the saved pairs chosen when a matching question opens', () => {
    const fixture = TestBed.createComponent(TheoryItemFormComponent);
    fixture.componentRef.setInput('type', 'MATCHING');
    fixture.componentRef.setInput('item', {
      itemId: 1,
      itemVersionId: 10,
      versionNumber: 1,
      totalVersions: 1,
      statement: 'Match each protocol',
      type: 'MATCHING',
      authorId: 'prof-1',
      createdAt: '2026-09-01T10:00:00Z',
      payload: { left: ['TCP', 'UDP'], right: ['Reliable', 'Datagrams'] },
      criterion: {
        pairs: [
          { left: 'TCP', right: 'Reliable' },
          { left: 'UDP', right: 'Datagrams' },
        ],
      },
    });
    fixture.detectChanges();

    const selects = (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLSelectElement>(
      '.pair-select',
    );
    expect(Array.from(selects, select => select.value)).toEqual(['Reliable', 'Datagrams']);
  });

  it('adds a matching concept without losing existing pairs', () => {
    const form = matching();
    form.addMatchingLeft();
    expect(form.matchingLeft()).toEqual(['TCP', 'UDP', '']);
    expect(form.getMatchedRightFor('TCP')).toBe('Reliable');
    expect(form.getMatchedRightFor('UDP')).toBe('Datagrams');
  });

  it('removes a concept and only the pairs belonging to that concept', () => {
    const form = matching();
    form.removeMatchingLeft(0);
    expect(form.buildRequest().payload).toEqual({
      left: ['UDP'],
      right: ['Reliable', 'Datagrams'],
    });
    expect(form.buildRequest().criterion).toEqual({ pairs: [{ left: 'UDP', right: 'Datagrams' }] });
    expect(form.getMatchedRightFor('TCP')).toBe('');
  });

  it('renames a concept while keeping its correct definition', () => {
    const form = matching();
    form.updateMatchingLeft(0, 'Transmission Control Protocol');
    expect(form.getMatchedRightFor('Transmission Control Protocol')).toBe('Reliable');
    expect(form.getMatchedRightFor('TCP')).toBe('');
    expect(form.getMatchedRightFor('UDP')).toBe('Datagrams');
    expect(form.buildRequest().criterion).toMatchObject({
      pairs: [
        { left: 'Transmission Control Protocol', right: 'Reliable' },
        { left: 'UDP', right: 'Datagrams' },
      ],
    });
  });

  it('adds a definition without changing current matching choices', () => {
    const form = matching();
    form.addMatchingRight();
    expect(form.matchingRight()).toEqual(['Reliable', 'Datagrams', '']);
    expect(form.matchingPairs()).toHaveLength(2);
    expect(form.getMatchedRightFor('TCP')).toBe('Reliable');
  });

  it('removes a definition and clears pairs that refer to it', () => {
    const form = matching();
    form.removeMatchingRight(1);
    expect(form.matchingRight()).toEqual(['Reliable']);
    expect(form.getMatchedRightFor('UDP')).toBe('');
    expect(form.getMatchedRightFor('TCP')).toBe('Reliable');
    expect(form.isComplete()).toBe(false);
  });

  it('renames a definition without leaving stale values in the correction key', () => {
    const form = matching();
    form.updateMatchingRight(0, 'Ordered and reliable');
    expect(form.getMatchedRightFor('TCP')).toBe('Ordered and reliable');
    expect(form.getMatchedRightFor('UDP')).toBe('Datagrams');
    expect(form.buildRequest().payload).toMatchObject({
      right: ['Ordered and reliable', 'Datagrams'],
    });
  });

  it('replaces a concept pair instead of appending a second correction', () => {
    const form = matching();
    form.setMatchingPair('TCP', 'Datagrams');
    expect(form.matchingPairs().filter(pair => pair.left === 'TCP')).toEqual([
      { left: 'TCP', right: 'Datagrams' },
    ]);
    expect(form.matchingPairs()).toHaveLength(2);
    form.setMatchingPair('TCP', '');
    expect(form.getMatchedRightFor('TCP')).toBe('');
    expect(form.matchingPairs()).toEqual([{ left: 'UDP', right: 'Datagrams' }]);
  });

  it('trims the matching payload and correction together when saving', () => {
    const form = render('MATCHING');
    form.matchingLeft.set([' TCP ']);
    form.matchingRight.set([' Reliable ']);
    form.setMatchingPair(' TCP ', ' Reliable ');
    expect(form.buildRequest()).toMatchObject({
      payload: { left: ['TCP'], right: ['Reliable'] },
      criterion: { pairs: [{ left: 'TCP', right: 'Reliable' }] },
    });
  });

  it('marks an ordering question incomplete after removing its second item', () => {
    const form = render('ORDERING');
    form.orderingItems.set(['First', 'Second']);
    expect(form.isComplete()).toBe(true);
    form.removeOrderingItem(1);
    expect(form.orderingItems()).toEqual(['First']);
    expect(form.isComplete()).toBe(false);
  });

  it('adds and edits an ordering item before including it in the saved key', () => {
    const form = render('ORDERING');
    form.orderingItems.set(['First', 'Second']);
    form.addOrderingItem();
    form.updateOrderingItem(2, ' Third ');
    expect(form.buildRequest()).toMatchObject({
      payload: { items: ['First', 'Second', 'Third'] },
      criterion: { order: ['First', 'Second', 'Third'] },
    });
    expect(form.isComplete()).toBe(true);
  });

  it('moves ordering elements both ways and preserves the boundaries', () => {
    const form = render('ORDERING');
    form.orderingItems.set(['First', 'Second', 'Third']);
    form.moveOrderingItemUp(0);
    expect(form.orderingItems()).toEqual(['First', 'Second', 'Third']);
    form.moveOrderingItemUp(2);
    expect(form.orderingItems()).toEqual(['First', 'Third', 'Second']);
    form.moveOrderingItemDown(1);
    form.moveOrderingItemDown(2);
    expect(form.buildRequest().criterion).toEqual({ order: ['First', 'Second', 'Third'] });
  });

  it('removes an accepted short answer without losing the remaining synonyms', () => {
    const form = render('SHORT_ANSWER');
    form.saAnswers.set([' JVM ', 'Java Virtual Machine']);
    form.removeSaAnswer(0);
    expect(form.buildRequest().criterion).toEqual({ answers: ['Java Virtual Machine'] });
    expect(form.isComplete()).toBe(true);
    form.removeSaAnswer(0);
    expect(form.isComplete()).toBe(false);
  });

  it('drops blank synonyms from the saved short-answer correction', () => {
    const form = render('SHORT_ANSWER');
    form.saAnswers.set(['JVM']);
    form.addSaAnswer();
    form.updateSaAnswer(1, '  Java Virtual Machine  ');
    form.addSaAnswer();
    expect(form.buildRequest().criterion).toEqual({ answers: ['JVM', 'Java Virtual Machine'] });
    expect(form.problems()).not.toEqual([]);
  });

  it('rejects a missing statement even when a numeric correction is ready', () => {
    const form = render('NUMERIC');
    form.numExpectedValue.set('12');
    form.numTolerance.set('0');
    expect(form.isComplete()).toBe(true);
    form.statement.set('   ');
    expect(form.isComplete()).toBe(false);
  });

  it.each(['', 'not-a-number'])('rejects a numeric expected answer of %s', expected => {
    const form = render('NUMERIC');
    form.numExpectedValue.set(expected);
    form.numTolerance.set('0');
    expect(form.isComplete()).toBe(false);
    expect(form.problems().length).toBeGreaterThan(0);
  });

  it.each(['', 'not-a-number', '-0.01'])('rejects invalid numeric tolerance %s', tolerance => {
    const form = render('NUMERIC');
    form.numExpectedValue.set('12');
    form.numTolerance.set(tolerance);
    expect(form.isComplete()).toBe(false);
    expect(form.problems().length).toBeGreaterThan(0);
  });

  it('saves zero tolerance and negative expected values as numbers', () => {
    const form = render('NUMERIC');
    form.numExpectedValue.set(' -12.5 ');
    form.numTolerance.set('0');
    expect(form.isComplete()).toBe(true);
    expect(form.buildRequest().criterion).toEqual({ expected_value: -12.5, tolerance: 0 });
  });

  it('omits the correction entirely for an open answer without a rubric', () => {
    const form = render('OPEN_ANSWER');
    form.openInstructions.set('  Explain the trade-off  ');
    form.openRubric.set('   ');
    const request = form.buildRequest();
    expect(request.payload).toEqual({ instructions: 'Explain the trade-off' });
    expect(request).not.toHaveProperty('criterion');
  });

  it('keeps an open answer rubric in the correction rather than the student payload', () => {
    const form = render('OPEN_ANSWER');
    form.openInstructions.set(' Explain ');
    form.openRubric.set(' Compare both options ');
    expect(form.buildRequest()).toMatchObject({
      payload: { instructions: 'Explain' },
      criterion: { rubric: 'Compare both options' },
    });
    expect(form.buildRequest().payload).not.toHaveProperty('rubric');
  });

  it('creates a missing-word gap when a new marker is inserted', () => {
    const form = render('MISSING_WORD');
    form.mwText.set('Java uses');
    form.mwGaps.set([]);
    form.insertMwMarker();
    expect(form.mwText()).toBe('Java uses ___ ');
    expect(form.mwGaps()).toEqual([{ options: ['', ''], correctIndex: 0 }]);
  });

  it('does not duplicate a configured gap when inserting its first marker', () => {
    const form = render('MISSING_WORD');
    form.mwText.set('');
    form.mwGaps.set([{ options: ['JVM', 'CLR'], correctIndex: 0 }]);
    form.insertMwMarker();
    expect(form.mwText()).toBe('___ ');
    expect(form.mwGaps()).toHaveLength(1);
    expect(form.mwGaps()[0].options).toEqual(['JVM', 'CLR']);
  });

  it('edits one missing-word option without changing other gaps', () => {
    const form = render('MISSING_WORD');
    form.mwGaps.set([
      { options: ['A', 'B'], correctIndex: 0 },
      { options: ['C', 'D'], correctIndex: 1 },
    ]);
    form.addMwGapOption(0);
    form.updateMwGapOption(0, 2, 'E');
    form.setMwGapCorrectIndex(0, 2);
    expect(form.mwGaps()).toEqual([
      { options: ['A', 'B', 'E'], correctIndex: 2 },
      { options: ['C', 'D'], correctIndex: 1 },
    ]);
  });

  it('keeps the missing-word correction index in range when its last option is removed', () => {
    const form = render('MISSING_WORD');
    form.mwGaps.set([
      { options: ['A', 'B', 'C'], correctIndex: 2 },
      { options: ['D', 'E'], correctIndex: 0 },
    ]);
    form.removeMwGapOption(0, 2);
    expect(form.mwGaps()[0]).toEqual({ options: ['A', 'B'], correctIndex: 1 });
    expect(form.mwGaps()[1]).toEqual({ options: ['D', 'E'], correctIndex: 0 });
  });

  it('removes only the chosen gap and saves the surviving correction', () => {
    const form = render('MISSING_WORD');
    form.mwText.set('  Java uses ___  ');
    form.mwGaps.set([
      { options: ['Old', 'Unused'], correctIndex: 1 },
      { options: [' JVM ', ' CLR '], correctIndex: 0 },
    ]);
    form.removeMwGap(0);
    expect(form.buildRequest()).toMatchObject({
      payload: { text: 'Java uses ___', gaps: [{ options: ['JVM', 'CLR'] }] },
      criterion: { gaps: [{ correct_index: 0 }] },
    });
  });

  it('splits CLOZE points across three blanks without losing a point', () => {
    const form = render('CLOZE');
    form.setClozeText('___ then ___ then ___');
    form.splitClozePointsEvenly();
    expect(form.clozeBlanks().map(blank => blank.points)).toEqual(['34', '33', '33']);
    expect(form.clozePointsSum()).toBe(100);
    expect(form.clozeBlanks()).toHaveLength(3);
  });

  it('leaves a CLOZE without blanks unchanged when splitting points', () => {
    const form = render('CLOZE');
    form.setClozeText('No blanks');
    form.splitClozePointsEvenly();
    expect(form.clozeBlanks()).toEqual([]);
    expect(form.clozePointsSum()).toBe(0);
  });

  it('adds and edits options only in the requested CLOZE blank', () => {
    const form = render('CLOZE');
    form.setClozeText('___ and ___');
    const second = form.clozeBlanks()[1];
    form.updateClozeBlank(0, { type: 'MULTIPLE_CHOICE', options: ['A', 'B'] });
    form.addClozeOption(0);
    form.updateClozeOption(0, 2, 'C');
    form.setClozeCorrectOption(0, 2);
    expect(form.clozeBlanks()[0].options).toEqual(['A', 'B', 'C']);
    expect(form.clozeBlanks()[0].correctIndex).toBe(2);
    expect(form.clozeBlanks()[1]).toBe(second);
  });

  it('preserves the selected CLOZE option when an earlier option is removed', () => {
    const form = render('CLOZE');
    form.setClozeText('___');
    form.updateClozeBlank(0, {
      type: 'MULTIPLE_CHOICE',
      options: ['A', 'B', 'C'],
      correctIndex: 2,
    });
    form.removeClozeOption(0, 0);
    expect(form.clozeBlanks()[0].options).toEqual(['B', 'C']);
    expect(form.clozeBlanks()[0].correctIndex).toBe(1);
    expect(form.buildRequest().criterion).toMatchObject({
      blanks: [{ criterion: { correctIndex: 1 } }],
    });
  });

  it('keeps the CLOZE correction index valid when its last option is removed', () => {
    const form = render('CLOZE');
    form.setClozeText('___');
    form.updateClozeBlank(0, {
      type: 'MULTIPLE_CHOICE',
      options: ['A', 'B', 'C'],
      correctIndex: 2,
    });
    form.removeClozeOption(0, 2);
    expect(form.clozeBlanks()[0].options).toEqual(['A', 'B']);
    expect(form.clozeBlanks()[0].correctIndex).toBe(1);
  });

  it('edits CLOZE accepted answers without mutating neighboring blanks', () => {
    const form = render('CLOZE');
    form.setClozeText('___ and ___');
    form.updateClozeBlank(0, { type: 'SHORT_ANSWER', answers: ['JVM'] });
    const second = form.clozeBlanks()[1];
    form.addClozeAnswer(0);
    form.updateClozeAnswer(0, 1, 'Java Virtual Machine');
    form.removeClozeAnswer(0, 0);
    expect(form.clozeBlanks()[0].answers).toEqual(['Java Virtual Machine']);
    expect(form.clozeBlanks()[1]).toBe(second);
    expect(form.buildRequest().criterion).toMatchObject({
      blanks: [
        { type: 'SHORT_ANSWER', criterion: { answers: ['Java Virtual Machine'] } },
        expect.anything(),
      ],
    });
  });

  it('ignores edits addressed to a nonexistent CLOZE blank', () => {
    const form = render('CLOZE');
    form.setClozeText('___');
    const before = form.clozeBlanks();
    form.updateClozeBlank(8, { points: '80' });
    expect(form.clozeBlanks()).toEqual(before);
    expect(form.clozeBlanks()).toHaveLength(1);
  });

  it('retains at least one calculated variable when removing rows', () => {
    const form = render('CALCULATED');
    form.calcVariables.set([
      { name: 'x', min: '1', max: '4', type: 'INTEGER' },
      { name: 'y', min: '2', max: '8', type: 'INTEGER' },
    ]);
    form.removeCalcVariable(0);
    expect(form.calcVariables().map(row => row.name)).toEqual(['y']);
    form.removeCalcVariable(0);
    expect(form.calcVariables().map(row => row.name)).toEqual(['y']);
  });

  it('does not add calculated variables beyond the documented limit', () => {
    const form = render('CALCULATED');
    for (let i = 0; i <= form.calcMaxVariables; i++) form.addCalcVariable();
    expect(form.calcVariables()).toHaveLength(form.calcMaxVariables);
    expect(form.calcVariables().every(row => row.type === 'INTEGER')).toBe(true);
  });

  it('carries correct answers when switching from multiple answers to a single answer', () => {
    const form = render('MULTIPLE_CHOICE');
    form.mcOptions.set(['A', 'B', 'C']);
    form.setMcMode('ALL_OR_NOTHING');
    form.mcCorrectSet.set([2, 1]);
    form.setMcKind('SINGLE');
    expect(form.mcCorrectIndex()).toBe(1);
    expect(form.isMcOptionCorrect(1)).toBe(true);
    expect(form.isMcOptionCorrect(2)).toBe(false);
    expect(form.buildRequest().criterion).toEqual({ correctIndex: 1 });
  });

  it('does not unmark the last correct weighted answer', () => {
    const form = render('MULTIPLE_CHOICE');
    form.setMcMode('WEIGHTED');
    form.mcWeights.set([0, 100]);
    form.toggleMcCorrectOption(1);
    expect(form.mcWeights()).toEqual([0, 100]);
    expect(form.isMcOptionCorrect(1)).toBe(true);
    expect(form.getMcWeight(4)).toBe('0');
  });
});
