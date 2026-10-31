import { columnStickyTop, stickyInsetOf } from './community-sticky-top';

describe('columnStickyTop', () => {
  const rem = 16;

  it('sticks one rem below the sticky header when the column fits', () => {
    expect(columnStickyTop({ view: 800, columnHeight: 300, rem, inset: 0 })).toBe(16);
    expect(columnStickyTop({ view: 800, columnHeight: 300, rem, inset: 120 })).toBe(136);
  });

  it('moves up by the part that does not fit, so the end of the column shows', () => {
    expect(columnStickyTop({ view: 600, columnHeight: 900, rem, inset: 0 })).toBe(-316);
  });

  it('does not let the sticky header shrink the room of a column that is taller than the view', () => {
    const withoutHeader = columnStickyTop({ view: 600, columnHeight: 900, rem, inset: 0 });
    expect(columnStickyTop({ view: 600, columnHeight: 900, rem, inset: 120 })).toBe(withoutHeader);
  });

  it('bottom-aligns a column that fits the view but not the room under the header', () => {
    // 600 - 120 - 2 * 16 = 448 of room: a 500px column cannot sit below the header.
    expect(columnStickyTop({ view: 600, columnHeight: 500, rem, inset: 120 })).toBe(84);
  });
});

describe('stickyInsetOf', () => {
  function stickyNav(top: string, height: number): HTMLElement {
    const nav = document.createElement('nav');
    nav.style.position = 'sticky';
    nav.style.top = top;
    Object.defineProperty(nav, 'offsetHeight', { value: height });
    return nav;
  }

  it('is the sticky offset of the nav plus its height', () => {
    expect(stickyInsetOf(stickyNav('56px', 48))).toBe(104);
  });

  it('is zero without a nav', () => {
    expect(stickyInsetOf(null)).toBe(0);
  });

  it('is zero when the nav does not stick', () => {
    const nav = document.createElement('nav');
    Object.defineProperty(nav, 'offsetHeight', { value: 48 });
    expect(stickyInsetOf(nav)).toBe(0);
  });
});
