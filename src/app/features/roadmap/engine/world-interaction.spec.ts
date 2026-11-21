import '@angular/compiler';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { World3dService } from './world-3d.service';
import { AssetCacheService } from './asset-cache.service';
import { AvatarModularService } from './avatar-modular.service';
import { LoggerService } from '../../../core/logger/logger.service';

interface InteractionState {
  scene: THREE.Scene;
  layout: unknown;
  controlsBlocked: boolean;
  walk: Set<string>;
  colliders: [];
  nearNpc: { spot: { moduleId: string }; ctl: { root: THREE.Group; startTalk(): void } };
  callbacks: { onNearNpc: ReturnType<typeof vi.fn> };
  charController: {
    char: THREE.Group;
    clearTarget(): void;
    setViewFirst(first: boolean): void;
    hexAt(x: number, z: number): string;
    setTarget: ReturnType<typeof vi.fn>;
    hasTarget(): boolean;
  };
  camController: { camera: THREE.Camera; mode: string; startDialogue: ReturnType<typeof vi.fn> };
  clickMarker?: {
    mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
    update(t: number, animate: boolean): void;
    dispose(): void;
  };
  moveToScreenPoint(x: number, y: number, canvas: HTMLCanvasElement): void;
}

function setup(): { world: World3dService; state: InteractionState } {
  TestBed.configureTestingModule({
    providers: [
      World3dService,
      { provide: AssetCacheService, useValue: {} },
      { provide: AvatarModularService, useValue: {} },
      { provide: LoggerService, useValue: { warn: vi.fn(), error: vi.fn() } },
    ],
  });
  const world = TestBed.inject(World3dService),
    state = world as unknown as InteractionState;
  const camera = new THREE.OrthographicCamera(-4, 4, 4, -4, 0.1, 30);
  camera.position.set(0, 10, 0);
  camera.up.set(0, 0, -1);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
  state.camController = { camera, mode: 'follow', startDialogue: vi.fn() };
  state.charController = {
    char: new THREE.Group(),
    clearTarget: vi.fn(),
    setViewFirst: vi.fn(),
    hexAt: (): string => '0,0',
    setTarget: vi.fn(),
    hasTarget: (): boolean => true,
  };
  state.layout = { city: false };
  state.walk = new Set(['0,0']);
  state.colliders = [];
  return { world, state };
}

describe('world click feedback and NPC priority', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('marks the clicked ground point briefly, reuses the marker and stays still with reduced motion', () => {
    const { state } = setup();
    const canvas = document.createElement('canvas');
    vi.spyOn(canvas, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      top: 0,
      width: 800,
      height: 600,
    } as DOMRect);
    state.moveToScreenPoint(400, 300, canvas);
    expect(state.charController.setTarget).toHaveBeenCalled();
    const marker = state.clickMarker;
    expect(marker).toBeDefined();
    expect(marker!.mesh.visible).toBe(true);
    expect(marker!.mesh.position.x).toBeCloseTo(0);
    expect(marker!.mesh.position.z).toBeCloseTo(0);
    const positions = marker!.mesh.geometry.getAttribute('position').array.slice();
    marker!.update(0.2, false);
    expect(marker!.mesh.geometry.getAttribute('position').array).toEqual(positions);
    marker!.update(1, false);
    expect(marker!.mesh.visible).toBe(false);
    state.moveToScreenPoint(500, 300, canvas);
    expect(state.clickMarker).toBe(marker);
    expect(marker!.mesh.visible).toBe(true);
    state.controlsBlocked = true;
    state.charController.setTarget.mockClear();
    state.moveToScreenPoint(400, 300, canvas);
    expect(state.charController.setTarget).not.toHaveBeenCalled();
    const dispose = vi.spyOn(marker!.mesh.geometry, 'dispose');
    marker!.dispose();
    expect(dispose).toHaveBeenCalledTimes(1);
    expect(state.scene.children).not.toContain(marker!.mesh);
  });

  it('clears the proximity callback when starting a conversation so an absent NPC cannot remain selected', () => {
    const { state, world } = setup();
    state.nearNpc = {
      spot: { moduleId: 'teacher' },
      ctl: { root: new THREE.Group(), startTalk: vi.fn() },
    };
    state.callbacks = { onNearNpc: vi.fn() };
    world.startDialogue();
    expect(state.callbacks.onNearNpc).toHaveBeenCalledWith(null);
  });
});
