import { TestBed } from '@angular/core/testing';

import { describe, expect, it } from 'vitest';

import { ContentSummary } from '../../data-access/content-catalog.models';

import { QuizListTableComponent, toQuizRows } from './quiz-list-table.component';

describe('QuizListTableComponent', () => {
  const summary = (overrides: Partial<ContentSummary> = {}): ContentSummary => ({
    contenidoId: 'content-1',
    puntajeTotal: 100,
    correccion: 'INMEDIATA',
    itemCount: 4,
    createdAt: '2026-10-04T12:00:00Z',
    ...overrides,
  });

  describe('toQuizRows (HU71)', () => {
    it('shows the total and the scale of a content on 10', () => {
      const [row] = toQuizRows([summary({ gradeScale: 10 })]);

      expect(row.totalPoints).toBe('10,00');
      expect(row.gradeScale).toBe('0 a 10');
    });

    it('shows the total and the scale of a content on 100', () => {
      const [row] = toQuizRows([summary({ gradeScale: 100 })]);

      expect(row.totalPoints).toBe('100,00');
      expect(row.gradeScale).toBe('0 a 100');
    });

    it('reads a content without a scale as one on 100 (CA3)', () => {
      const [row] = toQuizRows([summary()]);

      expect(row.totalPoints).toBe('100,00');
      expect(row.gradeScale).toBe('0 a 100');
    });

    it('keeps the content id and the rest of the columns', () => {
      const [row] = toQuizRows([summary({ correccion: 'DIFERIDA', itemCount: 7 })]);

      expect(row.contentId).toBe('content-1');
      expect(row.correction).toBe('Diferida');
      expect(row.itemCount).toBe(7);
    });
  });

  it('renders an "Escala" column with the scale of each content', () => {
    const fixture = TestBed.createComponent(QuizListTableComponent);
    fixture.componentRef.setInput('items', [summary({ gradeScale: 10 })]);
    fixture.detectChanges();

    const shown = (fixture.nativeElement as HTMLElement).textContent?.replace(/\s+/g, ' ') ?? '';
    expect(shown).toContain('Escala');
    expect(shown).toContain('0 a 10');
    expect(shown).toContain('10,00');
  });
});
