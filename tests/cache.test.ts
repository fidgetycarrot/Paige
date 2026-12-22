import { describe, expect, test } from 'bun:test';
import { cacheFor, readUsage } from '../src/backend';
import { buildMessages, chatHistory, HISTORY_BUDGET, TRIM_STEP } from '../src/prompt';
import { withoutSavedPieces, type Block } from '../src/blocks';

const blocks: Block[] = [{ id: 'm', type: 'Side character', name: 'Quillon Dask', body: 'Name: Quillon Dask\n## Identity\nRole: dock boss', updatedAt: 1 }];
const chat = (n: number, size = 100) => Array.from({ length: n }, (_, i) => ({ role: (i % 2 ? 'user' : 'assistant') as 'user' | 'assistant', content: `${'x'.repeat(size)} #${i}`, at: i }));
const text = (c: unknown) => typeof c === 'string' ? c : (c as { text?: string }[]).map(p => p.text ?? '').join('');

describe('prompt caching', () => {
  test('rules first, then the chat, then the notebook with the newest message; marks only when asked', () => {
    const ms = buildMessages({ mode: 'full', blocks, turns: chat(6), cache: '1h' });
    expect(ms[0].content).toEqual([expect.objectContaining({ cache_control: { type: 'ephemeral', ttl: '1h' } })]);
    expect(text(ms[0].content)).not.toContain('Name: Quillon Dask');
    const newest = ms.at(-2)!;
    expect(newest.role).toBe('user');
    expect(text(newest.content)).toContain('Name: Quillon Dask');
    expect(text(newest.content).endsWith('#5')).toBe(true);
    const before = ms.at(-3)!.content as { cache_control?: unknown }[];
    expect(before.at(-1)!.cache_control).toEqual({ type: 'ephemeral', ttl: '1h' });
    const plain = buildMessages({ mode: 'full', blocks, turns: chat(6) });
    expect(typeof plain[0].content).toBe('string');
    expect(JSON.stringify(plain)).not.toContain('cache_control');
  });

  test('the chat before the newest message is the same from one reply to the next, so it stays cached', () => {
    const a = buildMessages({ mode: 'full', blocks, turns: chat(8) });
    const b = buildMessages({ mode: 'full', blocks: [...blocks, { ...blocks[0], id: 'n', name: 'Nell' }], turns: chat(10) });
    expect(text(a[0].content)).toBe(text(b[0].content));
    for (let i = 1; i < a.length - 2; i++) expect(text(b[i].content)).toBe(text(a[i].content));
  });

  test('older replies shrink in batches while the player and recent exchange stay verbatim', () => {
    const input = chat(72, 2000);
    const snapshot = structuredClone(input);
    const kept = chatHistory(input);
    const next = chatHistory(chat(74, 2000));
    expect(input).toEqual(snapshot);
    expect(kept.reduce((n, t) => n + t.content.length, 0)).toBeLessThanOrEqual(HISTORY_BUDGET);
    expect(kept.filter(t => t.role === 'user')).toEqual(input.filter(t => t.role === 'user'));
    expect(kept.slice(-2)).toEqual(input.slice(-2));
    expect(kept[0].content.length).toBeLessThan(input[0].content.length);
    expect(next.slice(0, TRIM_STEP)).toEqual(kept.slice(0, TRIM_STEP));
  });

  test('old essays retain the question the player delegated and the latest reply stays complete', () => {
    const essay = 'Two dock pilots want the same ferry. ' + 'x'.repeat(HISTORY_BUDGET) + ' Who gets the night shift?';
    const input = [
      { role: 'assistant' as const, content: essay }, { role: 'user' as const, content: 'You decide.' },
      { role: 'assistant' as const, content: 'y'.repeat(20000) }, { role: 'user' as const, content: 'Continue.' },
    ];
    const kept = chatHistory(input);
    expect(kept[0].content).toContain('Two dock pilots');
    expect(kept[0].content).toContain('reply shortened');
    expect(kept[0].content.endsWith('Who gets the night shift?')).toBe(true);
    expect(kept.slice(1)).toEqual(input.slice(1));
  });

  test('only confirmed notebook saves are replaced, including automatically numbered openings', () => {
    const other = '~~~Scenario\nUNSAVED\n~~~\n~~~json\n{}\n~~~\n~~~Notes\nINTERRUPTED';
    const answer = 'Keep it?\n~~~First message\nSAVED\n~~~\n' + other;
    expect(withoutSavedPieces(answer, ['Added first message: First message 2']))
      .toBe('Keep it?\n[Saved in the notebook: First message]\n' + other);
    expect(withoutSavedPieces(answer, [])).toBe(answer);
  });

  test('specialty follows session origin and volatile evidence stays outside the cached rules', () => {
    const base = { mode: 'full' as const, blocks, turns: chat(4), fixing: 'Original' };
    const old = buildMessages(base);
    const live = buildMessages({ ...base, fixing: 'Renamed', roleplay: 'RIVER_EVIDENCE', perspective: 'NEW_POV',
      turns: [...base.turns, { role: 'user', content: 'A photo', picture: 'seen' }] });
    const review = buildMessages({ ...base, review: 'REVIEW' });
    expect(live[0]).toEqual(old[0]);
    expect(review[0]).toEqual(old[0]);
    expect(old[0].content).toContain('Fixing mode');
    expect(text(live.at(-2)!.content)).toContain('RIVER_EVIDENCE');
    expect(live.at(-1)!.content).toContain('NEW_POV');
    const fresh = buildMessages({ ...base, fixing: undefined });
    expect(fresh[0].content).not.toContain('Fixing mode');
    for (const ms of [fresh, live]) {
      expect(ms[0].content).toContain('say sexual things plainly');
      expect(ms[0].content).toContain('Never require a subplot, remove explicit details');
      expect(ms[0].content).toContain('double standards');
      expect(ms.at(-1)!.content).toContain('at most one brief gesture');
      expect(ms.at(-1)!.content).toContain('“you decide”');
      expect(ms.at(-1)!.content).toContain('including conditions, explicit details');
    }
  });
});

describe('which connections cache, and reading what a reply cost', () => {
  test('only Claude models, on providers known to take the markers', () => {
    expect(cacheFor('openrouter', 'anthropic/claude-opus-5.5')).toBe('1h');
    expect(cacheFor('anthropic', 'claude-sonnet-5-5')).toBe('5m');
    expect(cacheFor('openrouter', 'deepseek/deepseek-v4')).toBeUndefined();
    expect(cacheFor('nanogpt', 'claude-sonnet-5-5')).toBeUndefined();
  });
  test('cached counts are found wherever the provider puts them', () => {
    expect(readUsage({ prompt_tokens: 100, completion_tokens: 5 })).toEqual({ in: 100, out: 5 });
    expect(readUsage({ prompt_tokens: 100, completion_tokens: 5, prompt_tokens_details: { cached_tokens: 80 } })).toEqual({ in: 100, out: 5, cached: 80 });
    expect(readUsage({ prompt_tokens: 100, completion_tokens: 5, provider_raw: { cache_read_input_tokens: 70 } })).toEqual({ in: 100, out: 5, cached: 70 });
    expect(readUsage({ input_tokens: 5, output_tokens: 0, input_tokens_details: { cached_tokens: 4 } })).toEqual({ in: 5, out: 0, cached: 4 });
    expect(readUsage({ prompt_tokens: 10 })).toBeUndefined();
    expect(readUsage(undefined)).toBeUndefined();
  });
});
