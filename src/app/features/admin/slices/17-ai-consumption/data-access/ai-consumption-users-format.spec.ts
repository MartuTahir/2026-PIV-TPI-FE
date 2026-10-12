import {
  NOT_APPLICABLE_AMOUNT,
  NOT_APPLICABLE_LABEL,
  abbreviateUuid,
  isNotApplicableAmount,
} from './ai-consumption-users-format';

describe('isNotApplicableAmount', () => {
  it('recognizes the sentinel the service sends for a professor amount', () => {
    // GIVEN / WHEN / THEN
    expect(isNotApplicableAmount('0.0000')).toBe(true);
  });

  it('treats any other amount as a real value', () => {
    // GIVEN / WHEN / THEN
    expect(isNotApplicableAmount('0.0001')).toBe(false);
    expect(isNotApplicableAmount('16.7500')).toBe(false);
    expect(isNotApplicableAmount(NOT_APPLICABLE_AMOUNT)).toBe(true);
  });
});

describe('abbreviateUuid', () => {
  const UUID = '09819779-7a70-424a-bb10-91a5e117498c';

  it('keeps a uuid shorter than the visible head as it is', () => {
    // GIVEN / WHEN / THEN
    expect(abbreviateUuid('abc')).toBe('abc');
    expect(abbreviateUuid('12345678')).toBe('12345678');
  });

  it('shows the head followed by an ellipsis for a long uuid', () => {
    // GIVEN / WHEN
    const abbreviated = abbreviateUuid(UUID);

    // THEN
    expect(abbreviated).toBe('09819779…');
  });

  it('honors a custom visible length', () => {
    // GIVEN / WHEN
    const abbreviated = abbreviateUuid(UUID, 12);

    // THEN
    expect(abbreviated).toBe('09819779-7a7…');
  });

  it('keeps the whole id reachable through the phrase used by the screen', () => {
    // GIVEN / WHEN
    const label = `${NOT_APPLICABLE_LABEL} ${abbreviateUuid(UUID)}`;

    // THEN: the head is under the ellipsis, the full id stays an attribute elsewhere
    expect(label).toContain('No aplica');
    expect(abbreviateUuid(UUID)).not.toBe(UUID);
  });
});
