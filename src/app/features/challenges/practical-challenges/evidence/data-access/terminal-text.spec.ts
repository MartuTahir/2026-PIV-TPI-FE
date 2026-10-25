import { cleanTerminalText } from './terminal-text';

describe('cleanTerminalText', () => {
  it('drops the shell-integration mark that the backend stored with its control pictures', () => {
    expect(cleanTerminalText('␛]633;CEverything up-to-date\n')).toBe('Everything up-to-date\n');
  });

  it('drops the same mark written with the real escape character', () => {
    expect(cleanTerminalText('\u001b]633;Cdone')).toBe('done');
    expect(cleanTerminalText('\u001b]133;Bprompt')).toBe('prompt');
  });

  it('drops a whole terminated command, whichever way it ends', () => {
    expect(cleanTerminalText('\u001b]633;E;git push\u0007Everything up-to-date')).toBe(
      'Everything up-to-date',
    );
    expect(cleanTerminalText('␛]0;título␇salida')).toBe('salida');
    expect(cleanTerminalText('\u001b]8;;https://example.com\u001b\\enlace')).toBe('enlace');
  });

  it('keeps the output that follows a mark even when the mark has no terminator', () => {
    expect(cleanTerminalText('␛]633;D;0\nlisto')).toBe('\nlisto');
    expect(cleanTerminalText('␛]633;D\nlisto')).toBe('\nlisto');
  });

  it('removes colours and cursor movements but keeps the words', () => {
    expect(cleanTerminalText('\u001b[1;32mBUILD SUCCESS\u001b[0m')).toBe('BUILD SUCCESS');
    expect(cleanTerminalText('␛[2K␛[1Gcargando')).toBe('cargando');
  });

  it('removes stray escapes, bells and control characters', () => {
    expect(cleanTerminalText('a␛b␇c\u0007d\u0000e')).toBe('abcde');
  });

  it('keeps tabs and line breaks, and writes every line break as a single newline', () => {
    expect(cleanTerminalText('a\tb\r\nc\rd\ne')).toBe('a\tb\nc\nd\ne');
  });

  it('leaves plain text, and the empty text, as they are', () => {
    expect(cleanTerminalText('mvn -B verify')).toBe('mvn -B verify');
    expect(cleanTerminalText('')).toBe('');
  });
});
