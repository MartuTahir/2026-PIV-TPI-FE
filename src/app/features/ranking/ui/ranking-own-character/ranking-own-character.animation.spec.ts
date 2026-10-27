import { TestBed } from '@angular/core/testing';
import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
  type Mock,
  type MockInstance,
} from 'vitest';

import {
  AvatarModularService,
  type AvatarBuild,
} from '../../../harbor/data-access/avatar-modular.service';
import { RankingOwnCharacterComponent } from './ranking-own-character.component';

const graphics = vi.hoisted(() => ({ render: vi.fn(), dispose: vi.fn() }));
vi.mock('three', async () => {
  const { vi: mockTools } = await import('vitest');
  const actual = await mockTools.importActual<typeof import('three')>('three');
  return Object.assign({}, actual, {
    WebGLRenderer: class {
      setPixelRatio = vi.fn();
      setSize = vi.fn();
      render = graphics.render;
      dispose = graphics.dispose;
      forceContextLoss = vi.fn();
    },
  });
});

/** Exercise the rendering lifecycle with real Three animation bindings, without a GPU. */
describe('Ranking character idle animation', () => {
  let body: THREE.Group;
  let group: THREE.Group;
  let arm: THREE.Object3D;
  let detach: Mock<AvatarBuild['detach']>;
  let tick: Mock<AvatarBuild['tick']>;
  let loadAnimations: MockInstance<GLTFLoader['loadAsync']>;
  let buildAvatar: Mock<() => Promise<AvatarBuild>>;
  let reduced: boolean;
  let frame: FrameRequestCallback | undefined;
  let component: {
    draw(): Promise<void>;
    cleanup(): void;
    canvas: () => { nativeElement: HTMLCanvasElement };
    ready(): boolean;
    frame: number;
  };

  const clip = (name = 'Idle_A', value = 0.7): THREE.AnimationClip =>
    new THREE.AnimationClip(name, 1, [
      new THREE.NumberKeyframeTrack('Arm.rotation[z]', [0, 1], [value, value + 0.2]),
    ]);
  const gltf = (animations: THREE.AnimationClip[]): GLTF => ({ animations }) as GLTF;

  beforeEach(() => {
    vi.clearAllMocks();
    graphics.render.mockReset();
    reduced = false;
    frame = undefined;
    vi.stubGlobal('WebGL2RenderingContext', class {});
    vi.stubGlobal('matchMedia', () => ({ matches: reduced }));
    vi.stubGlobal(
      'requestAnimationFrame',
      vi.fn((callback: FrameRequestCallback) => {
        frame = callback;
        return 42;
      }),
    );
    vi.stubGlobal('cancelAnimationFrame', vi.fn());
    body = new THREE.Group();
    group = new THREE.Group();
    arm = new THREE.Object3D();
    arm.name = 'Arm';
    body.add(arm, new THREE.Mesh(new THREE.BoxGeometry(1, 2, 1)));
    group.add(body);
    detach = vi.fn<AvatarBuild['detach']>();
    tick = vi.fn<AvatarBuild['tick']>();
    buildAvatar = vi
      .fn<() => Promise<AvatarBuild>>()
      .mockResolvedValue({ group, body, baseHeight: 2, groundPet: null, tick, detach });
    loadAnimations = vi
      .spyOn(GLTFLoader.prototype, 'loadAsync')
      .mockResolvedValue(gltf([clip('Walk', 2), clip()]));
    TestBed.configureTestingModule({
      imports: [RankingOwnCharacterComponent],
      providers: [
        {
          provide: AvatarModularService,
          useValue: {
            load: vi.fn().mockResolvedValue(undefined),
            read: (): object => ({}),
            buildAvatar,
          },
        },
      ],
    });
    const fixture = TestBed.createComponent(RankingOwnCharacterComponent);
    const instance = fixture.componentInstance as unknown as typeof component;
    instance.canvas = (): { nativeElement: HTMLCanvasElement } => ({
      nativeElement: document.createElement('canvas'),
    });
    const draw = instance.draw.bind(instance);
    vi.spyOn(instance, 'draw').mockResolvedValue(undefined);
    component = {
      draw,
      cleanup: (): void => instance.cleanup(),
      ready: (): boolean => instance.ready(),
      canvas: instance.canvas,
      get frame(): number {
        return instance.frame;
      },
    };
  });

  afterEach(() => {
    component.cleanup();
    TestBed.resetTestingModule();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('applies Idle_A to the body before the first visible render', async () => {
    graphics.render.mockImplementation(() => expect(arm.rotation.z).toBeCloseTo(0.7));
    await component.draw();
    expect(loadAnimations).toHaveBeenCalledWith(
      'assets/harbor/world/characters/Rig_Medium_General.glb',
    );
    expect(graphics.render).toHaveBeenCalledOnce();
    expect(component.ready()).toBe(true);
    expect(group.rotation.y).toBe(0);
  });

  it('advances the idle and cosmetics on animation frames', async () => {
    await component.draw();
    frame?.(performance.now() + 50);
    expect(arm.rotation.z).toBeGreaterThan(0.7);
    expect(tick).toHaveBeenCalledOnce();
  });

  it('keeps the relaxed pose static with reduced motion', async () => {
    reduced = true;
    await component.draw();
    expect(arm.rotation.z).toBeCloseTo(0.7);
    expect(component.frame).toBe(0);
  });

  it('uses the first animation when Idle_A is absent', async () => {
    loadAnimations.mockResolvedValue(gltf([clip('Idle', 0.4)]));
    await component.draw();
    expect(arm.rotation.z).toBeCloseTo(0.4);
  });

  it('still displays the avatar if the animation request fails', async () => {
    loadAnimations.mockRejectedValue(new Error('offline'));
    await component.draw();
    expect(component.ready()).toBe(true);
  });

  it('still displays the avatar when no clips are available', async () => {
    loadAnimations.mockResolvedValue(gltf([]));
    await component.draw();
    expect(component.ready()).toBe(true);
  });

  it('stops and unbinds the mixer when leaving the screen', async () => {
    const stop = vi.spyOn(THREE.AnimationMixer.prototype, 'stopAllAction');
    const uncache = vi.spyOn(THREE.AnimationMixer.prototype, 'uncacheRoot');
    await component.draw();
    component.cleanup();
    expect(stop).toHaveBeenCalledOnce();
    expect(uncache).toHaveBeenCalledWith(body);
    expect(detach).toHaveBeenCalledOnce();
    expect(cancelAnimationFrame).toHaveBeenCalledWith(42);
  });

  it('detaches an avatar that finishes building after destruction', async () => {
    let finish!: (value: AvatarBuild) => void;
    buildAvatar.mockImplementation(
      () =>
        new Promise(resolve => {
          finish = resolve;
        }),
    );
    const drawing = component.draw();
    await vi.waitFor(() => expect(buildAvatar).toHaveBeenCalled());
    component.cleanup();
    finish({ group, body, baseHeight: 2, groundPet: null, tick, detach });
    await drawing;
    expect(detach).toHaveBeenCalledOnce();
    expect(loadAnimations).not.toHaveBeenCalled();
  });

  it('does not render when animation loading finishes after destruction', async () => {
    let finish!: (value: GLTF) => void;
    loadAnimations.mockImplementation(
      () =>
        new Promise(resolve => {
          finish = resolve;
        }),
    );
    const drawing = component.draw();
    await vi.waitFor(() => expect(loadAnimations).toHaveBeenCalled());
    component.cleanup();
    finish(gltf([clip()]));
    await drawing;
    expect(graphics.render).not.toHaveBeenCalled();
    expect(component.ready()).toBe(false);
  });
});
