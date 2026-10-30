import { applyMarkdown } from './markdown-format';

describe('applyMarkdown', () => {
  describe('inline commands', () => {
    it('wraps the selection in bold markers and keeps the text selected', () => {
      expect(applyMarkdown('say hello now', 4, 9, 'bold')).toEqual({
        value: 'say **hello** now',
        selectionStart: 6,
        selectionEnd: 11,
      });
    });

    it('inserts markers around the cursor when nothing is selected', () => {
      expect(applyMarkdown('ab', 1, 1, 'bold')).toEqual({
        value: 'a****b',
        selectionStart: 3,
        selectionEnd: 3,
      });
    });

    it('wraps in italic and inline code markers', () => {
      expect(applyMarkdown('word', 0, 4, 'italic').value).toBe('*word*');
      expect(applyMarkdown('word', 0, 4, 'code').value).toBe('`word`');
    });

    it('removes the markers when the selection includes them', () => {
      expect(applyMarkdown('a **b** c', 2, 7, 'bold')).toEqual({
        value: 'a b c',
        selectionStart: 2,
        selectionEnd: 3,
      });
    });

    it('removes the markers when they surround the selection', () => {
      expect(applyMarkdown('a **b** c', 4, 5, 'bold')).toEqual({
        value: 'a b c',
        selectionStart: 2,
        selectionEnd: 3,
      });
    });

    it('does not mistake bold markers for italic ones', () => {
      expect(applyMarkdown('**b**', 0, 5, 'italic').value).toBe('***b***');
    });

    it('handles a selection at both edges of the string', () => {
      expect(applyMarkdown('x', 0, 1, 'italic')).toEqual({
        value: '*x*',
        selectionStart: 1,
        selectionEnd: 2,
      });
    });

    it('counts unicode text by UTF-16 positions', () => {
      expect(applyMarkdown('hi 😀 ñ', 3, 5, 'bold')).toEqual({
        value: 'hi **😀** ñ',
        selectionStart: 5,
        selectionEnd: 7,
      });
    });

    it('wraps every line of a multi-line selection as one block', () => {
      expect(applyMarkdown('a\nb', 0, 3, 'bold').value).toBe('**a\nb**');
    });
  });

  describe('link', () => {
    it('uses the selection as label and selects the url placeholder', () => {
      expect(applyMarkdown('see docs', 4, 8, 'link')).toEqual({
        value: 'see [docs](https://)',
        selectionStart: 11,
        selectionEnd: 19,
      });
    });

    it('inserts a template and selects its label when nothing is selected', () => {
      expect(applyMarkdown('', 0, 0, 'link')).toEqual({
        value: '[text](https://)',
        selectionStart: 1,
        selectionEnd: 5,
      });
    });
  });

  describe('line commands', () => {
    it('prefixes each selected line with a list marker', () => {
      expect(applyMarkdown('a\nb\nc', 0, 3, 'list')).toEqual({
        value: '- a\n- b\nc',
        selectionStart: 0,
        selectionEnd: 7,
      });
    });

    it('works from the middle of a line and shifts a collapsed cursor', () => {
      expect(applyMarkdown('one\ntwo', 5, 5, 'quote')).toEqual({
        value: 'one\n> two',
        selectionStart: 7,
        selectionEnd: 7,
      });
    });

    it('toggles the prefix off when every line already has it', () => {
      expect(applyMarkdown('- a\n- b', 0, 7, 'list')).toEqual({
        value: 'a\nb',
        selectionStart: 0,
        selectionEnd: 3,
      });
    });

    it('adds the prefix only to the lines that lack it', () => {
      expect(applyMarkdown('- a\nb', 0, 5, 'list').value).toBe('- a\n- b');
    });

    it('toggles a heading on and off', () => {
      const on = applyMarkdown('Title', 0, 0, 'heading');
      expect(on.value).toBe('## Title');
      expect(applyMarkdown(on.value, on.selectionStart, on.selectionEnd, 'heading').value).toBe(
        'Title',
      );
    });

    it('does not include the next line when the selection ends after a newline', () => {
      expect(applyMarkdown('a\nb', 0, 2, 'quote').value).toBe('> a\nb');
    });

    it('skips blank lines inside a multi-line selection', () => {
      expect(applyMarkdown('a\n\nb', 0, 4, 'list').value).toBe('- a\n\n- b');
    });
  });
});
