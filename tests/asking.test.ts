import { describe, expect, test } from 'bun:test';
import { guardRewrites, keepIntimate, parseBlocks, upsertBlocks } from '../src/blocks';
import { buildMessages } from '../src/prompt';
import { generationError } from '../src/errors';

const OLD = `Name: Tamsin Orlo
## Identity
Age: 34
## Body & intimate details
Chest: small
Genitals: EXPLICIT_LINE
## Quirks
Hums.
## Intimacy & vulnerability
Core dynamic: takes charge
Kinks & turn-ons:
- KINK_ONE, because of X
- KINK_TWO
Turn-offs & hard limits:
- None of Y
## Voice & example dialogue
Tone: dry`;
const NEW = `Name: Tamsin Orlo
## Identity
Age: 34
## Intimacy & vulnerability
Core dynamic: gentler now
Turn-offs & hard limits:
- None of Y
## Voice & example dialogue
Tone: warm`;

describe('a rewrite can’t quietly drop the intimate parts', () => {
  test('puts back the missing section and field, in place, and keeps the new wording elsewhere', () => {
    const r = keepIntimate(OLD, NEW);
    expect(r.kept).toEqual(['Body & intimate details', 'Kinks & turn-ons']);
    expect(r.gone).toEqual(['Quirks']);
    expect(r.body).toContain('Genitals: EXPLICIT_LINE');
    expect(r.body).toContain('Kinks & turn-ons:\n- KINK_ONE, because of X\n- KINK_TWO');
    expect(r.body).toContain('gentler now'); expect(r.body).not.toContain('takes charge');
    expect([...r.body.matchAll(/^## (.+)$/gm)].map(m => m[1])).toEqual(['Identity', 'Body & intimate details', 'Intimacy & vulnerability', 'Voice & example dialogue']);
  });
  test('leaves a complete rewrite exactly as written', () => {
    const full = OLD.replace('takes charge', 'shares it').replace('small', 'full');
    expect(keepIntimate(OLD, full)).toEqual({ body: full, kept: [], gone: [] });
  });
  test('takes a section or field out when it’s marked removed', () => {
    const out = keepIntimate(OLD, OLD.replace(/## Body & intimate details[\s\S]*?(?=## Quirks)/, '## Body & intimate details\n(removed)\n').replace(/Kinks & turn-ons:[\s\S]*?(?=Turn-offs)/, 'Kinks & turn-ons: (removed)\n'));
    expect(out.kept).toEqual([]);
    expect(out.body).not.toMatch(/removed|EXPLICIT_LINE|KINK_ONE/);
  });
  test('works on a saved reply and says what it did', () => {
    const before = upsertBlocks([], parseBlocks('```Side character\n' + OLD + '\n```')).sheet;
    const after = upsertBlocks(before, parseBlocks('```Side character\n' + NEW + '\n```'));
    expect(guardRewrites(before, after.sheet, after.replaced)).toEqual(['Kept from Tamsin Orlo’s old sheet: Body & intimate details, Kinks & turn-ons', 'No longer on Tamsin Orlo’s sheet: Quirks']);
    expect(after.sheet[0].body).toContain('EXPLICIT_LINE');
  });
});

test('Paige decides small things and asks the rest in one set, with adult content and fidelity rules intact', () => {
  const text = (c: unknown) => typeof c === 'string' ? c : (c as { text: string }[]).map(p => p.text).join('');
  for (const extra of [{}, { fixing: 'X' }, { mode: 'surprise' as const }]) {
    const ms = buildMessages({ mode: 'full', blocks: [], turns: [{ role: 'user', content: 'hi' }], ...extra });
    const all = ms.map(m => text(m.content)).join('\n'), end = text(ms.at(-1)!.content);
    expect(end).toContain('up to five numbered questions');
    expect(all).not.toMatch(/Ask one question at a time, never|Hint \+ tailored example|at most one question/);
    for (const kept of ['say sexual things plainly', 'Body & intimate details (NSFW only)', 'Kinks & turn-ons (one per row', 'Never require a subplot, remove explicit details', 'establish what this person does under pressure', 'Write sexual sections in full']) expect(all).toContain(kept);
  }
});

test('a NanoGPT wallet error says how much room a big chat needs', () => {
  const err = (provider: string) => generationError(new Error('HTTP 402: Insufficient balance'), provider, 'openai/gpt-6.3-astra').message;
  expect(err('nanogpt')).toContain('Big chats can need $2 or more. Add funds first. Your message is saved; press Retry.');
  expect(err('openrouter')).toContain('Check the provider account balance.');
});
