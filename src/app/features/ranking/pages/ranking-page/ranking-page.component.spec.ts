import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Observable, of } from 'rxjs';
import { describe, expect, it } from 'vitest';

import { RankingDataPort } from '../../data-access/ranking-data.port';
import type { RankingRow, StaffRankingView } from '../../data-access/ranking.models';
import { RankingPageComponent } from './ranking-page.component';

function row(position: number, over: Partial<RankingRow> = {}): RankingRow {
  return {
    studentId: `s${position}`,
    position,
    name: 'Ana',
    lastName: `N${position}`,
    fileNumber: '1',
    avatar: {} as RankingRow['avatar'],
    xpTotal: 1000 - position,
    nodeLevel: 2,
    percentile: 50,
    zone: 'none',
    badges: 0,
    lives: 3,
    coins: 0,
    lostLives: 0,
    completedExercises: 0,
    mandatoryPassedPct: 100,
    ...over,
  };
}

function create(view: StaffRankingView | null): HTMLElement {
  TestBed.configureTestingModule({
    imports: [RankingPageComponent],
    providers: [
      provideRouter([]),
      {
        provide: RankingDataPort,
        useValue: { getRanking: (): Observable<StaffRankingView | null> => of(view) },
      },
    ],
  });
  const fixture = TestBed.createComponent(RankingPageComponent);
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

describe('RankingPageComponent', () => {
  it('shows staff names, zone headers and the status of each row', () => {
    const rows = [row(1, { zone: 'p90' }), row(2), row(3, { zone: 'p10', mandatoryPassedPct: 50 })];
    const el = create({ role: 'TEACHER', rows, cutoffs: null, totalEnrolled: 3 });
    const text = el.textContent ?? '';

    expect(text).toContain('Ana N1');
    expect(text).toContain('Candidatos a promoción');
    expect(text).toContain('Zona de riesgo');
    expect(el.querySelectorAll('tbody tr:not(.zone)').length).toBe(3);
  });

  it('paginates by 10 rows', () => {
    const rows = Array.from({ length: 12 }, (_, i) => row(i + 1));
    const el = create({ role: 'TEACHER', rows, cutoffs: null, totalEnrolled: 12 });

    expect(el.querySelectorAll('tbody tr:not(.zone)').length).toBe(10);
  });

  it('shows the error state when the fetch fails', () => {
    const el = create(null);

    expect(el.textContent).toContain('No pudimos traer el ranking');
  });
});
