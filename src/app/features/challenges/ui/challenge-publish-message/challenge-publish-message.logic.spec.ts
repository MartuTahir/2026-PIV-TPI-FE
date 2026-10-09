import { describe, expect, it, vi } from 'vitest';

import {
  BODY_MAX_LENGTH,
  CUSTOM_TEXT_MAX_LENGTH,
  TITLE_MAX_LENGTH,
  buildFallbackMessage,
  composeNotificationBody,
  formatDueDate,
  stripHtmlToPlainText,
  truncateWithEllipsis,
} from './challenge-publish-message.logic';

describe('stripHtmlToPlainText', () => {
  it('stripHtmlToPlainText_emptyString_returnsEmptyString', () => {
    expect(stripHtmlToPlainText('')).toBe('');
  });

  it('stripHtmlToPlainText_boldTag_removesMarkupKeepsText', () => {
    expect(stripHtmlToPlainText('<b>Importante</b>')).toBe('Importante');
  });

  it('stripHtmlToPlainText_scriptTag_neverExecutesAndStripsContent', () => {
    const windowAlertSpy = vi.spyOn(window, 'alert').mockImplementation(vi.fn());

    const result = stripHtmlToPlainText('<script>alert("pwned")</script>Hola');

    expect(windowAlertSpy).not.toHaveBeenCalled();
    expect(result).not.toContain('<script>');
    expect(result).not.toContain('alert(');
    expect(result.trim()).toBe('Hola');

    windowAlertSpy.mockRestore();
  });

  it('stripHtmlToPlainText_mixedMarkup_containsNoAngleBracketsOrEscapedEntities', () => {
    const result = stripHtmlToPlainText('<b>Importante</b>: <i>leer</i> con atención');

    expect(result).not.toContain('<');
    expect(result).not.toContain('>');
    expect(result).not.toContain('&lt;');
    expect(result).not.toContain('&gt;');
  });

  it('stripHtmlToPlainText_plainText_returnsUnchanged', () => {
    expect(stripHtmlToPlainText('Sin ninguna marca')).toBe('Sin ninguna marca');
  });
});

describe('truncateWithEllipsis', () => {
  it('truncateWithEllipsis_underLimit_returnsUnchanged', () => {
    expect(truncateWithEllipsis('hola', 10)).toBe('hola');
  });

  it('truncateWithEllipsis_atLimit_returnsUnchanged', () => {
    const value = 'a'.repeat(10);
    expect(truncateWithEllipsis(value, 10)).toBe(value);
  });

  it('truncateWithEllipsis_overLimit_cutsAndAppendsEllipsis', () => {
    const value = 'a'.repeat(15);
    const result = truncateWithEllipsis(value, 10);

    expect(result.length).toBe(10);
    expect(result.endsWith('…')).toBe(true);
    expect(result).toBe('a'.repeat(9) + '…');
  });
});

describe('formatDueDate', () => {
  it('formatDueDate_validIsoDate_returnsFormattedString', () => {
    const result = formatDueDate('2026-10-15T18:30:00Z', 'en-US');

    expect(result).not.toBe('2026-10-15T18:30:00Z');
    expect(result).toMatch(/\d{2}\/\d{2}\/\d{4}/);
  });

  it('formatDueDate_unparseableValue_fallsBackToRawStringWithoutThrowing', () => {
    expect(() => formatDueDate('not-a-real-date', 'en-US')).not.toThrow();
    expect(formatDueDate('not-a-real-date', 'en-US')).toBe('not-a-real-date');
  });
});

describe('buildFallbackMessage', () => {
  it('buildFallbackMessage_matchesComposeNotificationBodys_ownBlankBranch', () => {
    const title = 'Desafío de arrays';
    const dueDate = '2026-10-15T18:30:00Z';
    const locale = 'en-US';

    expect(buildFallbackMessage(title, dueDate, locale)).toBe(
      composeNotificationBody(title, dueDate, '', locale),
    );
  });

  it('buildFallbackMessage_capsTitleAtMaxLength_sameAsComposeNotificationBody', () => {
    const longTitle = 'T'.repeat(TITLE_MAX_LENGTH + 20);

    const result = buildFallbackMessage(longTitle, '2026-10-15T18:30:00Z', 'en-US');

    expect(result).toContain('T'.repeat(TITLE_MAX_LENGTH));
    expect(result).not.toContain('T'.repeat(TITLE_MAX_LENGTH + 1));
  });
});

describe('composeNotificationBody', () => {
  const title = 'Desafío de arrays';
  const dueDate = '2026-10-15T18:30:00Z';
  const locale = 'en-US';

  it('composeNotificationBody_blankCustomText_usesFallbackTemplate', () => {
    const formattedDueDate = formatDueDate(dueDate, locale);

    const result = composeNotificationBody(title, dueDate, '   ', locale);

    expect(result).toBe(`Nuevo desafío: ${title}. Fecha límite: ${formattedDueDate}`);
  });

  it('composeNotificationBody_nonBlankCustomText_usesPersonalizedTemplate', () => {
    const formattedDueDate = formatDueDate(dueDate, locale);

    const result = composeNotificationBody(title, dueDate, 'No te lo pierdas!', locale);

    expect(result).toBe(`${title} — No te lo pierdas! (Vence: ${formattedDueDate})`);
  });

  it('composeNotificationBody_titleOverMaxLength_getsPlainCutNoEllipsis', () => {
    const longTitle = 'T'.repeat(TITLE_MAX_LENGTH + 20);

    const result = composeNotificationBody(longTitle, dueDate, '', locale);

    expect(result).toContain('T'.repeat(TITLE_MAX_LENGTH));
    expect(result).not.toContain('T'.repeat(TITLE_MAX_LENGTH + 1));
    expect(result).not.toContain('…T');
  });

  it('composeNotificationBody_bodyOverMaxLength_isEllipsisTruncatedToExactMaxLength', () => {
    const longCustomText = 'x'.repeat(BODY_MAX_LENGTH);

    const result = composeNotificationBody(title, dueDate, longCustomText, locale);

    expect(result.length).toBe(BODY_MAX_LENGTH);
    expect(result.endsWith('…')).toBe(true);
  });

  it('composeNotificationBody_htmlInCustomText_strippedBeforeComposing', () => {
    const result = composeNotificationBody(
      title,
      dueDate,
      '<script>alert(1)</script>Vení!',
      locale,
    );

    expect(result).not.toContain('<script>');
    expect(result).toContain('Vení!');
  });
});

describe('constants', () => {
  it('exports the documented limits', () => {
    expect(CUSTOM_TEXT_MAX_LENGTH).toBe(300);
    expect(TITLE_MAX_LENGTH).toBe(100);
    expect(BODY_MAX_LENGTH).toBe(512);
  });
});
