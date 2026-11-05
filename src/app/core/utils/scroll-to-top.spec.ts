import { describe, expect, it } from 'vitest';

import { scrollPageToTop } from './scroll-to-top';

describe('scrollPageToTop', () => {
  it('puts the scrolling ancestor of the page back at its top', () => {
    const shell = document.createElement('main');
    shell.style.overflowY = 'auto';
    const page = document.createElement('section');
    shell.appendChild(page);
    document.body.appendChild(shell);
    shell.scrollTop = 120;
    // jsdom has no layout: it keeps the value we assign, which is what the helper resets.
    Object.defineProperty(shell, 'scrollTop', { value: 120, writable: true, configurable: true });

    scrollPageToTop(page);

    expect(shell.scrollTop).toBe(0);
    shell.remove();
  });

  it('leaves a page that is already at its top alone', () => {
    const page = document.createElement('section');
    document.body.appendChild(page);

    expect(() => scrollPageToTop(page)).not.toThrow();
    page.remove();
  });
});
