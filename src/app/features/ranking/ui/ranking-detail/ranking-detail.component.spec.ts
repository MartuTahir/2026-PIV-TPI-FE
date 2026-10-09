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

  function maskTransform(xpTotal: number): string {
    fixture.componentRef.setInput('row', rowWithXp(xpTotal));
    fixture.detectChanges();
    const mask = (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(
      '.rk-xpbar__mask',
    );
    return mask?.style.transform ?? '';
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

  it('covers the whole XP track at the start of a level', () => {
    expect(maskTransform(0)).toBe('translateX(0%)');
  });

  it('reveals the earned share by sliding the cover without moving the stripe pattern', () => {
    // 350 of the 700 XP of a level.
    expect(maskTransform(350)).toBe('translateX(50%)');
    expect(maskTransform(1050)).toBe('translateX(50%)');
  });

  it('keeps the cover at its full width so progress never changes the layout', () => {
    maskTransform(350);
    const mask = (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(
      '.rk-xpbar__mask',
    );

    expect(mask?.style.width).toBe('');
  });
});
