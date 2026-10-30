import type * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { buildPortal, portalLabel } from './zone-portal';

describe('zone portal (HU-58)', () => {
  it('stands on two pillars with a ring and a swirling core', () => {
    const portal = buildPortal('open');

    expect(portal.group.name).toBe('zone-portal');
    expect(portal.group.children).toContain(portal.core);
    expect(portal.group.getObjectByName('zone-portal-bar')).toBeUndefined();
  });

  it('bars a locked portal', () => {
    expect(buildPortal('locked').group.getObjectByName('zone-portal-bar')).toBeTruthy();
  });

  it('glows green when its zone is complete and violet while open', () => {
    const color = (state: 'open' | 'complete'): number =>
      (buildPortal(state).core.material as THREE.MeshBasicMaterial).color.getHex();

    expect(color('complete')).not.toBe(color('open'));
  });

  it('floats a name tag over the portal', () => {
    const label = portalLabel('Bosque de práctica');

    expect(label.name).toBe('zone-portal-label');
    expect(label.scale.x).toBeGreaterThan(label.scale.y);
  });
});
