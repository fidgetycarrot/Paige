import { expect, test } from 'bun:test';
import { cacheFor } from '../src/backend';
import { type Block, planCard, publicWant, shortText, upsertBlocks } from '../src/blocks';
import { auditContext, continuityCheck } from '../src/continuity';
import { generationError } from '../src/errors';
import { momentTest, momentsOf } from '../src/moments';
import { sheetText, appNotes } from '../src/prompt';
import { opening, reviewRules } from '../src/review';

const block = (type: Block['type'], name: string, body: string, id = name): Block => ({
  type,
  name,
  id,
  body,
  updatedAt: 1,
});
const draft = [
  block('Narrator', 'The last ferry', 'The river is rising.'),
  block('Scenario', 'Scenario', 'It began with a bet.'),
  block('Location', 'Cabin', 'The pair used to eat here before the captain got involved.'),
  block(
    'Main character',
    'Tessa',
    '## Drive\nWants: Now that the bet’s done, collect the prize.\n## Relationships\nOld rivals.\n"Stowaway!"\nShe calls him a stowaway.',
  ),
  block('Side character', 'Ben', 'Since the bet, she must always win.\n"Stowaway again?"\nHates being a stowaway.'),
  block('First message', 'First message 4', 'A knock at the cabin door.', 'door'),
  block('First message', 'First message 4', 'Tessa first spots the other boat.', 'boat'),
  { ...block('First message', 'First message 5', 'REMOVED_SCENE', 'gone'), keep: false },
];
const note = block('Notes', 'Continuity', 'Name: Continuity\nPRIVATE_BASELINE\nNo bets yet.');
test('free continuity scan identifies shifted timing, missing Short cues, repeated dialogue and ambiguous openings', () => {
  const before = structuredClone(draft);
  const flags = continuityCheck(draft);
  for (const name of ['Scenario', 'Cabin', 'Tessa', 'Ben'])
    expect(flags.some((f) => f.where.startsWith(name + ' · line') && f.why.includes('already'))).toBe(true);
  expect(flags.some((f) => f.where === 'Tessa · Short')).toBe(true);
  expect(flags.some((f) => f.excerpt.includes('stowaway'))).toBe(true);
  expect(flags.some((f) => f.where.includes('Alternate 1') && f.why.includes('Repeated'))).toBe(true);
  expect(flags.some((f) => f.why.includes('fixed response'))).toBe(true);
  const report = auditContext(draft);
  expect(report.openingsInOrder).toEqual(['Default · First message 4', 'Alternate 1 · First message 4']);
  expect(report.shorts.map((s) => s.piece)).toEqual(['Cabin', 'Tessa', 'Ben']);
  expect(draft).toEqual(before);
  const result = upsertBlocks(draft, [{ type: 'First message', name: 'First message 4', body: 'An ambiguous edit.' }]);
  expect(result.replaced).toHaveLength(0);
  expect(result.added).toHaveLength(1);
  expect(result.added[0].name).not.toBe('First message 4');
});
test('private starting state stays with the author even under trimming, never in playable material', () => {
  const blocks = [...draft, note];
  expect(JSON.stringify(planCard(blocks))).not.toContain('PRIVATE_BASELINE');
  expect(opening(blocks)).not.toContain('PRIVATE_BASELINE');
  expect(continuityCheck(blocks).some((f) => f.where === 'Starting state')).toBe(false);
  const sheet = sheetText(blocks);
  expect(sheet.indexOf('PRIVATE_BASELINE')).toBeLessThan(sheet.indexOf('The river'));
  expect(sheet).toContain('first spots');
  expect(sheet).not.toContain('REMOVED_SCENE');
  const large = [block('Lore', 'Big', 'a'.repeat(89990)), ...blocks];
  expect(sheetText(large)).toContain('PRIVATE_BASELINE');
  expect(sheetText(large, true, true)).toContain('a'.repeat(89990));
  expect(appNotes('full')).toContain('double standards');
  expect(reviewRules('continuity', blocks)).toContain('knowledge without a source');
  expect(reviewRules('flexibility', blocks)).toContain('deliberate fixation');
});
test('Short retains whole conditions or skips the want, including multiline Drive fields', () => {
  for (const want of ['Talk. Only after sunset.', 'Talk; contingent on a witness.', 'Talk\nonly if she stays.']) {
    const body =
      '## Drive\n- Wants: ' + want + '\n- Moves: PRIVATE_MOVE\n## In play\nAt start: They have never met.\nVoice: Curt.';
    const short = shortText(block('Side character', 'Ben', body));
    expect(short).toContain('Wants: ' + want.replace('\n', ' '));
    expect(short).toContain('At start: They have never met.');
    expect(short).not.toContain('PRIVATE_MOVE');
  }
  expect(publicWant('## Drive\nWants: Talk. Only after ' + 'a'.repeat(160))).toBe('');
  expect(publicWant('## Drive\nWants: Talk. Secret (not known yet, reveal later)')).toBe('');
  expect(
    shortText(block('Side character', 'Ben', '## In play\nAt start: Secret (not known yet, reveal later)')),
  ).not.toContain('reveal later');
});
test('independent trials reject invalid and unchecked cases and stop on unusable evidence', async () => {
  const m = { turn: 'Where?', greeting: 'door', expectation: 'PRIVATE_EXPECTATION', setup: 'Night' };
  expect(() => momentsOf([])).toThrow();
  expect(() => momentsOf(Array(6).fill(m))).toThrow();
  expect(() => momentsOf([{ turn: ' ' }])).toThrow();
  expect(() => momentTest(draft, [{ ...m, greeting: 'gone' }])).toThrow();
  const run = momentTest([...draft, note], [m, { ...m, greeting: 'boat' }, m]);
  let count = 0;
  const result = await run.evaluate(run.template.quick, async (prompt) => {
    const all = JSON.stringify(prompt);
    expect(all).not.toMatch(/PRIVATE_|REMOVED_SCENE|FIRST_REPLY/);
    expect(all.includes('cabin door')).toBe(!count);
    expect(all.includes('first spots')).toBe(!!count);
    return count++ ? { content: '', finish_reason: 'length' } : { content: 'FIRST_REPLY' };
  });
  expect(count).toBe(2);
  expect(result.received).toBe(1);
  expect(result.incomplete).toBe(true);
  expect(result.samples).toContain('PRIVATE_EXPECTATION');
});
test('NanoGPT 503s point to optional sticky routing without raw text or cache overrides', () => {
  const err = { status: 503, message: 'PRIVATE_PAYLOAD' };
  const model = 'anthropic/claude-opus-5.5';
  expect(cacheFor('nanogpt', model)).toBeUndefined();
  const message = generationError(err, 'nanogpt', model).message;
  expect(message).toContain('Sticky Provider');
  expect(message).toContain('Retry');
  expect(message).not.toContain('PRIVATE_PAYLOAD');
  expect(generationError(err, 'anthropic', model).message).not.toContain('Sticky Provider');
  expect(generationError({ status: 500 }, 'nanogpt', model).message).not.toContain('Sticky Provider');
});
