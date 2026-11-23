import { driver, type Driver } from 'driver.js';
import { afterEach, describe, expect, it, vi } from 'vitest';

describe('Student tour driver integration', () => {
  let tour: Driver | undefined;

  afterEach(() => {
    tour?.destroy();
    tour = undefined;
    document.body.replaceChildren();
  });

  it('keeps a close button visible while a page target is still loading', async () => {
    tour = driver({
      animate: false,
      waitForElement: 100,
      steps: [{ element: '#late-target', popover: { title: 'Loading target' } }],
    });

    tour.drive();

    await vi.waitFor(() => {
      expect(document.querySelector('.driver-overlay')).not.toBeNull();
      expect(document.querySelector('.driver-popover-close-btn')).not.toBeNull();
    });
  });

  it('removes the overlay after an unreachable page target times out', async () => {
    document.body.innerHTML = '<div id="present"></div>';
    tour = driver({
      animate: false,
      waitForElement: 20,
      overlayClickBehavior: 'none',
      onElementMissing: (_element, _step, { cause, driver: activeTour }) => {
        if (cause === 'timeout') activeTour.destroy();
      },
      steps: [
        { element: '#present', popover: { title: 'First target' } },
        { element: '#never-renders', popover: { title: 'Missing target' } },
      ],
    });

    tour.drive();

    await vi.waitFor(() => expect(document.querySelector('.driver-overlay')).not.toBeNull());
    tour.moveNext();
    await vi.waitFor(() => expect(document.querySelector('.driver-overlay')).toBeNull());
    expect(tour.isActive()).toBe(false);
  });
});
