import { describe, expect, it } from 'vitest';
import { fogAnchorsOf, fogNodeOf } from './fog-spots';
import type { WorldLayout } from './world-gen';

/** Only the fields the fog reads: where each tower and chest is drawn and what it waits for. */
function fogLayout(): Pick<WorldLayout, 'modules' | 'attachments'> {
  return {
    modules: [
      { moduleId: 't1', q: 1, r: 0, ox: 0, oz: 0 },
      { moduleId: 't2', q: 2, r: 0, ox: 0, oz: 0 },
    ],
    attachments: [
      { attachmentId: 'own', moduleId: 't1', q: 1, r: 1, ox: 0, oz: 0, prerequisites: ['p'] },
      { attachmentId: 'follow', moduleId: 't1', q: 1, r: 2, ox: 0, oz: 0 },
      {
        attachmentId: 'reached',
        moduleId: 't2',
        q: 2,
        r: 1,
        ox: 0,
        oz: 0,
        prerequisites: ['done'],
      },
    ],
  } as unknown as Pick<WorldLayout, 'modules' | 'attachments'>;
}

describe('fogNodeOf', () => {
  it('follows each chest independently of its tower', () => {
    expect(fogNodeOf({ id: 'chest', prerequisites: ['a'] }, 'tower')).toBe('chest');
    expect(fogNodeOf({ id: 'chest', prerequisites: [] }, 'tower')).toBe('chest');
    expect(fogNodeOf({ id: 'chest' }, 'tower')).toBe('chest');
  });
});

describe('fogAnchorsOf', () => {
  it('draws dense fog over a blocked tower and lighter fog over its chests', () => {
    const anchors = fogAnchorsOf(
      fogLayout(),
      id => id === 't2' || id === 'done' || id === 'reached',
    );

    expect(anchors.map(a => [a.nodeId, a.placementId, a.dense])).toEqual([
      ['t1', 't1', true],
      ['own', 'own', false],
      ['follow', 'follow', false],
    ]);
  });

  it('reveals the chest whose own prerequisite is met while its tower stays fogged', () => {
    const anchors = fogAnchorsOf(
      fogLayout(),
      id => id === 't2' || id === 'done' || id === 'own' || id === 'reached',
    );

    expect(anchors.map(a => [a.nodeId, a.placementId])).toEqual([
      ['t1', 't1'],
      ['follow', 'follow'],
    ]);
  });

  it('never fogs the start stretches nor the unit-content stretch', () => {
    const layout = {
      modules: [{ moduleId: '__content_u1', q: 0, r: 0, ox: 0, oz: 0 }],
      attachments: [],
    } as unknown as Pick<WorldLayout, 'modules' | 'attachments'>;

    expect(fogAnchorsOf(layout, () => false)).toEqual([]);
  });

  it('keeps an entry chest visible while the tower waiting for it stays fogged', () => {
    const anchors = fogAnchorsOf(fogLayout(), id => id === 'follow');
    expect(anchors.some(anchor => anchor.placementId === 'follow')).toBe(false);
    expect(anchors.some(anchor => anchor.placementId === 't1')).toBe(true);
  });
});
