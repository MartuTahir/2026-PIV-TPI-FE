import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ChestStudentPrize, OrderChestReward } from '../../data-access/chest.models';
import {
  ChestRouletteComponent,
  ROULETTE_TILES,
  ROULETTE_WINNER_INDEX,
} from './chest-roulette.component';

describe('ChestRouletteComponent', () => {
  let fixture: ComponentFixture<ChestRouletteComponent>;
  let component: ChestRouletteComponent;

  const mockPrizes: readonly ChestStudentPrize[] = [
    {
      prizeId: 1,
      rewardKind: 'ITEM',
      rarity: 'COMMON',
      itemType: 'SHIELD',
      name: 'Escudo de Bronce',
    },
    {
      prizeId: 2,
      rewardKind: 'ITEM',
      rarity: 'EPIC',
      itemType: 'BOOST_XP',
      name: 'Poción Mayor',
    },
  ];

  const mockWinner: OrderChestReward = {
    rewardId: 99,
    chestId: 10,
    chestName: 'Cofre',
    rewardName: 'Espada Legendaria',
    rarity: 'LEGENDARY',
    itemType: 'SHIELD',
    itemValue: 500,
    iconShape: 3,
    iconVariant: 'gold',
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ChestRouletteComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(ChestRouletteComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('prizes', mockPrizes);
    fixture.detectChanges();
  });

  it('generates a full strip of tiles on initialization', () => {
    const root = fixture.nativeElement as HTMLElement;
    const tiles = root.querySelectorAll('li.tile');
    expect(tiles.length).toBe(ROULETTE_TILES);
  });

  it('places the drawn prize at the winner index when round is triggered', () => {
    fixture.componentRef.setInput('round', { winner: mockWinner, nonce: 1 });
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const tiles = root.querySelectorAll('li.tile');
    const winnerTile = tiles[ROULETTE_WINNER_INDEX];
    expect(winnerTile.textContent).toContain('Espada Legendaria');
    expect(winnerTile.classList.contains('rarity-legendary')).toBe(true);
  });

  it('skips animation and immediately resolves when prefers-reduced-motion is active', () => {
    const originalMatchMedia = window.matchMedia;
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: query.includes('prefers-reduced-motion'),
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }));

    let stoppedPrize: OrderChestReward | ChestStudentPrize | null = null;
    component.stopped.subscribe(prize => {
      stoppedPrize = prize;
    });

    fixture.componentRef.setInput('round', { winner: mockWinner, nonce: 2 });
    fixture.detectChanges();

    expect<OrderChestReward | ChestStudentPrize | null>(stoppedPrize).toEqual(mockWinner);

    window.matchMedia = originalMatchMedia;
  });

  it('emits stopped event and resets spinning state on finish', () => {
    let stoppedPrize: OrderChestReward | ChestStudentPrize | null = null;
    component.stopped.subscribe(prize => {
      stoppedPrize = prize;
    });

    fixture.componentRef.setInput('round', { winner: mockWinner, nonce: 3 });
    fixture.detectChanges();

    // Trigger transitionend on the strip
    const root = fixture.nativeElement as HTMLElement;
    const strip = root.querySelector('ol.strip')!;
    strip.dispatchEvent(new Event('transitionend'));

    expect<OrderChestReward | ChestStudentPrize | null>(stoppedPrize).toEqual(mockWinner);
  });
});
