import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Observable, of } from 'rxjs';
import { beforeEach, describe, expect, it } from 'vitest';

import { BadgesDataPort } from '../../../roadmap/data-access/badges/badges-data.port';
import { defaultAvatar } from '../../../roadmap/data-access/avatar/avatar.models';
import { RankingAnonRow } from '../../data-access/ranking.models';
import { RankingDetailComponent } from './ranking-detail.component';

describe('RankingDetailComponent', () => {
  let fixture: ComponentFixture<RankingDetailComponent>;

  function rowWithXp(xpTotal: number): RankingAnonRow {
    return {
      pseudonym: 'Estudiante #01',
      position: 1,
      avatar: defaultAvatar('male'),
      xpTotal,
      nodeLevel: 1,
      percentile: 50,
      zone: 'none',
      badges: 0,
      lives: 3,
      coins: 0,
      lostLives: 0,
      completedExercises: 0,
      mandatoryPassedPct: 0,
    };
  }

  function fillTransform(xpTotal: number): string {
    fixture.componentRef.setInput('row', rowWithXp(xpTotal));
    fixture.detectChanges();
    const fill = (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(
      '.rk-xpbar__fill',
    );
    return fill?.style.transform ?? '';
  }

  beforeEach(() => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      imports: [RankingDetailComponent],
      providers: [
        {
          provide: BadgesDataPort,
          useValue: {
            getCatalog: (): Observable<never[]> => of([]),
            getEarnedByStudent: (): Observable<never[]> => of([]),
          },
        },
      ],
    });
    fixture = TestBed.createComponent(RankingDetailComponent);
  });

  it('hides the whole XP fill at the start of a level', () => {
    expect(fillTransform(0)).toBe('translateX(-100%)');
  });

  it('reveals the share of the level already earned by sliding the fill, not by resizing it', () => {
    // 350 of the 700 XP of a level.
    expect(fillTransform(350)).toBe('translateX(-50%)');
    expect(fillTransform(1050)).toBe('translateX(-50%)');
  });

  it('keeps the fill at its full width so progress never changes the layout', () => {
    fillTransform(350);
    const fill = (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(
      '.rk-xpbar__fill',
    );

    expect(fill?.style.width).toBe('');
  });
});
