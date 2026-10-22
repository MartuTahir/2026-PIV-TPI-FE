import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { AvatarModularService } from '../../engine/avatar-modular.service';
import { DEFAULT_MENTOR_LOOK } from '../../domain/npc/mentor-look';
import * as THREE from 'three';

import { findBone, MentorPreviewComponent, relaxedArmDirection } from './mentor-preview.component';

describe('MentorPreviewComponent (T-69.2)', () => {
  it('describes the guide for screen readers and explains a missing WebGL', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideSpanishI18n(),
        { provide: AvatarModularService, useValue: { buildAvatar: vi.fn() } },
      ],
    });
    const fixture = TestBed.createComponent(MentorPreviewComponent);
    fixture.componentRef.setInput('look', DEFAULT_MENTOR_LOOK);
    fixture.componentRef.setInput('name', 'Marta');
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;

    const canvas = el.querySelector('canvas');
    expect(canvas?.getAttribute('role')).toBe('img');
    expect(canvas?.getAttribute('aria-label')).toBe('Vista previa de Marta');
    // The test browser has no WebGL: the page says so instead of a blank box
    expect(el.textContent).toContain('no puede mostrar la vista previa 3D');
    fixture.destroy();
  });

  it('drops the box background only when transparent', () => {
    TestBed.configureTestingModule({
      providers: [
        provideSpanishI18n(),
        { provide: AvatarModularService, useValue: { buildAvatar: vi.fn() } },
      ],
    });
    const fixture = TestBed.createComponent(MentorPreviewComponent);
    fixture.componentRef.setInput('look', DEFAULT_MENTOR_LOOK);
    fixture.componentRef.setInput('name', 'Hernán');
    fixture.detectChanges();
    const box = (): Element | null =>
      (fixture.nativeElement as HTMLElement).querySelector('.preview');
    expect(box()?.classList.contains('transparent')).toBe(false);
    expect(box()?.classList.contains('companion')).toBe(false);

    fixture.componentRef.setInput('transparent', true);
    fixture.componentRef.setInput('waving', true);
    fixture.componentRef.setInput('companion', 'fox');
    fixture.detectChanges();
    expect(box()?.classList.contains('transparent')).toBe(true);
    expect(box()?.classList.contains('companion')).toBe(true);
    fixture.destroy();
  });
});

describe('findBone', () => {
  function rig(names: string[]): THREE.Group {
    const root = new THREE.Group();
    for (const name of names) {
      const bone = new THREE.Bone();
      bone.name = name;
      root.add(bone);
    }
    return root;
  }

  it('finds a bone by its runtime name (GLTFLoader drops the dots)', () => {
    const root = rig(['upperarml', 'lowerarmr', 'upperarmr', 'handr']);

    expect(findBone(root, 'upperarmr')?.name).toBe('upperarmr');
    expect(findBone(root, 'upperarm.r')?.name).toBe('upperarmr');
  });

  it('also matches the raw rig name, ignoring case, and tells left from right', () => {
    expect(findBone(rig(['UpperArm.R']), 'upperarmr')?.name).toBe('UpperArm.R');
    expect(findBone(rig(['upperarml', 'upperarm.l']), 'upperarmr')).toBeNull();
  });

  it('ignores nodes that are not bones', () => {
    const root = new THREE.Group();
    const node = new THREE.Object3D();
    node.name = 'head';
    root.add(node);

    expect(findBone(root, 'head')).toBeNull();
  });
});

describe('relaxedArmDirection', () => {
  it('points down and slightly away from the body on the given side', () => {
    const left = relaxedArmDirection(-1);
    const right = relaxedArmDirection(1);

    expect(left.y).toBeLessThan(-0.9);
    expect(left.x).toBeLessThan(0);
    expect(right.x).toBeCloseTo(-left.x);
    // About 17 degrees away from the body line by default, more when asked.
    expect(Math.atan2(Math.abs(left.x), -left.y)).toBeCloseTo(Math.atan(0.3));
    expect(relaxedArmDirection(-1, 0.42).x).toBeLessThan(left.x);
    expect(left.length()).toBeCloseTo(1);
  });
});
