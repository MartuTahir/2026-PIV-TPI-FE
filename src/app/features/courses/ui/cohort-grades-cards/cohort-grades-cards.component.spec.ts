import { TestBed } from '@angular/core/testing';

import { describe, expect, it } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { GradebookRow } from '../../data-access/cohort-grades.models';
import { CohortGradesCardsComponent } from './cohort-grades-cards.component';

const row = (overrides: Partial<GradebookRow>): GradebookRow => ({
  student: { userId: 'u1', fullName: 'Pérez, Ana', studentNumber: '41200', groupIds: [] },
  finalScore: 80,
  status: 'APPROVED',
  cells: [],
  passedChallenges: 2,
  pendingCorrections: 0,
  ...overrides,
});

describe('CohortGradesCardsComponent', () => {
  it('renders one headed card per student with the final grade, status and progress', async () => {
    await TestBed.configureTestingModule({
      imports: [CohortGradesCardsComponent],
      providers: [provideSpanishI18n()],
    }).compileComponents();
    const fixture = TestBed.createComponent(CohortGradesCardsComponent);
    fixture.componentRef.setInput('rows', [
      row({}),
      row({
        student: { userId: 'u2', fullName: 'Gómez, Luis', studentNumber: null, groupIds: [] },
        finalScore: null,
        status: 'IN_PROGRESS',
        passedChallenges: 0,
        pendingCorrections: 1,
      }),
    ]);
    fixture.componentRef.setInput('challengeCount', 3);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const cards = Array.from(host.querySelectorAll('ul.cards > li')).map(card =>
      (card.textContent ?? '').replace(/\s+/g, ' ').trim(),
    );
    expect(host.querySelectorAll('h3')).toHaveLength(2);
    expect(cards[0]).toContain('Pérez, Ana');
    expect(cards[0]).toContain('Legajo 41200');
    expect(cards[0]).toContain('80');
    expect(cards[0]).toContain('Aprobado');
    expect(cards[0]).toContain('2 de 3 desafíos aprobados');
    expect(cards[0]).toContain('Sin correcciones pendientes');
    expect(cards[1]).not.toContain('Sin legajo');
    expect(cards[1]).toContain('Sin nota');
    expect(cards[1]).toContain('En curso');
    expect(cards[1]).toContain('1 pendientes de corrección');
  });
});
