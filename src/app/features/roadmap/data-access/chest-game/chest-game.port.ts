import { InjectionToken } from '@angular/core';
import { MockChestGame, type ChestGame } from '../../domain/chest-game';

/** Replace this factory with HTTP once Accounting #417 and the game API are ready. */
export const CHEST_GAME = new InjectionToken<ChestGame>('CHEST_GAME', {
  providedIn: 'root',
  factory: (): ChestGame => new MockChestGame(),
});
