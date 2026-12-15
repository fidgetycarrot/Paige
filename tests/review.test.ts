import { expect, test } from 'bun:test';
import { cardSize, castCheck, castLine, longContent, planCard, shortText, tokens, type Block } from '../src/blocks';
import { opening, reviewRules, reviewText } from '../src/review';
import { buildMessages, sheetText } from '../src/prompt';
import { cardToBlocks, planFix, type CardIn } from '../src/fix';

const piece = (type: Block['type'], name: string, body: string): Block => ({ type, name, id: name, body, updatedAt: 1 });
const narrator = piece('Narrator', 'Crossing', 'Fogbound ferry.');
const lead = piece('Main character', 'Tilda Rowe', 'Name: Tilda Rowe\n## Drive\n- Wants: Get the last berth.\n- Moves: Bargains.');
const marta = piece('Side character', 'Marta Lindner', 'Name: Marta Lindner\nRole: Driver\n## What they want from {{user}}\nWants the wagon across before frost; she checks the tolls.\n## Look\nBrass keys.\n## Appearance\nHair: brown.\n## Intimacy & vulnerability\nKinks & turn-ons: KEEP_EXACT\nTurn-offs & hard limits: KEEP_LIMIT');
const scene = piece('Scenario', 'The crossing', 'Marta needs the boat.');
const note = piece('Notes', 'Decisions', 'Name: Decisions\nKeep full cast: yes\n- PRIVATE_CHOICE');
const first = piece('First message', 'First message 1', 'Marta asks for a berth.');
const all = [narrator, lead, marta, scene, note, first];

test('Short carries intent without repeating the label or moving private fields. Full story keeps intimate sections exactly', () => {
  const plan = planCard(all);
  expect(shortText(lead)).toContain('Wants: Get the last berth.');
  expect(shortText(marta)).toContain('Wants: the wagon across before frost.');
  expect(shortText(marta)).not.toContain('KEEP_');
  const full = plan.entries.find(e => e.comment === 'Marta Lindner (Long)')!;
  expect(full.key).toEqual(['Marta Lindner', 'Marta']);
  expect(full.content).toEndWith(marta.body.slice(marta.body.indexOf('## Intimacy')));
  expect(full.content).not.toContain('Hair: brown.');
  expect(JSON.stringify(plan)).not.toContain('PRIVATE_CHOICE');
  expect(plan.entries.find(e => e.disabled)?.content).toContain('Hair: brown.');
});

test('no automatic aliases for titles, shared names, partial words, notes or discarded greetings', () => {
  const keys = (extra: Block[]) => planCard([marta, ...extra]).entries[1].key;
  expect(keys([piece('Notes', 'The plan', 'Marta'), { ...first, keep: false }])).toEqual([marta.name]);
  expect(keys([{ ...scene, body: 'Martana meets Marta Lindner.' }])).toEqual([marta.name]);
  expect(keys([first, piece('Side character', 'Marta Hill', 'Two drivers.')])).toEqual([marta.name]);
  expect(keys([first, piece('Side character', 'Else', 'Aliases: Marta')])).toEqual([marta.name]);
  expect(planCard([{ ...marta, name: 'Captain Vera' }, { ...first, body: 'Captain!' }]).entries[1].key).toEqual(['Captain Vera']);
});

test('quiet, two largest and full cast count one half per group, including location replacements', () => {
  const third = piece('Side character', 'Edda', 'Name: Edda\nRole: traveler\n' + 'a'.repeat(250));
  const place = piece('Location', 'Harbor', 'Name: Harbor\nType: dock\n' + 'b'.repeat(200));
  const blocks = [...all, third, place];
  const size = cardSize(blocks);
  const base = tokens(narrator.body) + tokens(scene.body);
  const people = [lead, marta, third];
  const active = people.reduce((sum, b) => sum + tokens(longContent(b)), base);
  expect(size.always + size.people).toBe(active + tokens(shortText(place)));
  expect(size.two).toBe(active - tokens(longContent(lead)) + tokens(shortText(lead)) + tokens(shortText(place)));
  expect(size.always + size.people + size.lore).toBe(active + tokens(longContent(place)));
  const larger = [...blocks, piece('Side character', 'Dunn', 'Name: Dunn')];
  expect(castLine(castCheck(larger)!)).toStartWith('Keeping the full cast');
  expect(castCheck(larger)!.cut).toEqual([]);
  const near = { ...narrator, body: 'x'.repeat((5999 - tokens(longContent(marta))) * 4) };
  expect(castCheck([near, marta])).toBeNull();
});

test('playtest uses first kept opening, active Long or quiet Short, no author notes or picture spec', () => {
  const prompt = opening([{ ...first, keep: false, body: 'Tilda only.' }, ...all]);
  expect(prompt).toContain('KEEP_EXACT');
  expect(prompt).not.toContain('Hair: brown');
  expect(prompt).toContain(shortText(lead));
  expect(prompt).not.toContain(shortText(marta));
  expect(prompt).not.toContain('PRIVATE_CHOICE');
  expect(prompt).not.toContain('Tilda only.');
  expect(opening([marta, { ...first, body: 'Martana waves.' }])).not.toContain('KEEP_LIMIT');
  expect(reviewText('Good.\n```\nNotes\nName: leak\n```\nNext.')).toBe('Good.\n\nNext.');
  expect(reviewText('Good.\n```\nNotes\nName: leak')).toBe('Good.');
});

test('the existing NSFW interview, direct wording, handoff and limits stay in full, quick and fix prompts', () => {
  for (const mode of ['full', 'quick'] as const) for (const fixing of [undefined, 'Crossing']) {
    const rules = buildMessages({ mode, fixing, blocks: all, turns: [{ role: 'user', content: 'NSFW on' }] })[0].content;
    for (const phrase of ['NSFW on or off', 'Body & intimate details (NSFW only)', 'Intimacy & vulnerability (NSFW only)', 'Kinks & turn-ons', 'Turn-offs & hard limits', 'say sexual things plainly', '[detail for Paige]', 'Never require a subplot']) expect(rules).toContain(phrase);
  }
  for (const kind of ['play', 'slim', 'cast', 'learn'] as const) expect(reviewRules(kind, all)).toContain('Preserve the chosen explicitness');
  expect(sheetText([piece('History', 'Big', 'h'.repeat(89900)), note])).toContain('PRIVATE_CHOICE');
});

test('bringing an older pair back adds a spoken first name, keeps custom keys and leaves stored explicit fields alone', () => {
  const original = planCard(all);
  const card: CardIn = { ...original.card, id: 'a', world_book_ids: ['b'], personality: '', mes_example: '', system_prompt: '', post_history_instructions: '' };
  const entries = original.entries.map((e, i) => ({ ...e, id: String(i), world_book_id: 'b', group_name: e.group, disabled: !!e.disabled,
    key: e.comment === 'Marta Lindner (Long)' ? ['Marta Lindner', 'cart driver'] : e.key, extensions: { paige: {} } }));
  const { blocks, source } = cardToBlocks(card, entries);
  const update = planFix(blocks, source).updates.find(u => u.plan.comment === 'Marta Lindner (Long)')!;
  expect(update.plan.key).toEqual(['Marta Lindner', 'cart driver', 'Marta']);
  expect(update.plan.content).toBe(original.entries.find(e => e.comment === update.plan.comment)!.content);
});

test('color in a signature accessory is not assigned to hair and eyes', async () => {
  const { extractSwatches } = await import('../src/board');
  expect(extractSwatches('## Look\nA ring of brass keys.')).toEqual([]);
});
