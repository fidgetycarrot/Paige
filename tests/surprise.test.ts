import { describe, expect, test } from 'bun:test';
import { parseBlocks, upsertBlocks, type Block } from '../src/blocks';
import type { Session } from '../src/contracts';
import { buildMessages } from '../src/prompt';
import { buildStage, checkMessages, checkVerdict, cover, coverReply, nextStep, onDayOne, playerLine, publicBlocks, publicLabel, publicSaved, readBuildList } from '../src/surprise';

const DAY = '```Notes\nName: Day one\nYou moved into the lighthouse two months ago. **Odile** runs the lamp. You two play cards on Sundays and have slept together once. Nobody else knows.\n```';
const LIST = '```Notes\nName: Build list\n- Main character: Odile Farrow\n- Side character: Teague Morrow — the ferryman\n- Item: The forged will\n* Location: The lamp room\n- First messages: 2\n- Narrator: ignored\n```';
const ODILE = '```Main character\nName: Odile Farrow\n## Appearance\nHair: red\nEyes: grey\nUsual outfit: oilskin coat\n## Look\nA tall redhead in an oilskin coat.\n## Drive\nWants: SECRET_WANT\n```';
const sheet = (...texts: string[]) => upsertBlocks([], texts.flatMap(t => parseBlocks(t))).sheet;
const session = (blocks: Block[], extra: Partial<Session> = {}): Session => ({ version: 1, id: 's', mode: 'surprise', startedAt: 1, turns: [], blocks, ...extra });

describe('what a covered card shows', () => {
  const blocks = sheet(DAY, ODILE, '```Side character\nName: Teague Morrow\n## Look\nA thin man.\n```', '```Item\nName: The forged will\nIt was never signed.\n```');
  cover(blocks, blocks);
  test('day one stays open and everything else is covered', () => {
    expect(blocks.map(b => !!b.covered)).toEqual([false, true, true, true]);
  });
  test('only names already on day one are shown', () => {
    expect(blocks.map(b => publicLabel(b, blocks))).toEqual(['Day one', 'Odile Farrow', 'Someone you haven’t met', 'Something to find out']);
    expect(onDayOne({ type: 'Side character', name: 'Dr. Odile Vane' }, 'Odile runs the lamp.')).toBe(true);
    expect(onDayOne({ type: 'Item', name: 'The lamp oil ledger' }, 'Odile runs the lamp.')).toBe(false);
  });
  test('the Board gets looks and names, never wants or strangers', () => {
    const shown = JSON.stringify(publicBlocks(blocks));
    expect(shown).toContain('oilskin coat');
    expect(shown).not.toMatch(/SECRET_WANT|Teague|forged/);
  });
  test('replies lose covered pieces, including one still being written', () => {
    const s = session(blocks);
    expect(coverReply(`She'll be warmer now.\n${ODILE}`, s)).toBe("She'll be warmer now.");
    expect(coverReply(`${DAY}\nRight?`, s)).toContain('slept together once');
    for (let i = 1; i <= ODILE.length; i++) expect(coverReply(`Ok.\n${ODILE.slice(0, i)}`, s, true)).not.toMatch(/SECRET|Wants/);
    const open = blocks.map(b => ({ ...b, covered: undefined }));
    expect(coverReply(ODILE, { mode: 'full', blocks: open })).toBe(ODILE);
  });
  test('the saved line counts strangers instead of naming them', () => {
    expect(publicSaved(['Updated main character: Odile Farrow', 'Updated side character: Teague Morrow', 'Added notes: Day one'], blocks))
      .toEqual(['Updated main character: Odile Farrow', 'Added notes: Day one', '1 piece you haven’t come across yet']);
  });
});

describe('the build', () => {
  test('reads the build list and walks through it, then checks', () => {
    const blocks = sheet(DAY);
    expect(buildStage(session([]))).toBe('none');
    expect(buildStage(session(blocks))).toBe('ready');
    const planned = sheet(DAY, LIST, '```Scenario\nThe lamp is failing.\n```');
    expect(readBuildList(planned)).toEqual([
      { type: 'Main character', name: 'Odile Farrow' }, { type: 'Side character', name: 'Teague Morrow' }, { type: 'Item', name: 'The forged will' },
      { type: 'Location', name: 'The lamp room' }, { type: 'First message', name: '', count: 2 },
    ]);
    const step = nextStep(session(planned));
    expect(step?.kind === 'write' && step.want).toEqual([{ type: 'Main character', name: 'Odile Farrow' }]);
    const all = sheet(DAY, LIST, '```Scenario\nx\n```', ODILE, '```Side character\nName: Teague\nx\n```', '```Item\nName: The forged will\nx\n```', '```Location\nName: The lamp room\nx\n```', '```First message\none\n```', '```First message\ntwo\n```');
    expect(nextStep(session(all))?.kind).toBe('check');
    expect(buildStage(session(all, { build: { checkedAt: Date.now() + 1 } }))).toBe('done');
    all[3].updatedAt = Date.now() + 1000;
    expect(buildStage(session(all, { build: { checkedAt: Date.now() + 1 } }))).toBe('check');
  });
  test('the check sees day one first and is not given the chat', () => {
    const [system, user] = checkMessages(sheet(DAY, LIST, ODILE));
    expect(system.content).toContain("You didn't write the card");
    expect(user.content.startsWith('# Day one\nYou moved')).toBe(true);
    expect(user.content).toContain('SECRET_WANT');
    expect(user.content).not.toContain('Build list');
    expect(checkVerdict('...\n**CHECK: fixed**')).toBe('fixed');
    expect(checkVerdict('no verdict')).toBeNull();
    expect(playerLine('x\nTo the player: "Mind the third stair."')).toBe('Mind the third stair.');
  });
  test('surprise rules replace the interview and only show up in that mode', () => {
    const turns = [{ role: 'user' as const, content: 'hi' }];
    const on = buildMessages({ mode: 'surprise', blocks: [], turns }), off = buildMessages({ mode: 'full', blocks: [], turns });
    expect(on[0].content).toContain('Never "hanging out"');
    expect(String(on.at(-1)!.content)).toContain('Surprise mode:');
    expect(JSON.stringify(off)).not.toContain('urprise mode');
  });
});
