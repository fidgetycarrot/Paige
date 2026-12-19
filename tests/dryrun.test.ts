import { describe, expect, test } from 'bun:test';
import { dryRunText, loreCoverage } from '../src/dryrun';

describe('what the model sees', () => {
  const run = {
    messages: [{ role: 'system', content: 'Big preset block.' }, { role: 'system', content: 'Note from an extension.' }, { role: 'assistant', content: 'story' }],
    breakdown: [
      { type: 'block', name: 'Setup', content: 'Big preset block.', preCountedTokens: 500 },
      { type: 'chat_history', name: 'History', content: 'story', messageCount: 12, preCountedTokens: 9000 },
      { type: 'world_info', name: 'Dean', content: 'x'.repeat(8000), extensionName: undefined },
      { type: 'block', name: 'Notes', content: 'From LumiBooks', extensionName: 'LumiBooks' },
    ],
    tokenCount: { total_tokens: 12345, breakdown: [{ name: 'Setup', type: 'block', tokens: 480 }] },
    worldInfoStats: { totalCandidates: 20, activatedAfterBudget: 6, evictedByBudget: 2, estimatedTokens: 3000 },
  };
  test('lists every piece with its size, counts the chat instead of copying it, and labels extensions', () => {
    const { text, tokens } = dryRunText(run, 'My chat');
    expect(tokens).toBe(12345);
    expect(text).toContain('Preset block: Setup, ~480 tokens');
    expect(text).toContain('Chat history: History, 12 messages, ~9,000 tokens');
    expect(text).toContain('(added by the LumiBooks extension)');
    expect(text).toContain('6 of 20 entries fired');
    expect(text).toContain('2 dropped for lack of room');
    expect(text).not.toContain('### Chat history');
    expect(text).toContain('more characters left out');
    expect(text).toContain('### Not labeled (probably an extension or a macro)\nNote from an extension.');
    expect(text).not.toContain('### Not labeled (probably an extension or a macro)\nBig preset block.');
  });
  test('stays within its budget', () => {
    const { text } = dryRunText(run, 'My chat', 1500);
    expect(text.length).toBeLessThan(2200);
    expect(text).toContain('hit its size limit');
  });
});

test('lore coverage verifies saved pairs against both assembly and prompt, separate from unsaved changes and chat', () => {
  const origin = 'Name: Val\nWith {{user}}: Watching the door.';
  const short = '[Short]\nVal. Watches the door.';
  const long = '[Side character]\n' + origin;
  const block = { id: 'a', name: 'Val', type: 'Side character' as const, updatedAt: 1, body: 'UNSAVED', origin, source: { entryId: 'l' } };
  const source = { characterId: 'x', name: 'X', bookIds: [], entryIds: [], greetings: [], skipped: 0, broughtAt: 1,
    shorts: [{ group: 'Val', id: 's', content: short }] };
  const report = (pieces: string[], content: string, role = 'system') => loreCoverage({
    breakdown: pieces.map(s => ({ type: 'world_info', name: 'World Info Before: Val (' + (s === short ? 'Short' : 'Long') + ')', content: s })),
    messages: [{ role, content }], worldInfoStats: { activatedAfterBudget: pieces.length, evictedByBudget: 1 },
  }, { blocks: [block], source });
  expect(report([short], short)).toContain('Val — Short');
  expect(report([long], long.replace('{{user}}', 'Lee'))).toContain('Val — Long (full)');
  const resolved = long.replace('{{user}}', 'Jules');
  expect(report([resolved], resolved)).toContain('Val — Long (full)');
  expect(report([short, long], short + '\n' + long)).toContain('Both Short and Long');
  expect(report([long], short)).toContain('Unverified');
  expect(report([short], short, 'user')).toContain('Unverified');
  expect(report([short, short], short)).toContain('Unverified');
  const missing = report([], 'Val said something about a door.', 'assistant');
  expect(missing).toContain('Neither found');
  expect(missing).toContain('Individual causes are unknown');
  expect(missing).not.toMatch(/UNSAVED|door|Watching/);
  expect(loreCoverage({ messages: [], breakdown: [] }, { blocks: [block], source })).toContain('Unverified');
});
