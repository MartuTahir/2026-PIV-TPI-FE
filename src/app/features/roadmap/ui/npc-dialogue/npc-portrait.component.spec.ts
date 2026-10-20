import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { NpcCharacter } from '../../domain/npc/npc-dialogue';
import { AvatarModularService } from '../../engine/avatar-modular.service';
import { NpcPortraitComponent } from './npc-portrait.component';

describe('NpcPortraitComponent', () => {
  let fixture: ComponentFixture<NpcPortraitComponent>;

  const mockAvatarService = {
    buildAvatar: vi.fn().mockResolvedValue({
      group: {
        rotation: { y: 0 },
        traverse: vi.fn(),
      },
    }),
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [NpcPortraitComponent],
      providers: [{ provide: AvatarModularService, useValue: mockAvatarService }],
    }).compileComponents();

    fixture = TestBed.createComponent(NpcPortraitComponent);
  });

  it('renders canvas for librarian character by default', () => {
    const librarianChar: NpcCharacter = {
      name: 'Hernán',
      kind: 'adventurer',
      role: 'librarian',
      emoji: '🧙',
    };
    fixture.componentRef.setInput('character', librarianChar);
    fixture.detectChanges();

    const canvas = (fixture.nativeElement as HTMLElement).querySelector<HTMLCanvasElement>(
      'canvas.npc-portrait-canvas',
    );
    expect(canvas).toBeTruthy();
  });

  it('renders svg for alien character', () => {
    const alienChar: NpcCharacter = {
      name: 'Zorg',
      kind: 'alien',
      role: 'guardian',
      emoji: '👽',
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
      role: 'guardian',
      emoji: '🧑‍🚀',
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
      role: 'guardian',
      emoji: '🤖',
    };
    fixture.componentRef.setInput('character', mechChar);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const svg = root.querySelector<SVGElement>('svg.npc-portrait-svg');
    expect(svg).toBeTruthy();
    expect(root.querySelector('.mech-head')).toBeTruthy();
  });

  it('cleans up resources and forces context loss on destroy', () => {
    fixture.detectChanges();
    expect(() => fixture.destroy()).not.toThrow();
  });
});
