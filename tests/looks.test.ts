import { expect, test } from 'bun:test';
import { appearanceOf, cardSize, looksFrom, LOOKS_LABEL, planCard, shortText, sizeLine, storyText, type Block } from '../src/blocks';
import { cardToBlocks, planFix, type EntryIn } from '../src/fix';
import { buildMessages, paigeRules } from '../src/prompt';
const allText = (ms: { content: unknown }[]) => ms.map(m => typeof m.content === 'string' ? m.content : (m.content as { text?: string }[]).map(p => p.text ?? '').join('\n')).join('\n');

const APPEAR = `## Appearance\nAge & height: fifties, 5'9"\nHair: grey, pulled into a tight bun\nEyes: brown, hooded\nSkin & marks: burn scar across the back of the left hand\nUsual outfit: brown wool dress, stained leather apron`;
const marta = `Name: Marta Lindner\n## Identity\nFull name: Marta Lindner\nRole: runs the bathhouse\n${APPEAR}\n## Look\nA broad, grey-haired woman in her fifties with a burn scar across her left hand, in a brown wool dress and stained leather apron.\n## What they want\nKeep the bathhouse open.`;
const mainBody = `Name: Ilse Brandt\n## Identity\nFull name: Ilse Brandt\n## Appearance & vibe\nHair: black, cropped short\nEyes: green\n## Look\nA wiry woman with cropped black hair and green eyes.\n## Voice & example dialogue\nTone: dry`;
const old = `Name: Tara Novak\n## Identity\nFull name: Tara Novak\n## Appearance\nHair: red, long\n## Behavior\n- When teased, she teases back.`;
const block = (type: Block['type'], name: string, body: string): Block => ({ id: name, type, name, body, updatedAt: 1 });
const blocks = [block('Main character', 'Ilse Brandt', mainBody), block('Side character', 'Marta Lindner', marta), block('Side character', 'Tara Novak', old)];

test('the story reads the short Look; the full Appearance comes off only when a Look stands in for it', () => {
  const story = storyText('Side character', marta);
  expect(story).toContain('## Look');
  expect(story).not.toContain('Hair: grey');
  expect(story).toContain('## What they want');
  expect(storyText('Side character', old)).toBe(old);
  expect(storyText('Location', marta)).toBe(marta);
});

test('a new card keeps full looks in one switched-off entry, and LumiCast still gets the full look', () => {
  const plan = planCard(blocks);
  expect(plan.card.description).toContain('## Look');
  expect(plan.card.description).not.toContain('## Appearance');
  const side = plan.entries.find(e => e.comment.includes('Marta'))!;
  expect(side.content).not.toContain('Hair: grey');
  const looks = plan.entries.find(e => e.disabled)!;
  expect(looks.content.startsWith(LOOKS_LABEL)).toBe(true);
  expect(looks.content).toContain('### Marta Lindner');
  expect(looks.content).toContain('Hair: grey, pulled into a tight bun');
  expect(looks.content).not.toContain('Tara Novak');
  const sent = looksFrom(blocks);
  expect(sent.find(l => l.name === 'Marta Lindner')!.description).toContain('Hair: grey');
  expect(sent.find(l => l.name === 'Marta Lindner')!.description).not.toContain('A broad, grey-haired woman');
});

test('bringing the card back puts the full looks back, and an untouched card saves nothing', () => {
  const plan = planCard(blocks);
  const entries: EntryIn[] = plan.entries.map((e, i) => ({ id: `e${i}`, world_book_id: 'b', key: e.key, content: e.content, comment: e.comment, constant: e.constant, disabled: !!e.disabled, extensions: { paige: { sessionId: 's' } } }));
  const card = { id: 'c', name: 'Ilse Brandt', description: plan.card.description, personality: '', scenario: '', first_mes: '', mes_example: '', system_prompt: '', post_history_instructions: '', alternate_greetings: [], world_book_ids: ['b'] };
  const { blocks: back, source } = cardToBlocks(card, entries);
  const m = back.find(b => b.name === 'Marta Lindner')!;
  expect(appearanceOf(m.body)).toContain('Hair: grey');
  expect(back.find(b => b.type === 'Main character')!.body).toContain('Hair: black, cropped short');
  expect(back.some(b => b.type === 'Lore')).toBe(false);
  const none = planFix(back, source);
  expect(none.updates).toEqual([]);
  expect(none.create).toEqual([]);
  expect(none.patch.description).toBeUndefined();
  // A changed look updates the switched-off entry; the story entry stays short.
  m.body = m.body.replace('grey, pulled into a tight bun', 'white, in a loose braid');
  const fix = planFix(back, source);
  const looks = fix.updates.find(u => u.plan.disabled)!;
  expect(looks.plan.content).toContain('white, in a loose braid');
  const story = fix.updates.find(u => u.plan.comment.includes('Marta') && !u.plan.disabled);
  expect(story?.plan.content ?? '').not.toContain('loose braid');
});

test('card size counts what the story reads, not the full looks', () => {
  const size = cardSize(blocks);
  // The side characters' short entries are always on too; their full entries count when they come up.
  const shorts = blocks.filter(b => b.type === 'Side character').reduce((n, b) => n + Math.round(shortText(b).length / 4), 0);
  expect(size.always).toBe(Math.round(storyText('Main character', mainBody).length / 4) + shorts);
  expect(shortText(blocks[1])).toBe('[Short]\nMarta Lindner: runs the bathhouse.\nWants: Keep the bathhouse open.\nLook: A broad, grey-haired woman in her fifties with a burn scar across her left hand, in a brown wool dress and stained leather apron.');
  expect(size.people).toBeGreaterThan(0);
  expect(sizeLine({ always: 3200, people: 4000, lore: 0 })).toBe('about 3.2k tokens always on, 4k more when the people come up');
  const sys = allText(buildMessages({ mode: 'full', blocks, turns: [{ role: 'user', content: 'hi' }] }));
  expect(sys).toContain('Card size: about');
});

test('Paige writes a Look for every person, keeps narrator leads lean, and says the size at the hand-off', () => {
  const rules = paigeRules();
  expect(rules.match(/- Look: two sentences at most/g)?.length).toBe(3);
  expect(rules).toContain('about half its length');
  expect(rules).toContain("Tell {{user}} the card's size in one line");
});

test('leads get a Drive, side characters want something from the player, threads move without endings', () => {
  const rules = paigeRules();
  expect(rules).toContain('- Drive: what pulls the story along.');
  expect(rules).toContain("Won't give up, even for {{user}}");
  expect(rules).not.toContain('- Personal goal: the private want.');
  expect(rules).toContain('- What they want from {{user}}:');
  expect(rules).toContain('Steps, not endings');
  expect(rules).toContain("Say the card's engine in one line");
  const sys = buildMessages({ mode: 'full', blocks: [], turns: [{ role: 'user', content: 'hi' }] })[0].content as string;
  expect(sys).toContain('Build pressures, not answers');
  expect(sys).toContain('wants something specific from {{user}} in this scene');
});

test('the cast is laid out as a whole before any Drive', () => {
  const sys = buildMessages({ mode: 'full', blocks: [], turns: [{ role: 'user', content: 'hi' }] })[0].content as string;
  expect(sys).toContain('lay the whole cast\'s wants out together in one message');
  expect(sys).toContain('Notes piece named "How they fit"');
});

test('one main want per person, three threads at most, plain words on NSFW cards', () => {
  const sys = buildMessages({ mode: 'full', blocks: [], turns: [{ role: 'user', content: 'hi' }] })[0].content as string;
  expect(sys).toContain('Each person\'s one main want in a line');
  expect(sys).toContain('each want still has a stake outside sex');
  expect(sys).toContain('The two or three strongest collisions become the Threads in motion');
  expect(sys).toContain('say sexual things plainly');
});

test('a pasted plan is saved, built from, and its NSFW side dug into before any sheets', () => {
  const sys = allText(buildMessages({ mode: 'full', blocks: [], turns: [{ role: 'user', content: 'PLAN FOR PAIGE: build from this.' }] }));
  expect(sys).toContain('starting "PLAN FOR PAIGE"');
  expect(sys).toContain('Notes piece named "The plan"');
  expect(sys).toContain("the plan's sexual side hasn't been touched");
  expect(sys).toContain('a handoff to you, not gaps or flinching');
  expect(sys).not.toContain('being a prude');
  expect(sys).toContain('settled together over a real conversation');
  expect(sys).toContain('never ask whether a cut or rename was on purpose');
  expect(sys).toContain('ask once, in one list, whether each stays as it is');
  expect(sys).not.toContain('buttoned-up planning buddy');
  const rules = paigeRules();
  expect(rules).toContain('Make it fresh every time');
  expect(rules).toContain('fresh every time: riff on this card');
  expect(rules).toContain('https://deiomo.github.io/');
});

test("a pasted plan whose Pitch names a mystery goes straight to Grimoire's setup and flags slipped clues", () => {
  const sys = allText(buildMessages({ mode: 'full', blocks: [], turns: [{ role: 'user', content: 'PLAN FOR PAIGE\nPitch: a mystery at a seaside inn.' }] }));
  expect(sys).toContain("A plan whose Pitch line names a mystery");
  expect(sys).toContain("go straight to the Grimoire setup under Mysteries");
  expect(sys).toContain("a line that clears or convicts someone");
  expect(sys).toContain("take it out of The plan before saving");
  expect(sys).toContain("or a pasted plan's Pitch line names the mystery, don't ask");
});

test('a plan pasted while fixing a card skips the what-went-wrong intake', () => {
  const sys = allText(buildMessages({ mode: 'full', blocks: [], fixing: 'Spoils', turns: [{ role: 'user', content: 'PLAN FOR PAIGE\nPitch: x' }] }));
  expect(sys).toContain("Don't ask what went wrong in play");
});
