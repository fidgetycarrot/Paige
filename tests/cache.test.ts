import { describe, expect, test } from 'bun:test';
import { cacheFor, readUsage } from '../src/backend';
import { buildMessages, HISTORY_BUDGET, TRIM_STEP } from '../src/prompt';
import type { Block } from '../src/blocks';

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

  test('long chats are trimmed in steps, keeping more rather than less', () => {
    const per = Math.ceil(HISTORY_BUDGET / 60);
    const sizes = [70, 71, 72, 73].map(n => buildMessages({ mode: 'full', blocks: [], turns: chat(n, per) }));
    const firstKept = (ms: typeof sizes[number]) => text(ms.find((m, i) => i > 0 && m.role !== 'system' && /#\d+$/.test(text(m.content)))!.content).match(/#(\d+)$/)![1];
    const starts = sizes.map(firstKept).map(Number);
    expect(starts.every(s => s % TRIM_STEP === 0)).toBe(true);
    expect(new Set(starts).size).toBe(1);
    // Never fewer turns than the plain budget would keep.
    // Never fewer turns than the plain budget would keep: the newest turns that fit in HISTORY_BUDGET.
    const fit = Math.floor(HISTORY_BUDGET / (per + 5));
    [70, 71, 72, 73].forEach((n, i) => expect(n - starts[i]).toBeGreaterThanOrEqual(fit));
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
    expect(readUsage(undefined)).toBeUndefined();
  });
});
