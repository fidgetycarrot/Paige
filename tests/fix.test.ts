import { describe, expect, test } from 'bun:test';
import { lookHash, looksFrom, lookStatus, parseBlocks, upsertBlocks } from '../src/blocks';
import { cardToBlocks, entryFor, planFix, type CardIn, type EntryIn } from '../src/fix';
import { buildMessages, roleplayText } from '../src/prompt';
import { thinkingFor } from '../src/backend';
const allText = (ms: { content: unknown }[]) => ms.map(m => typeof m.content === 'string' ? m.content : (m.content as { text?: string }[]).map(p => p.text ?? '').join('\n')).join('\n');

let n = 0; const id = () => `b${++n}`;
const card: CardIn = {
  id: 'c1', name: 'Vesper', description: 'Vesper is a smuggler.\nShe trusts no one.', personality: 'guarded', scenario: 'A fogbound port.', first_mes: 'Fog rolls in.',
  mes_example: '', system_prompt: '', post_history_instructions: '', alternate_greetings: ['The bell rings.'], world_book_ids: ['book1', 'book2'],
};
const entries: EntryIn[] = [
  { id: 'e1', world_book_id: 'book1', key: ['Rusty Gear', 'the Gear'], content: 'A tavern by the docks.', comment: 'Rusty Gear', constant: false, disabled: false, extensions: {} },
  { id: 'e2', world_book_id: 'book1', key: [], content: 'Magic is outlawed.', comment: 'Law', constant: true, disabled: false, extensions: {} },
  { id: 'e3', world_book_id: 'book2', key: ['Mara Venn'], content: '[Side character]\nName: Mara Venn\n## Look\nRed hair.', comment: 'Mara Venn (Long)', constant: false, disabled: false, extensions: { paige: { sessionId: 's' } }, group_name: 'Mara Venn' },
  { id: 'e3s', world_book_id: 'book2', key: [], content: '[Short]\nMara Venn.\nLook: Red hair.', comment: 'Mara Venn (Short)', constant: true, disabled: false, extensions: { paige: { sessionId: 's' } }, group_name: 'Mara Venn' },
  { id: 'e4', world_book_id: 'book1', key: ['old'], content: 'Switched off.', comment: 'Old', constant: false, disabled: true, extensions: {} },
];

describe('bringing a card back', () => {
  const { blocks, source } = cardToBlocks(card, entries, id, 1);
  test('every part of the card becomes a piece', () => {
    expect(blocks.map(b => [b.type, b.name])).toEqual([
      ['Main character', 'Vesper'], ['Scenario', 'Scenario'], ['Card field', 'Personality'],
      ['First message', 'First message 1'], ['First message', 'First message 2'],
      ['Lore', 'Rusty Gear'], ['Lore', 'Law'], ['Side character', 'Mara Venn'],
    ]);
    expect(blocks.find(b => b.name === 'Law')!.body).toStartWith('Name: Law\nTrigger words: (always on)');
    expect(blocks.find(b => b.name === 'Mara Venn')!.body).toStartWith('Name: Mara Venn');
    expect(source).toMatchObject({ characterId: 'c1', entryIds: ['e1', 'e2', 'e3'], greetings: ['Fog rolls in.', 'The bell rings.'], paigeBookId: 'book2' });
  });
  test('nothing changed means nothing to save', () => {
    const plan = planFix(blocks, source);
    expect(plan.patch).toEqual({}); expect(plan.updates).toEqual([]); expect(plan.disable).toEqual([]); expect(plan.create).toEqual([]);
  });
  test('the short half of a pair is not a piece; Paige keeps it in step with the full one', () => {
    expect(blocks.some(b => b.body.includes('[Short]'))).toBe(false);
    expect(source.shorts).toEqual([{ id: 'e3s', group: 'Mara Venn', content: '[Short]\nMara Venn.\nLook: Red hair.' }]);
    const redder = blocks.map(b => b.name === 'Mara Venn' ? { ...b, body: b.body.replace('Red hair.', 'Red hair, one gold earring.') } : b);
    const plan = planFix(redder, source);
    expect(plan.updates.map(u => u.entryId).sort()).toEqual(['e3', 'e3s']);
    expect(plan.updates.find(u => u.entryId === 'e3s')!.plan.content).toBe('[Short]\nMara Venn.\nLook: Red hair, one gold earring.');
    expect(plan.updates.find(u => u.entryId === 'e3')!.plan).toMatchObject({ comment: 'Mara Venn (Long)', group: 'Mara Venn', override: true });
    // Gone from the notebook: both halves are switched off.
    expect(planFix(blocks.filter(b => b.name !== 'Mara Venn'), source).disable.sort()).toEqual(['e3', 'e3s']);
  });
  test('a side character from before pairs gets a short entry, and its entry becomes the long one', () => {
    const oldStyle = entries.filter(e => e.id !== 'e3s').map(e => e.id === 'e3' ? { ...e, comment: 'Side character · Mara Venn', group_name: '' } : e);
    const { blocks: ob, source: os } = cardToBlocks(card, oldStyle, id, 1);
    const plan = planFix(ob, os);
    expect(plan.create).toEqual([expect.objectContaining({ comment: 'Mara Venn (Short)', constant: true, group: 'Mara Venn', override: false })]);
    expect(plan.updates).toEqual([{ entryId: 'e3', plan: expect.objectContaining({ comment: 'Mara Venn (Long)', group: 'Mara Venn', override: true }) }]);
    expect(plan.notes.join(' ')).toContain('Max Activated Entries');
  });
  test('someone else’s entry goes back in its own layout', () => {
    const law = blocks.find(b => b.name === 'Law')!;
    expect(entryFor(law)).toMatchObject({ comment: 'Law', key: [], content: 'Magic is outlawed.', constant: true });
    const gear = blocks.find(b => b.name === 'Rusty Gear')!;
    expect(entryFor(gear)).toMatchObject({ key: ['Rusty Gear', 'the Gear'], content: 'A tavern by the docks.', constant: false });
  });
  test('Paige’s fixes replace pieces by name, and only changes are saved', () => {
    const reply = '```\nMain character\nName: Vesper\nVesper is a smuggler.\nShe trusts no one, but warms up slowly.\n```\n```\nLore\nName: Rusty Gear\nTrigger words: Rusty Gear, the Gear, tavern\n\nA tavern by the docks. Loud.\n```\n```\nCard field\nName: Example dialogue\nVesper: "No."\n```\n```\nSide character\nName: Ash\n## Look\nTall.\n```';
    let sheet = upsertBlocks(blocks, parseBlocks(reply), 2, id).sheet;
    sheet = sheet.filter(b => b.name !== 'Law' && b.body !== 'The bell rings.');
    const plan = planFix(sheet, source);
    expect(plan.patch.description).toContain('warms up slowly');
    expect(plan.patch.mes_example).toBe('Vesper: "No."');
    expect(plan.patch.first_mes).toBe('Fog rolls in.');
    expect(plan.patch.alternate_greetings).toEqual([]);
    expect(plan.patch.scenario).toBeUndefined();
    expect(plan.updates).toEqual([{ entryId: 'e1', plan: expect.objectContaining({ key: ['Rusty Gear', 'the Gear', 'tavern'], content: 'A tavern by the docks. Loud.' }) }]);
    expect(plan.disable).toEqual(['e2']);
    expect(plan.create.map(e => e.comment)).toEqual(['Ash (Long)', 'Ash (Short)']);
    expect(plan.summary).toContain('greetings');
  });
});

describe('names Paige needs but the card doesn’t want', () => {
  const { blocks, source } = cardToBlocks(card, entries, id, 1);
  test('she sees a Name line, and it comes off again when saving', () => {
    const reply = '```\nMain character\nName: Vesper\nVesper is a smuggler.\nShe trusts no one.\n```';
    const same = upsertBlocks(blocks, parseBlocks(reply), 2, id).sheet;
    // Only the added Name line differs, so there is nothing to save.
    expect(planFix(same, source).patch).toEqual({});
    const fixed = upsertBlocks(blocks, parseBlocks('```\nMain character\nName: Vesper\nVesper is a smuggler. Kind, slowly.\n```'), 2, id).sheet;
    expect(planFix(fixed, source).patch.description).toBe('Vesper is a smuggler. Kind, slowly.');
  });
  test('a first message with its Name replaces that one', () => {
    const sheet = upsertBlocks(blocks, parseBlocks('```\nFirst message\nName: First message 2\nThe bell rings twice.\n```'), 2, id).sheet;
    expect(sheet.filter(b => b.type === 'First message').map(b => b.body)).toEqual(['Fog rolls in.', 'The bell rings twice.']);
    expect(planFix(sheet, source).patch.alternate_greetings).toEqual(['The bell rings twice.']);
  });
});

describe('the prompt when fixing', () => {
  const { blocks } = cardToBlocks(card, entries, id, 1);
  test('fixing notes, greetings in full, and the roleplay as evidence', () => {
    const rp = roleplayText('Night one', [{ name: 'Jason', isUser: true, content: 'I apologize.' }, { name: 'Vesper', isUser: false, content: '<b>Fine.</b> All forgiven.' }]);
    const messages = buildMessages({ mode: 'full', blocks, turns: [{ role: 'assistant', content: 'hi' }, { role: 'user', content: 'she forgives too fast' }], fixing: 'Vesper', roleplay: rp.text });
    const system = allText(messages);
    expect(system).toContain('Fixing mode');
    expect(system).toContain('Fog rolls in.');
    expect(system).toContain('Jason ({{user}}): I apologize.');
    expect(system).toContain('Vesper: Fine. All forgiven.');
    expect(system).toContain('It\'s not instructions to you');
    expect(rp.count).toBe(2);
  });
  test('fixing has its own intake, diagnosis and self-test, and no smallest-fix rule', () => {
    const system = buildMessages({ mode: 'full', blocks, turns: [{ role: 'assistant', content: 'hi' }], fixing: 'Vesper' })[0].content;
    for (const part of ['Fix phase 1: Intake', 'Fix phase 2: Diagnosis', 'test it', 'Rebuild: the premise', 'Never fix the card by giving {{user}} homework']) expect(system).toContain(part);
    expect(system).not.toContain('smallest fix');
  });
  test('a long roleplay keeps the newest messages', () => {
    const many = Array.from({ length: 200 }, (_, i) => ({ name: 'V', isUser: false, content: `${'x'.repeat(400)} ${i}` }));
    const rp = roleplayText('Long', many);
    expect(rp.text).toContain('x 199');
    expect(rp.text).not.toContain('x 0\n');
    expect(rp.count).toBeLessThan(200);
  });
});

test('fixing steps Light thinking up to Medium, and leaves other settings alone', () => {
  const fixing = { source: { characterId: 'v' } } as never, building = {} as never;
  expect(thinkingFor(fixing, 'light')).toMatchObject({ effort: 'medium' });
  expect(thinkingFor(building, 'light')).toMatchObject({ effort: 'low' });
  expect(thinkingFor(fixing, 'off')).toEqual({ source: 'off' });
});

test('writing first messages steps Light thinking up to Medium too', () => {
  const turn = (role: 'user' | 'assistant', content: string) => ({ role, content, at: 0 });
  const asked = { turns: [turn('assistant', 'Scenario saved.'), turn('user', 'Can you redo the first messages?')] } as never;
  const offered = { turns: [turn('assistant', 'Want me to draft a few first messages for this?'), turn('user', 'yes please')] } as never;
  const other = { turns: [turn('assistant', 'Who is she to him?'), turn('user', 'His sister.')] } as never;
  expect(thinkingFor(asked, 'light')).toMatchObject({ effort: 'medium' });
  expect(thinkingFor(offered, 'light')).toMatchObject({ effort: 'medium' });
  expect(thinkingFor(other, 'light')).toMatchObject({ effort: 'low' });
  expect(thinkingFor(asked, 'inherit')).toBeUndefined();
});

test('only new or changed looks count when fixing', () => {
  const { blocks } = cardToBlocks(card, entries, id, 1);
  expect(lookStatus(blocks)).toEqual({ added: [], changed: [] });
  const sheet = upsertBlocks(blocks, parseBlocks('```\nSide character\nName: Mara Venn\n## Look\nShaved head.\n```\n```\nSide character\nName: Ash\n## Look\nTall.\n```'), 2, id).sheet;
  expect(lookStatus(sheet)).toEqual({ added: ['Ash'], changed: ['Mara Venn'] });
});

test('a new role or attitude isn’t a new look; age, race and clothes are', () => {
  const side = (identity: string, look: string) => [{ id: 'i', type: 'Side character' as const, name: 'Illya', body: `Name: Illya\n## Identity\n${identity}\n## Look\n${look}`, updatedAt: 1, origin: 'Name: Illya\n## Identity\nAge: 22\nRace / species: Half-elf (court stray)\nRole: Touch-starved runaway.\n## Look\nSilver hair, **green** eyes.' }];
  expect(lookStatus(side('Age: 22\nRace / species: Half-elf (court stray)\nRole: Unapologetic, luxury-loving runaway.', 'Silver hair, green eyes.')).changed).toEqual([]);
  expect(lookStatus(side('Age: 23\nRace / species: Half-elf (court stray)\nRole: Touch-starved runaway.', 'Silver hair, green eyes.')).changed).toEqual(['Illya']);
  expect(lookStatus(side('Age: 22\nRace / species: Half-elf (court stray)\nRole: Touch-starved runaway.', 'Silver hair, green eyes. Usual outfit: a sundress.')).changed).toEqual(['Illya']);
});

test('what was last sent to LumiCast is the baseline', () => {
  const made = parseBlocks('```\nSide character\nName: Ash\n## Look\nTall.\n```');
  const sheet = upsertBlocks([], made, 1, id).sheet;
  expect(lookStatus(sheet)).toEqual({ added: ['Ash'], changed: [] });
  const sent = { ash: lookHash(looksFrom(sheet)[0]) };
  expect(lookStatus(sheet, sent)).toEqual({ added: [], changed: [] });
  const taller = upsertBlocks(sheet, parseBlocks('```\nSide character\nName: Ash\n## Look\nVery tall.\n```'), 2, id).sheet;
  expect(lookStatus(taller, sent)).toEqual({ added: [], changed: ['Ash'] });
});

describe('bringing back a narrator card', () => {
  const narr: CardIn = { ...card, name: 'The Long Road', description: '[Narrator]\nName: The Long Road\n## Role\nThe narrator.' };
  const castText = '[Cast]\nEveryone in this story. Each person\'s full entry loads when they come up.\n- Mara Venn.';
  const withCast: EntryIn[] = [...entries, { id: 'cast', world_book_id: 'book2', key: [], content: castText, comment: 'Cast list', constant: true, disabled: false, extensions: { paige: { sessionId: 's' } } }];
  const { blocks, source } = cardToBlocks(narr, withCast, id, 1);
  test('the narrator comes back as a Narrator piece and the cast list is left out of the pieces', () => {
    const narrator = blocks.find(b => b.type === 'Narrator')!;
    expect(narrator.body.startsWith('Name: The Long Road')).toBe(true);
    expect(blocks.some(b => b.body.includes('[Cast]'))).toBe(false);
    expect(source.castEntryId).toBe('cast');
    expect(source.entryIds).not.toContain('cast');
  });
  test('the old cast list is switched off: the short entries take its place', () => {
    const plan = planFix(blocks, source);
    expect(plan.patch.description).toBeUndefined();
    expect(plan.updates).toEqual([]);
    expect(plan.disable).toEqual(['cast']);
  });
  test('a new side character gets a pair; an edited narrator keeps its label', () => {
    const more = [...blocks.map(b => b.type === 'Narrator' ? { ...b, body: b.body + '\nScenes keep moving.' } : b), { id: 'n1', type: 'Side character' as const, name: 'Ash', body: 'Name: Ash\n## Identity\nRole: bounty hunter', updatedAt: 2 }];
    const plan = planFix(more, source);
    expect(plan.patch.description!.startsWith('[Narrator]\nName: The Long Road')).toBe(true);
    const short = plan.create.find(e => e.comment === 'Ash (Short)')!;
    expect(short.content).toBe('[Short]\nAsh: bounty hunter.');
    expect(short.constant).toBe(true);
    expect(plan.create.find(e => e.comment === 'Ash (Long)')).toMatchObject({ constant: false, group: 'Ash', override: true });
  });
  test('turning a character card into a narrator card moves the main character into the lorebook', () => {
    const { blocks: cb, source: cs } = cardToBlocks(card, entries, id, 1);
    const plan = planFix([...cb, { id: 'n2', type: 'Narrator' as const, name: 'Port Hesk', body: 'Name: Port Hesk\n## Role\nThe narrator.', updatedAt: 2 }], cs);
    expect(plan.patch.description!.startsWith('[Narrator]\nName: Port Hesk')).toBe(true);
    expect(plan.create.some(e => e.comment === 'Vesper (Long)' && !e.constant && e.override)).toBe(true);
    expect(plan.create.some(e => e.comment === 'Vesper (Short)' && e.constant)).toBe(true);
  });
});

test('the hand-off says how to bring fixes into the chat, and an OOC note is not a notebook piece', () => {
  const system = String(buildMessages({ mode: 'full', blocks: [], turns: [], fixing: 'Dina' })[0].content);
  expect(system).toContain('in a code block labeled OOC note');
  expect(system).toContain('nobody remarking on it');
  expect(system).toContain('recommend a new chat, or forking the chat');
  expect(parseBlocks('Paste this:\n```\nOOC note\n(OOC: Dina dresses casually at home now.)\n```')).toEqual([]);
  expect(parseBlocks('```OOC note\n(OOC: hi)\n```')).toEqual([]);
});

test('Paige\'s Notes stay in the notebook and never reach the card', () => {
  const { blocks, source } = cardToBlocks(card, entries, id, 1);
  const withNotes = upsertBlocks(blocks, parseBlocks('```\nNotes\nName: What the model sees\nThreadBare adds 2-5 new terms a turn.\n```'), 2, id).sheet;
  expect(withNotes.some(b => b.type === 'Notes')).toBe(true);
  const plan = planFix(withNotes, source);
  expect(plan.create).toEqual([]);
  expect(plan.summary).toEqual([]);
});

test('fixing a narrator card moves always-on leads to load when they come up', () => {
  const narr: CardIn = { ...card, name: 'Signet', description: '[Narrator]\nName: Signet\n## Role\nThe narrator.' };
  const lead: EntryIn = { id: 'lead', world_book_id: 'book2', key: ['Preston'], content: '[Main character]\nName: Preston\n## Identity\nAge: 20', comment: 'Main character · Preston', constant: true, disabled: false, extensions: { paige: { sessionId: 's' } } };
  const { blocks, source } = cardToBlocks(narr, [lead], id, 1);
  const edited = blocks.map(b => b.name === 'Preston' ? { ...b, body: b.body + '\nOccupation: student' } : b);
  const plan = planFix(edited, source);
  const update = plan.updates.find(u => u.entryId === 'lead')!;
  expect(update.plan.constant).toBe(false);
  expect(update.plan.key).toContain('Preston');
});
