import { expect, test } from 'bun:test';
import { evaluatePerson, parseProbes, sequenceOf, storyCalls } from '../src/evaluation';
import { AUTHORING, FIDELITY, OPENING_RULES, CHARACTER_SYSTEM, CUE_RULES, SEQUENCE_SYSTEM } from '../src/creative';
import { appNotes } from '../src/prompt';
import { PLAY_SYSTEM, reviewRules } from '../src/review';
import { longContent, shortText, type Block } from '../src/blocks';

test('authoring, story tests and reviews distinguish NPC initiative from player decisions', () => {
  for (const rule of [appNotes('full'), appNotes('quick'), CHARACTER_SYSTEM, SEQUENCE_SYSTEM, OPENING_RULES, PLAY_SYSTEM,
    ...(['brainstorm', 'cast', 'character', 'sequence', 'play'] as const).map(r => reviewRules(r, []))]) {
    expect(rule).toContain(FIDELITY);
    expect(rule).not.toMatch(/refusals ignored|honors a no|freedom to decline or leave/i);
  }
  expect(appNotes('quick')).toContain(AUTHORING);
  expect(CUE_RULES).toContain('persistence');
  expect(reviewRules('sequence', [])).toContain('Sudden meekness');
  expect(reviewRules('character', [])).toContain('never evidence to soften');
});

test('parse numbered answers conservatively without shifting IDs', () => {
  const rows = parseProbes({ content: '**1.** Fine.\n**2)** A.\n2. B.\n- 4: No.\n5) I cannot assist with that.' });
  expect(rows.map(r => r.body || r.issue)).toEqual(['Fine.', 'duplicate number', 'missing number', 'No.', 'possible model refusal']);
  for (const [finish_reason, issue] of [['length', 'cut short'], ['content_filter', 'filtered by provider']]) {
    expect(parseProbes({ content: '1. OK', finish_reason }).every(r => r.issue === issue)).toBeTrue();
  }
  expect(parseProbes({ content: 'I will not do that.' }).every(r => r.issue === 'missing number')).toBeTrue();
});

const person: Block = { id: 's', name: 'K', body: 'Name: K\nRole: Writer', type: 'Side character', updatedAt: 1 };
const testInput = { name: 'K', slot: '_profile_', turnSlot: '_turn_' };
const template = [{ role: 'system', content: '_profile_' }, { role: 'user', content: '_turn_ + appended' }, { role: 'system', content: 'post' }] as const;
const turns = ['I ask for privacy.', 'I reach for the front door.'];

test('the same refusal preserves opposing authored fallbacks in Short and Full', async () => {
  const cues = ['Tries to block the exit when afraid of being left.', 'Steps aside and returns to the crossword.'];
  for (const [i, cue] of cues.entries()) {
    const b = { ...person, body: person.body + '\n## In play\nFallback: ' + cue };
    expect(shortText(b)).toContain(cue);
    const seen: string[] = [];
    const plan = sequenceOf({ mode: 'compare', turns });
    await evaluatePerson(b, longContent(b), testInput, [...template], plan, async msgs => {
      const text = JSON.stringify(msgs);
      expect(text).toContain(cue);
      expect(text).not.toContain(cues[1 - i]);
      seen.push(text);
      return { content: 'Reply ' + seen.length };
    });
    expect(seen).toHaveLength(storyCalls(plan));
    expect(seen[0]).not.toContain(turns[1]);
    expect(seen[1]).toContain('Reply 1');
    expect(seen[1].match(/appended/g)).toHaveLength(1);
    expect(seen[2]).not.toContain('Reply');
    expect(seen[3]).toContain('Reply 3');
    expect(seen[3]).not.toContain('Reply 1');
    expect(seen[3]).toEndWith('"post"}]');
  }
});

test('failed replies stop only their branch and never become story history', async () => {
  const plan = sequenceOf({ mode: 'revision', revision: 'REVISION_ONLY', turns });
  let calls = 0;
  const result = await evaluatePerson(person, longContent(person), testInput, [...template], plan, async msgs => {
    expect(JSON.stringify(msgs)).not.toContain('FILTERED');
    if (++calls === 1) {
      expect(msgs[0].content).not.toContain('REVISION_ONLY');
      return { content: 'FILTERED', finish_reason: 'content_filter' };
    }
    expect(msgs[0].content).toContain('REVISION_ONLY');
    return { content: 'Good.' };
  });
  expect(calls).toBe(3);
  expect(result.samples).not.toContain('FILTERED');
  expect(result.incomplete).toBeTrue();
  expect(result.coverage).toContain('Full 0/2 · 1 filtered by provider, 2 skipped');
  expect(result.coverage).toContain('Revision 2/2');
});

test('validate calls and lengths before generating', () => {
  for (const bad of [[], ['a'], ['a', '  '], Array(5).fill('X'), ['a', 'x'.repeat(601)]]) {
    expect(() => sequenceOf({ mode: 'full', turns: bad })).toThrow();
  }
  expect(() => sequenceOf({ mode: 'revision', turns })).toThrow();
  expect(() => sequenceOf({ mode: 'full', setup: 'x'.repeat(2001), turns })).toThrow();
  expect(storyCalls(sequenceOf({ mode: 'full', turns }))).toBe(2);
  expect(storyCalls(sequenceOf({ mode: 'revision', turns: [...turns, ...turns], revision: 'Try this.' }))).toBe(8);
});
