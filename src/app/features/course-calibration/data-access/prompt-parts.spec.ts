import { describe, expect, it } from 'vitest';

import {
  agreesWithCriteria,
  criteriaBlock,
  hasOwnText,
  hasStaleWeights,
  joinPrompt,
  splitPrompt,
} from './prompt-parts';

const criteria = [
  { name: 'Claridad', weight: 40.5, description: 'Explica.' },
  { name: ' Uso de ejemplos ', weight: 59.5, description: 'Da ejemplos.' },
];
const block =
  '- Claridad (clave claridad, peso 40.5 %)\n- Uso de ejemplos (clave uso_de_ejemplos, peso 59.5 %)';
const text = `Quiero evaluar:\n${block}\nPara cada dimensión, tres niveles.\n\nArmá 3 casos.`;

describe('prompt parts', () => {
  it('writes the lines the server writes: name, key and weight', () => {
    expect(criteriaBlock(criteria)).toBe(block);
  });

  it('splits around the block and joins back to the very same text', () => {
    const parts = splitPrompt(text, criteria);
    expect(parts.head).toBe('Quiero evaluar:');
    expect(parts.tail).toBe('Para cada dimensión, tres niveles.\n\nArmá 3 casos.');
    expect(parts.locked).toBe(true);
    expect(joinPrompt(parts)).toBe(text);
  });

  it('does not find the block when a weight changed, so the text is not taken as agreeing', () => {
    const other = [{ ...criteria[0], weight: 50 }, criteria[1]];
    expect(agreesWithCriteria(text, other)).toBe(false);
    expect(agreesWithCriteria(text, criteria)).toBe(true);
    const parts = splitPrompt(text, other);
    expect(parts).toEqual({ head: text, block: '', tail: '', locked: false });
    expect(joinPrompt(parts)).toBe(text);
  });

  it('tells a prompt made for other weights from one with no criteria lines at all', () => {
    const other = [{ ...criteria[0], weight: 50 }, criteria[1]];
    expect(hasStaleWeights(text, other)).toBe(true);
    expect(hasStaleWeights(text, criteria)).toBe(false);
    expect(hasStaleWeights('Armá una rúbrica', criteria)).toBe(false);
  });

  it('adds no empty line when the text before or after the block is empty', () => {
    expect(joinPrompt({ head: '', block, tail: 'Armá 3 casos.', locked: true })).toBe(
      `${block}\nArmá 3 casos.`,
    );
    expect(joinPrompt({ head: 'Quiero evaluar:', block, tail: '', locked: true })).toBe(
      `Quiero evaluar:\n${block}`,
    );
    const onlyTail = `${block}\nArmá 3 casos.`;
    expect(joinPrompt(splitPrompt(onlyTail, criteria))).toBe(onlyTail);
  });

  it('does not take the criteria block alone as a request', () => {
    expect(hasOwnText({ head: '  ', tail: '\n' })).toBe(false);
    expect(hasOwnText({ head: '', tail: 'Armá 3 casos.' })).toBe(true);
  });
});
