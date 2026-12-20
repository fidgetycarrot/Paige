import { expect, test } from 'bun:test';
import type { Session } from '../src/contracts';
import { cardToBlocks, planFix, type CardIn, type EntryIn } from '../src/fix';
import {
  briefOf,
  checkedRevisions,
  cleanup,
  expandNames,
  findMentions,
  inspectCard,
  readable,
  revisionKey,
  titleOnly,
} from '../src/editorial';
import { applyChanges, comparisonInput, editorialRequest } from '../src/retheme';
import { comparisonPair, runBranch } from '../src/compare';

function fixture(values: Partial<CardIn> = {}, entries: EntryIn[] = []): Session {
  const card: CardIn = {
    id: 'id',
    name: 'Dock',
    description: 'Name: Dock\nA\nB\nNever tell.',
    scenario: 'Private knowledge: {{{user}}} met {{char}}.',
    first_mes: 'Morning',
    alternate_greetings: ['Afternoon\n~~~OOC: Local rule~~~', '.'],
    mes_example: '',
    post_history_instructions: '',
    system_prompt: '',
    personality: '',
    world_book_ids: [],
    ...values,
  };
  return { version: 1, startedAt: 1, id: 'demo', mode: 'full', turns: [], ...cardToBlocks(card, entries) };
}
const brief = briefOf({ mode: 'Replace', locks: 'Never tell.', change: 'Shift the motif' });
test('listing cleanup keeps bios, does not load markup and explicitly opts into menu cuts and normalization', () => {
  const html =
    '<div><script>bad</script><p>Roe &amp; Co</p>\n</div>\n<details>\n<p>Pick your intro</p><img src="remote"><p>Alternatives</p>\n</details>';
  const s = fixture({
    description: html,
    creator_notes: html,
    extensions: { jar_card_pulls: { source: 'janitor-native' } },
  });
  expect(readable(html)).toBe('Roe & Co\n\nPick your intro\n\nAlternatives');
  const report = inspectCard(s.blocks, s.source!);
  for (const t of ['duplicates', 'JanitorAI', 'private viewpoints', 'freeform', 'First message 2', 'triple-brace'])
    expect(report).toContain(t);
  expect(cleanup(s.blocks, false, false)[0].body).toContain('Alternatives');
  const changes = cleanup(s.blocks, true, true);
  const updated = applyChanges(s, briefOf({}), changes);
  expect(updated[0].body).toBe('Roe & Co');
  expect(updated[1].body).toContain('{{user}}');
  expect(s.blocks[0].body).toBe(html);
  expect(expandNames(s.blocks[1].body, 'C', 'P')).toBe('Private knowledge: P met C.');
  expect(s.source!.reference!.notes).not.toMatch(/bad|remote/);
  expect(titleOnly('[Short]\nA person.')).toBeTrue();
});

test('scoped edits validate line ranges, untouched lines, exact locks, scene rules, macros and freeform starts', () => {
  const s = fixture();
  const req = editorialRequest(s, brief, 'draft', s.blocks[0].id, '');
  const edit = { piece: 1, start: 2, end: 2, replacement: 'New' };
  const parse = (...edits: unknown[]) => req.parse(JSON.stringify({ edits }));
  expect(parse(edit, { ...edit, start: 3, end: 3, replacement: '' })[0].body).toBe('Name: Dock\nNew\nNever tell.');
  expect(() => parse(edit, edit)).toThrow('overlap');
  expect(() => parse({ ...edit, piece: 3, start: 1, end: 1 })).toThrow('range');
  expect(() => parse({ ...edit, start: 4, end: 4 })).toThrow('protected');
  expect(() => parse({ ...edit, start: 1, end: 1 })).toThrow('name');
  expect(() => req.parse('bad json')).toThrow('unreadable');
  expect(() => editorialRequest(s, { ...brief, locks: 'missing' }, 'draft', '', '')).toThrow('exactly');
  for (const i of [1, 3, 4])
    expect(() => checkedRevisions(s.blocks, brief, [{ id: s.blocks[i].id, body: 'changed' }])).toThrow();
  expect(revisionKey(s)).toBe(revisionKey(JSON.parse(JSON.stringify(s))));
  expect(s.blocks[0].body).toContain('\nA\nB');
});

test('large imports report partial coverage and require a scoped draft', () => {
  const s = fixture({ alternate_greetings: ['a'.repeat(37000), 'b'.repeat(37000), 'c'.repeat(37000)] });
  expect(editorialRequest(s, brief, 'analyze', '', '').coverage).toContain('Omitted');
  expect(() => editorialRequest(s, brief, 'draft', '', '')).toThrow('partial');
  const req = editorialRequest(s, brief, 'draft', s.blocks.at(-1)!.id, '');
  expect(req.content).toContain('c'.repeat(37000));
});

test('foreign lore keeps raw triggers, activates separately and respects independent turns', async () => {
  const key = ['Strand', 'a,b', '/red|blue/i'];
  const entry = {
    id: 'foreign',
    world_book_id: 'b',
    key,
    content: 'Old secret',
    comment: 'Map',
    constant: false,
    disabled: false,
    extensions: {},
  };
  const s = fixture({}, [entry]);
  const lore = s.blocks.at(-1)!;
  const blocks = applyChanges(s, brief, [{ id: lore.id, body: lore.body.replace('Old secret', 'New secret') }]);
  expect(planFix(blocks, s.source!, true).updates[0].plan.key).toEqual(key);
  expect(() => applyChanges(s, brief, [{ id: lore.id, body: lore.body.replace('Strand', 'Other') }])).toThrow('trigger');
  const pair = comparisonPair({ blocks: s.blocks, source: s.source! }, { ...s, blocks }, s.blocks[2].id);
  expect(JSON.stringify(pair.fill(pair.quick, true, 'Strand'))).toContain('Old secret');
  const prompts: string[] = [];
  await runBranch(
    pair,
    pair.quick,
    false,
    comparisonInput({ turns: ['Strand', 'Elsewhere'], independent: true }),
    async (messages) => {
      prompts.push(JSON.stringify(messages));
      return { content: 'Isolated reply' };
    },
  );
  expect(prompts[0]).toContain('New secret');
  expect(prompts[1]).not.toMatch(/secret|Isolated reply/);
  expect(() => comparisonInput({ turns: Array(5).fill('ask') })).toThrow();
});

test('local mention search treats punctuation literally and skips discarded greetings and markup', () => {
  const s = fixture({ description: '<div><img src="Morning">A+b</div>' });
  s.blocks[2].keep = false;
  expect(findMentions(s.blocks, 'Morning, a+b, .*').map((m) => m.terms)).toEqual([['a+b']]);
  expect(findMentions(s.blocks, 'after')[0].name).toBe('First message 2');
});

test('an edit cannot reassign a private monologue or erase a scenario section', () => {
  const s = fixture({ description: "[Roe's Monologue]\nMy account.", scenario: '[Private Knowledge: Secret.]\n[WORLD]' });
  for (const b of s.blocks.slice(0, 2)) {
    const body = b.body.replace('Roe', 'Crow').replace('[WORLD]', '');
    expect(() => checkedRevisions(s.blocks, briefOf({}), [{ id: b.id, body }])).toThrow('section label');
  }
});
