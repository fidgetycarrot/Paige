import { expect, test } from 'bun:test';
import { castCheck, castLine, type Block } from '../src/blocks';
import { buildMessages, paigeRules } from '../src/prompt';
const allText = (ms: { content: unknown }[]) => ms.map(m => typeof m.content === 'string' ? m.content : (m.content as { text?: string }[]).map(p => p.text ?? '').join('\n')).join('\n');

const block = (type: Block['type'], name: string, body: string): Block => ({ id: name, type, name, body, updatedAt: 1 });
const lead = block('Main character', 'Ilse Brandt', 'Name: Ilse Brandt\n## Drive\nWants: get Marta to sell the bathhouse before Oskar does.');
const marta = block('Side character', 'Marta Lindner', 'Name: Marta Lindner\nRole: runs the bathhouse');
const oskar = block('Side character', 'Oskar Wend', 'Name: Oskar Wend\nRole: wants the bathhouse');
const pell = block('Side character', 'Pell', 'Name: Pell\nRole: ferryman\n' + 'He hums. '.repeat(40));
const nia = block('Side character', 'Nia Holm', 'Name: Nia Holm\nRole: baker');
const scene = block('Scenario', 'Thaw', 'Marta and Oskar both court Ilse. Nia sells bread at the bathhouse door.');

test('one lead and two side characters is fine', () => {
  expect(castCheck([lead, marta, oskar, scene])).toBeNull();
});

test('a bigger cast warns and suggests the least-tied people to cut', () => {
  const check = castCheck([lead, marta, oskar, pell, nia, scene])!;
  expect(check).toMatchObject({ leads: 1, sides: 4, heavy: false });
  // Pell and Nia are past the limit; Pell is mentioned nowhere else, Nia only in the scenario.
  expect(check.cut).toEqual(['Pell', 'Nia Holm']);
  expect(castLine(check)).toBe('Big cast: 1 lead and 4 side characters. Cards play best with one lead and a couple of side characters. Cut or fold into someone else first: Pell and Nia Holm (fewest ties to the rest).');
});

test('a second lead on a character card counts, and the first lead is never suggested', () => {
  const second = block('Main character', 'Oda', 'Name: Oda');
  const check = castCheck([lead, second, marta, scene])!;
  expect(check.leads).toBe(2);
  expect(check.cut).toEqual(['Oda']);
  expect(check.cut).not.toContain('Ilse Brandt');
});

test('notes and first messages do not count as ties', () => {
  const plan = block('Notes', 'The plan', 'Pell and Nia Holm and Oskar Wend and Marta Lindner.');
  const first = block('First message', 'One', 'Pell waves.');
  expect(castCheck([lead, marta, oskar, pell, nia, scene, plan, first])!.cut).toEqual(['Pell', 'Nia Holm']);
});

test('a narrator card with a small but heavy cast warns by size', () => {
  const narrator = block('Narrator', 'The Thaw', 'Name: The Thaw\n' + 'x'.repeat(16000));
  const big = block('Side character', 'Marta Lindner', marta.body + '\n' + 'y'.repeat(10000));
  const check = castCheck([narrator, big, oskar])!;
  expect(check.heavy).toBe(true);
  // Neither is tied to anyone else, so the bigger one goes first: it saves the most.
  expect(check.cut).toEqual(['Marta Lindner']);
  expect(castLine(check)).toStartWith('Heavy cast: on a narrator card everyone loads most turns');
  // The same people on a lean narrator card are fine.
  expect(castCheck([block('Narrator', 'The Thaw', 'Name: The Thaw'), marta, oskar])).toBeNull();
});

test('Paige sees the cast check in the notebook and is told to raise it, and to check a plan\'s cast', () => {
  const sys = allText(buildMessages({ mode: 'full', blocks: [lead, marta, oskar, pell, nia, scene], turns: [{ role: 'user', content: 'hi' }] }));
  expect(sys).toContain('Cast check: Big cast: 1 lead and 4 side characters.');
  const quiet = allText(buildMessages({ mode: 'full', blocks: [lead, marta, scene], turns: [{ role: 'user', content: 'hi' }] }));
  expect(quiet).not.toContain('Cast check:');
  expect(paigeRules()).toContain('If the notebook shows a Cast check');
  expect(quiet).toContain("If the plan's cast is bigger than one lead and a couple of side characters");
});
