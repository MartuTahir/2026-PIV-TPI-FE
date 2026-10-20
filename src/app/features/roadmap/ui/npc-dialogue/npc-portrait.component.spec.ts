import { ComponentFixture, TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';

import * as THREE from 'three';

import type { MentorLook } from '../../domain/npc/mentor-look';
import { DEFAULT_MENTOR_LOOK, mentorAvatarConfig } from '../../domain/npc/mentor-look';
import type { NpcCharacter } from '../../domain/npc/npc-dialogue';
import { AvatarModularService } from '../../engine/avatar-modular.service';
import { NpcPortraitComponent } from './npc-portrait.component';

/** A fake `THREE.WebGLRenderer`: only what the portrait uses, plus the two cleanup calls. */
interface FakeRenderer {
  setPixelRatio: () => void;
  setSize: () => void;
  render: () => void;
  forceContextLoss: () => void;
  dispose: () => void;
}

/** What the fake renderers of this spec did, and whether the next one must fail. */
interface ThreeMockState {
  renderers: FakeRenderer[];
  failNext: boolean;
}

/**
 * State shared with the `three` mock below. The factory is hoisted above the imports, so it can
 * only reach globals.
 */
const threeState = (): ThreeMockState => {
  const scope = globalThis as unknown as { __npcPortraitThree?: ThreeMockState };
  return (scope.__npcPortraitThree ??= { renderers: [], failNext: false });
};

// jsdom has no WebGL, so the real renderer always throws: fake it to cover both paths. The
// original module is used as the prototype instead of being spread: spreading reads it eagerly,
// and that read hits the binding of the importer still being initialised (TDZ).
vi.mock('three', async importOriginal => {
  const actual = await importOriginal<typeof import('three')>();
  const scope = globalThis as unknown as { __npcPortraitThree?: ThreeMockState };
  const state = (scope.__npcPortraitThree ??= { renderers: [], failNext: false });
  const mock = Object.create(actual) as Record<string, unknown>;
  return Object.assign(mock, {
    WebGLRenderer: function MockWebGLRenderer(): FakeRenderer {
      if (state.failNext) {
        state.failNext = false;
        throw new Error('WebGL unavailable');
      }
      const renderer: FakeRenderer = {
        setPixelRatio: () => undefined,
        setSize: () => undefined,
        render: () => undefined,
        forceContextLoss: () => undefined,
        dispose: () => undefined,
      };
      state.renderers.push(renderer);
      return renderer;
    },
  });
});

const LIBRARIAN: NpcCharacter = {
  name: 'Hernán',
  kind: 'adventurer',
  file: '',
  emoji: '🧙',
  greeting: 'npc.greeting.archibaldo',
};

const SNOW_LOOK: MentorLook = { ...DEFAULT_MENTOR_LOOK, hair: 'long' };

describe('NpcPortraitComponent', () => {
  let fixture: ComponentFixture<NpcPortraitComponent>;

  const mockAvatarService = {
    buildAvatar: vi.fn((): Promise<{ group: THREE.Group }> => {
      const group = new THREE.Group();
      group.add(new THREE.Mesh(new THREE.BoxGeometry(1, 2, 1)));
      return Promise.resolve({ group });
    }),
  };

  beforeEach(async () => {
    vi.clearAllMocks();
    threeState().renderers.length = 0;
    threeState().failNext = false;

    await TestBed.configureTestingModule({
      imports: [NpcPortraitComponent],
      providers: [{ provide: AvatarModularService, useValue: mockAvatarService }],
    }).compileComponents();

    fixture = TestBed.createComponent(NpcPortraitComponent);
  });

  it('falls back to emoji when WebGL is unavailable', () => {
    threeState().failNext = true;
    fixture.componentRef.setInput('character', LIBRARIAN);
    fixture.detectChanges();
    fixture.detectChanges();

    const emoji = (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(
      '.npc-portrait-emoji',
    );
    expect(emoji?.textContent?.trim()).toBe('🧙');
  });

  it('builds the avatar of the librarian with the look and the biome of the world', async () => {
    fixture.componentRef.setInput('character', LIBRARIAN);
    fixture.componentRef.setInput('look', SNOW_LOOK);
    fixture.componentRef.setInput('biome', 'snow');
    fixture.detectChanges();

    await vi.waitFor(() =>
      expect(mockAvatarService.buildAvatar).toHaveBeenCalledWith(
        mentorAvatarConfig(SNOW_LOOK, 'snow'),
      ),
    );

    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('canvas.npc-portrait-canvas')).toBeTruthy();
    expect(root.querySelector('.npc-portrait-emoji')).toBeNull();
  });

  it('cleans up resources and forces context loss on destroy', async () => {
    fixture.componentRef.setInput('character', LIBRARIAN);
    fixture.detectChanges();
    await vi.waitFor(() => expect(threeState().renderers.length).toBe(1));

    const renderer = threeState().renderers[0];
    const forceContextLoss = vi.spyOn(renderer, 'forceContextLoss');
    const dispose = vi.spyOn(renderer, 'dispose');

    fixture.destroy();

    expect(forceContextLoss).toHaveBeenCalledTimes(1);
    expect(dispose).toHaveBeenCalledTimes(1);
  });

  it('renders svg for alien character', () => {
    const alienChar: NpcCharacter = {
      name: 'Zorg',
      kind: 'alien',
      file: 'alien_npc.glb',
      emoji: '👽',
      greeting: 'npc.greeting.zorg',
    };
    fixture.componentRef.setInput('character', alienChar);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const svg = root.querySelector<SVGElement>('svg.npc-portrait-svg');
    expect(svg).toBeTruthy();
    expect(root.querySelector('.alien-head')).toBeTruthy();
  });

  it('renders svg for astronaut character', () => {
    const astronautChar: NpcCharacter = {
      name: 'Nova',
      kind: 'astronaut',
      file: 'astronaut_1.glb',
      emoji: '🧑‍🚀',
      greeting: 'npc.greeting.nova',
    };
    fixture.componentRef.setInput('character', astronautChar);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const svg = root.querySelector<SVGElement>('svg.npc-portrait-svg');
    expect(svg).toBeTruthy();
    expect(root.querySelector('.astronaut-helmet')).toBeTruthy();
  });

  it('renders svg for mech character', () => {
    const mechChar: NpcCharacter = {
      name: 'Unit-7',
      kind: 'mech',
      file: 'mech_1.glb',
      emoji: '🤖',
      greeting: 'npc.greeting.unit7',
    };
    fixture.componentRef.setInput('character', mechChar);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const svg = root.querySelector<SVGElement>('svg.npc-portrait-svg');
    expect(svg).toBeTruthy();
    expect(root.querySelector('.mech-head')).toBeTruthy();
  });
});
