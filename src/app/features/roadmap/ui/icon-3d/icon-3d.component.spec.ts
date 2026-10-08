import { ComponentFixture, TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { Icon3dComponent } from './icon-3d.component';
import { buildIconObject } from './icon-3d-geometries';
import type { IconKey } from '../../data-access/roadmap/roadmap.models';

const ICON_KEYS: IconKey[] = [
  'generic_star',
  'generic_gem',
  'generic_sword',
  'generic_book',
  'generic_lightning',
  'generic_medal',
  'generic_key',
  'generic_skull',
];

describe('buildIconObject (HU-43, T-43.3)', () => {
  it('builds a 3D object for every catalog icon without throwing', () => {
    for (const key of ICON_KEYS) {
      expect(buildIconObject(key)).toBeTruthy();
    }
  });
});

describe('Icon3dComponent', () => {
  it('creates and destroys without throwing, even where WebGL is unavailable (jsdom)', () => {
    TestBed.configureTestingModule({ imports: [Icon3dComponent] });
    const fixture: ComponentFixture<Icon3dComponent> = TestBed.createComponent(Icon3dComponent);
    fixture.componentRef.setInput('iconKey', 'generic_sword');

    expect(() => fixture.detectChanges()).not.toThrow();
    expect(() => fixture.destroy()).not.toThrow();
  });
});
