export type PredictableReason = 'sequence' | 'repeat' | 'keyboard';

const MIN_RUN = 4;
/** A pattern only matters when the password has this many chars (or fewer) that are not part of one. */
const MAX_UNPREDICTABLE_CHARS = 8;
const KEYBOARD_ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'].flatMap(row => [
  row,
  [...row].reverse().join(''),
]);

type Mask = boolean[];

function charClass(char: string): 'digit' | 'letter' | 'other' {
  if (/\d/.test(char)) return 'digit';
  return /[a-z]/.test(char) ? 'letter' : 'other';
}

function markRun(mask: Mask, start: number, length: number): void {
  for (let i = start; i < start + length; i++) mask[i] = true;
}

/** Runs of 4+ consecutive digits or letters, ascending or descending (1234, dcba). */
function markSequences(value: string, mask: Mask): boolean {
  let found = false;
  let start = 0;
  while (start < value.length - 1) {
    const step = value.charCodeAt(start + 1) - value.charCodeAt(start);
    const kind = charClass(value[start]);
    let end = start + 1;
    if ((step === 1 || step === -1) && kind !== 'other' && charClass(value[end]) === kind) {
      while (
        end + 1 < value.length &&
        value.charCodeAt(end + 1) - value.charCodeAt(end) === step &&
        charClass(value[end + 1]) === kind
      ) {
        end++;
      }
    }
    const length = end - start + 1;
    if (length >= MIN_RUN) {
      markRun(mask, start, length);
      found = true;
      start = end;
    } else {
      start++;
    }
  }
  return found;
}

/** Runs of 4+ equal chars (aaaa, 1111). */
function markRepeats(value: string, mask: Mask): boolean {
  let found = false;
  for (const match of value.matchAll(/(.)\1{3,}/g)) {
    markRun(mask, match.index, match[0].length);
    found = true;
  }
  return found;
}

/** 4+ adjacent keys on one keyboard row, in either direction (qwer, fdsa). */
function markKeyboardRuns(value: string, mask: Mask): boolean {
  let found = false;
  for (let i = 0; i + MIN_RUN <= value.length; i++) {
    const window = value.slice(i, i + MIN_RUN);
    if (KEYBOARD_ROWS.some(row => row.includes(window))) {
      markRun(mask, i, MIN_RUN);
      found = true;
    }
  }
  return found;
}

/**
 * Why a password is easy to guess, or null when it is not. This only drives a warning in the
 * strength meter: the backend never rejects a password for being predictable.
 * A pattern counts when little is left once its chars are set aside, so `Juan123456789`
 * (just `juan` left) is flagged but `MaximilianoPerez1234` is not.
 */
export function findPredictablePattern(password: string): PredictableReason | null {
  const value = password.toLowerCase();
  const mask: Mask = new Array<boolean>(value.length).fill(false);
  const reasons: PredictableReason[] = [];
  if (markSequences(value, mask)) reasons.push('sequence');
  if (markRepeats(value, mask)) reasons.push('repeat');
  if (markKeyboardRuns(value, mask)) reasons.push('keyboard');

  const unpredictable = mask.filter(marked => !marked).length;
  return reasons.length > 0 && unpredictable <= MAX_UNPREDICTABLE_CHARS ? reasons[0] : null;
}
