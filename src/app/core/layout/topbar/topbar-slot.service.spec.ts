import { TemplateRef } from '@angular/core';

import { TopbarSlotService } from './topbar-slot.service';

describe('TopbarSlotService', () => {
  const template = (): TemplateRef<unknown> => ({}) as TemplateRef<unknown>;

  it('starts empty and holds the template a page sets', () => {
    const slot = new TopbarSlotService();
    const crumbs = template();

    expect(slot.content()).toBeNull();
    slot.set(crumbs);
    expect(slot.content()).toBe(crumbs);
  });

  it('clears only the template that is still shown', () => {
    const slot = new TopbarSlotService();
    const leaving = template();
    const arriving = template();

    slot.set(leaving);
    slot.set(arriving);
    slot.clear(leaving);
    expect(slot.content()).toBe(arriving);

    slot.clear(arriving);
    expect(slot.content()).toBeNull();
  });
});
