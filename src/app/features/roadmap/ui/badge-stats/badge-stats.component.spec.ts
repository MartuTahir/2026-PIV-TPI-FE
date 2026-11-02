import { TestBed } from '@angular/core/testing';

import { describe, expect, it } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import type { BadgeCatalog, BadgeStat } from '../../data-access/badges/badges.models';
import { BadgeStatsComponent } from './badge-stats.component';

const badge = (id: string, name: string, extra: Partial<BadgeCatalog> = {}): BadgeCatalog => ({
  badgeId: id,
  code: 'generic_star',
  name,
  description: '',
  type: 'CROSS_CUTTING',
  origin: 'TEACHER',
  ...extra,
});

const BADGES = [
  badge('a', 'Constante'),
  badge('b', 'Veloz'),
  badge('c', 'Perfecta'),
  badge('d', 'Apagada', { origin: 'SYSTEM', hidden: true }),
];

const STATS: BadgeStat[] = [
  { badgeId: 'a', earned: 3, totalStudents: 10 },
  { badgeId: 'b', earned: 7, totalStudents: 10 },
  { badgeId: 'c', earned: 0, totalStudents: 10 },
  { badgeId: 'd', earned: 0, totalStudents: 10 },
];

function render(badges: BadgeCatalog[], stats: BadgeStat[]): HTMLElement {
  TestBed.configureTestingModule({ providers: [provideSpanishI18n()] });
  const fixture = TestBed.createComponent(BadgeStatsComponent);
  fixture.componentRef.setInput('badges', badges);
  fixture.componentRef.setInput('stats', stats);
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

describe('BadgeStatsComponent', () => {
  it('lists the badges with the most earned first and says how many students earned each', () => {
    const el = render(BADGES, STATS);

    const rows = [...el.querySelectorAll('.stats-row')].map(r => r.textContent ?? '');
    expect(rows[0]).toContain('Veloz');
    expect(rows[0]).toContain('7 de 10 alumnos');
    expect(rows[1]).toContain('Constante');
    expect(rows[1]).toContain('3 de 10 alumnos');
  });

  it('says that nobody has earned a badge nobody earned', () => {
    const el = render(BADGES, STATS);

    const perfect = [...el.querySelectorAll('.stats-row')].find(r =>
      r.textContent?.includes('Perfecta'),
    );
    expect(perfect?.textContent).toContain('Nadie la ganó todavía');
  });

  it('sums up what was awarded, how many nobody earned and which is the most earned', () => {
    const el = render(BADGES, STATS);

    const summary = el.querySelector('.stats-summary')?.textContent ?? '';
    expect(summary).toContain('10');
    expect(summary).toContain('Veloz');
    // «Apagada» is turned off: it is not counted among the ones nobody earned, «Perfecta» is.
    expect(summary).toMatch(/Que nadie ganó todavía\s*1/);
  });

  it('marks a badge that is turned off', () => {
    const el = render(BADGES, STATS);

    const off = [...el.querySelectorAll('.stats-row')].find(r =>
      r.textContent?.includes('Apagada'),
    );
    expect(off?.textContent).toContain('Oculta');
  });

  it('asks for students instead of showing zeros when the course has none', () => {
    const el = render(
      BADGES,
      STATS.map(s => ({ ...s, totalStudents: 0 })),
    );

    expect(el.querySelector('.stats-list')).toBeNull();
    expect(el.textContent).toContain('Todavía no hay alumnos activos');
  });
});
