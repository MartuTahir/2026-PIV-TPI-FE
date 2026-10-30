import '@angular/compiler';
import { Injector, NgZone, runInInjectionContext } from '@angular/core';
import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { LoggerService } from '../../../core/logger/logger.service';
import { AssetCacheService } from './asset-cache.service';
import { AvatarModularService } from './avatar-modular.service';
import { provideWorldAudioTesting } from './world-audio.testing';
import { World3dService } from './world-3d.service';
import type { SnowScenery } from './snow-scenery';

interface SnowInternals {
  biome: string;
  scene: THREE.Scene;
  currentTheme: string;
  environmentGroup: THREE.Group;
  tabletopBg: THREE.Texture;
  snowScenery: SnowScenery | null;
  initSnowScenery(): void;
  disposeSnowScenery(): void;
  setEffectsEnabled(on: boolean): void;
}

describe('snow mode integration', () => {
  it('restores the table on FX OFF and reuses the valley on FX ON', () => {
    const injector = Injector.create({
      providers: [
        { provide: NgZone, useValue: {} },
        { provide: AssetCacheService, useValue: {} },
        { provide: AvatarModularService, useValue: {} },
        { provide: LoggerService, useValue: { error: vi.fn(), warn: vi.fn() } },
        provideWorldAudioTesting(),
      ],
    });
    const state = runInInjectionContext(
      injector,
      () => new World3dService(),
    ) as unknown as SnowInternals;
    state.biome = 'snow';
    state.currentTheme = 'tabletop';
    state.environmentGroup = new THREE.Group();
    state.tabletopBg = new THREE.Texture();
    state.initSnowScenery();
    state.setEffectsEnabled(true);
    const valley = state.snowScenery!;
    expect(valley).not.toBeNull();
    expect(state.environmentGroup.visible).toBe(false);
    state.setEffectsEnabled(false);
    expect(valley.group.visible).toBe(false);
    expect(state.environmentGroup.visible).toBe(true);
    expect(state.scene.background).toBe(state.tabletopBg);
    state.setEffectsEnabled(true);
    expect(state.snowScenery).toBe(valley);
    state.disposeSnowScenery();
    expect(state.snowScenery).toBeNull();
    expect(valley.group.parent).toBeNull();
  });
});
