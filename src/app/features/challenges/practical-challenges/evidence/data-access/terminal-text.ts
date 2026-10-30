/**
 * Readable text of what a terminal captured.
 *
 * The capture keeps the control sequences of the shell: colours, the window title and the marks
 * VS Code's shell integration writes around every command (`OSC 633`). The backend stores the
 * escape and bell characters as their "control picture" symbols (U+241B, U+2407), so they reach the
 * screen as `␛]633;C` in front of the real output. None of that is output, so it is removed.
 */

/** Escape and bell, as the terminal wrote them or as the backend stored them. */
const ESCAPE = '(?:\\u001b|\\u241b)';
const BELL = '(?:\\u0007|\\u2407)';

/** A whole operating-system command (title, hyperlink, integration mark) with its terminator. */
const TERMINATED_OSC = new RegExp(
  `${ESCAPE}\\][^\\n\\u0007\\u2407\\u001b\\u241b]*(?:${BELL}|${ESCAPE}\\\\)`,
  'g',
);

/**
 * A shell-integration mark whose terminator was lost: only the mark itself goes (`D` also carries
 * the exit code), because the text right after it is the command's real output.
 */
const BARE_INTEGRATION_MARK = new RegExp(`${ESCAPE}\\](?:633|133);(?:D(?:;-?\\d+)?|[A-Z])`, 'g');

/** Colour, cursor and erase commands. */
const CSI = new RegExp(`${ESCAPE}\\[[0-9;?]*[ -/]*[@-~]`, 'g');

/** Any other escape or bell that is left, and the control characters that print nothing. */
const STRAY_CONTROL = new RegExp(
  `${ESCAPE}|${BELL}|[\\u0000-\\u0008\\u000b\\u000c\\u000e-\\u001a\\u001c-\\u001f\\u007f]`,
  'g',
);

/**
 * @param text what the terminal captured
 * @returns the text a person would have read on the terminal, one line break per line
 */
export function cleanTerminalText(text: string): string {
  return text
    .replace(TERMINATED_OSC, '')
    .replace(BARE_INTEGRATION_MARK, '')
    .replace(CSI, '')
    .replace(STRAY_CONTROL, '')
    .replace(/\r\n?/g, '\n');
}
