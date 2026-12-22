import { expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import { freshSession } from '../src/backend';
import type { Block } from '../src/blocks';
import type { Turn } from '../src/contracts';
import { draftKey, heldDraft } from '../src/premise';
import { premisePanel } from '../src/premise-view';
import { buildMessages, sheetText, SHEET_BUDGET } from '../src/prompt';

test('a full notebook makes room for kept openings with duplicate names and a requested side character', () => {
  const blocks: Block[] = [
    { id: '1', type: 'Lore', name: 'The town', body: 'A'.repeat(SHEET_BUDGET - 100) + 'LORE_END', updatedAt: 1 },
    { id: '2', type: 'First message', name: 'First message 4', body: 'B'.repeat(500) + 'DEFAULT_END', updatedAt: 1 },
    { id: '3', type: 'First message', name: 'First message 4', body: 'C'.repeat(500) + 'ALT_END', updatedAt: 1 },
    { id: '4', type: 'First message', name: 'Not kept', body: 'UNUSED', keep: false, updatedAt: 1 },
    { id: '5', type: 'Side character', name: 'Lin Farrow', body: 'D'.repeat(300) + 'LIN_END', updatedAt: 1 },
  ];
  const text = sheetText(blocks, false, false, false, 'Fix the timeline for Lin.');
  for (const piece of blocks.filter((b) => ['2', '3', '5'].includes(b.id)))
    expect(text.includes(piece.body)).toBe(true);
  expect(text.indexOf('DEFAULT_END')).toBeLessThan(text.indexOf('ALT_END'));
  expect(/LORE_END|UNUSED/.test(text)).toBe(false);
});

test('private brief reaches writing and leaves the shared prefix and read-only test prompt alone', () => {
  const input = { mode: 'full' as const, blocks: [], turns: [{ role: 'user' as const, content: 'Rework the scene.' }] };
  const pin = { ...input, adultPremise: 'PERSONAL_HOOK' };
  const written = buildMessages(pin);
  expect(written[0]).toEqual(buildMessages(input)[0]);
  expect(JSON.stringify(written).includes('PERSONAL_HOOK')).toBe(true);
  expect(JSON.stringify(buildMessages({ ...pin, review: 'Review only' })).includes('PERSONAL_HOOK')).toBe(false);
});

test('covered proposals expose neither names nor text, and opening the comparison is unavailable', () => {
  const previous = globalThis.document;
  const win = new Window();
  Object.assign(globalThis, { document: win.document });
  try {
    const session = freshSession('surprise');
    session.adultPremise = 'SECRET_BRIEF';
    session.turns.push({ role: 'user', content: 'Draft the cast.', at: 1 });
    const content = '\x60\x60\x60Main character\nName: SECRET_PERSON\n## Drive\nSECRET_WANT\n\x60\x60\x60';
    const turn: Turn = { role: 'assistant', content, at: 2, hold: 'pending', holdKey: draftKey(session, content, 2) };
    session.turns.push(turn);
    const ui = premisePanel({ save: async () => {}, decide: async () => {} });
    ui.update(session);
    const status = ui.status(session, turn, true);
    expect(status.outerHTML + ui.dialog.outerHTML).not.toMatch(/SECRET|Review changes/);
    expect(status.textContent).toContain('Save this draft');
    expect(heldDraft(session, turn).sheet[0].covered).toBe(true);
  } finally {
    Object.assign(globalThis, { document: previous });
    void win.happyDOM.close();
  }
});
