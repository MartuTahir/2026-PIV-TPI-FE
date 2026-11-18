import { describe, expect, it } from 'vitest';

import { addPayload } from './course-notebook-page.component';

const extras = { name: '', labelIds: [] };

describe('addPayload', () => {
  it('tells apart two files and a link, so each add gets its own key', () => {
    const a = new File(['a'], 'a.pdf', { lastModified: 1 });
    const b = new File(['bb'], 'b.pdf', { lastModified: 1 });

    expect(addPayload({ ...extras, file: a })).toBe(addPayload({ ...extras, file: a }));
    expect(addPayload({ ...extras, file: a })).not.toBe(addPayload({ ...extras, file: b }));
    expect(addPayload({ ...extras, url: ' https://youtu.be/x ' })).toBe(
      addPayload({ ...extras, url: 'https://youtu.be/x' }),
    );
    expect(addPayload({ ...extras, url: 'https://youtu.be/x' })).not.toBe(
      addPayload({ ...extras, file: a }),
    );
  });
});
