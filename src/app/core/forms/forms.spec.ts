import { describe, expect, it } from 'vitest';

import { errorOf, focusFirstInvalid } from './index';

function field(
  touched: boolean,
  kinds: string[],
): { touched: () => boolean; errors: () => { kind: string }[] } {
  return {
    touched: (): boolean => touched,
    errors: (): { kind: string }[] => kinds.map(kind => ({ kind })),
  };
}

const translate = (key: string): string => `t:${key}`;

describe('errorOf', () => {
  it('shows nothing before the field is touched', () => {
    expect(errorOf(field(false, ['required']), 'form.errors.email', translate)).toBe('');
  });

  it('translates the first error once the field is touched', () => {
    expect(errorOf(field(true, ['required', 'email']), 'form.errors.email', translate)).toBe(
      't:form.errors.email.required',
    );
  });

  it('shows nothing when a touched field has no errors', () => {
    expect(errorOf(field(true, []), 'form.errors.email', translate)).toBe('');
  });
});

describe('focusFirstInvalid', () => {
  it('focuses the first aria-invalid element', async () => {
    const host = document.createElement('div');
    host.innerHTML = `
      <input id="ok" />
      <input id="first" aria-invalid="true" />
      <input id="second" aria-invalid="true" />`;
    document.body.appendChild(host);

    focusFirstInvalid(host);
    await new Promise(resolve => setTimeout(resolve, 50));

    expect(document.activeElement?.id).toBe('first');
    host.remove();
  });

  it('does nothing when no field is invalid', async () => {
    const host = document.createElement('div');
    host.innerHTML = '<input id="ok" />';
    document.body.appendChild(host);

    const previousActive = document.activeElement;
    focusFirstInvalid(host);
    await new Promise(resolve => setTimeout(resolve, 50));

    expect(document.activeElement).toBe(previousActive);
    host.remove();
  });
});
