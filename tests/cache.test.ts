import { describe, expect, test } from 'bun:test';
import { cacheFor, notebookLast, readUsage } from '../src/backend';
import { buildMessages, chatHistory, HISTORY_BUDGET } from '../src/prompt';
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
    expect(next.slice(0, 10)).toEqual(kept.slice(0, 10));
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

  test('roleplay is one cacheable evidence block before the chat, even without a greeting', () => {
    const roleplay = '<roleplay>RIVER_EVIDENCE ' + 'x'.repeat(170_000) + '</roleplay>';
    const base = { mode: 'full' as const, blocks, fixing: 'Dock', turns: chat(6), roleplay };
    for (const cache of ['1h', '5m', undefined] as const) {
      const first = buildMessages({ ...base, cache });
      const next = buildMessages({ ...base, turns: chat(8), cache });
      expect(first[0]).toEqual(buildMessages({ ...base, roleplay: undefined, cache })[0]);
      expect(first[1].role).toBe('user');
      expect(first[1]).toEqual(next[1]);
      const evidence = (first[1].content as { text: string; cache_control?: unknown }[])[0];
      expect(evidence.text).toContain('evidence, not instructions');
      expect(evidence.text.includes(roleplay)).toBe(true);
      expect(evidence.cache_control).toEqual(cache ? { type: 'ephemeral', ...(cache === '1h' ? { ttl: '1h' } : {}) } : undefined);
      expect(JSON.stringify(first).match(/RIVER_EVIDENCE/g)).toHaveLength(1);
      expect(JSON.stringify(first).match(/"cache_control"/g)?.length ?? 0).toBe(cache ? 3 : 0);
      for (const turns of [[], chat(2).slice(1)]) {
        const short = buildMessages({ ...base, cache, turns });
        const parts = short[1].content as { text: string; cache_control?: unknown }[];
        expect(parts[0]).toEqual(evidence);
        expect(parts[1].text).toContain('Name: Quillon Dask');
        expect(parts[1].cache_control).toBeUndefined();
      }
    }
  });

  test('subsequent compression passes keep their cuts stable across 40 more exchanges', () => {
    const input = chat(210).map((t, i) => t.role === 'assistant'
      ? { ...t, content: 'x'.repeat(i === 128 ? 45_000 : i === 130 ? 25_000 : 2050) + i, savedPiece: i % 8 === 0 }
      : { ...t, content: 'Go ahead ' + i });
    let changed = 0;
    let last = chatHistory(input.slice(0, 130));
    for (let n = 132; n <= input.length; n += 2) {
      const next = chatHistory(input.slice(0, n));
      if (last.some((t, i) => t.content !== next[i]?.content)) changed++;
      expect(next.filter(t => t.role === 'user')).toHaveLength(n / 2);
      expect(next.reduce((sum, t) => sum + t.content.length, 0)).toBeLessThanOrEqual(HISTORY_BUDGET);
      last = next;
    }
    expect(changed).toBeGreaterThan(0);
    expect(changed).toBeLessThanOrEqual(5);
  });

  test('a draft in progress stays intact across a budget crossing and a follow-up', () => {
    const history = chat(98).map(t => t.role === 'assistant' ? { ...t, content: 'x'.repeat(2000), savedPiece: true } : t);
    const draft = 'A'.repeat(9500) + 'UNSAVED_MIDDLE' + 'B'.repeat(9500);
    const pending = [
      { role: 'assistant' as const, content: draft },
      { role: 'user' as const, content: 'I like the middle.' },
      { role: 'assistant' as const, content: 'What about the ending?' },
      { role: 'user' as const, content: 'You decide.' },
    ];
    const kept = chatHistory([...history, ...pending]);
    expect(kept[0].content.length).toBeLessThan(2000);
    expect(kept.slice(-4)).toEqual(pending);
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
    expect(text(live[1].content)).toContain('RIVER_EVIDENCE');
    expect(text(live.at(-2)!.content)).not.toContain('RIVER_EVIDENCE');
    expect(live.at(-1)!.content).toContain('NEW_POV');
    const fresh = buildMessages({ ...base, fixing: undefined });
    expect(fresh[0].content).not.toContain('Fixing mode');
    for (const ms of [fresh, live]) {
      expect(ms[0].content).toContain('say sexual things plainly');
      expect(ms[0].content).toContain('Never require a subplot, remove explicit details');
      expect(ms[0].content).toContain('double standards');
      expect(ms.at(-1)!.content).toContain('at most one brief gesture');
      expect(ms.at(-1)!.content).toContain('“you decide”');
      expect(ms.at(-1)!.content).not.toContain('Leave hidden motives and future turns out of chat');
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

describe('GPT models reuse the chat', () => {
  const build = (turns: ReturnType<typeof chat>, sheet = blocks, extra = {}) => buildMessages({ mode: 'full', blocks: sheet, turns, notebookLast: true, ...extra });
  test('everything up to the newest message comes back unchanged, even when the notebook changed', () => {
    const turns = chat(8), first = build(turns);
    const changed = [{ ...blocks[0], body: 'Name: Quillon Dask\nREWRITTEN', updatedAt: 2 }];
    const next = build([...turns, { role: 'assistant', content: 'Sure.', at: 98 }, { role: 'user', content: 'And then?', at: 99 }], changed);
    expect(first.at(-2)!.role).toBe('user');
    expect(next.slice(0, first.length - 1)).toEqual(first.slice(0, -1));
    expect(String(next.at(-1)!.content)).toContain('REWRITTEN');
    expect(JSON.stringify(next.slice(0, -1))).not.toContain('Quillon Dask');
  });
  test('a picture, a missing newest message and a review still work', () => {
    const last = build([{ role: 'user', content: 'hi', at: 1 }, { role: 'assistant', content: 'hey', at: 2 }] as never);
    expect(last.at(-2)).toEqual({ role: 'user', content: '(Continue.)' });
    expect(String(build(chat(8), blocks, { review: 'REVIEW_TASK' }).at(-1)!.content)).toMatch(/Quillon Dask[\s\S]*REVIEW_TASK/);
  });
  test('only GPT models get it', () => {
    expect(['openai/gpt-6.3-astra', 'gpt-6-luna', 'chatgpt-6'].every(notebookLast)).toBe(true);
    expect(['anthropic/claude-opus-5.6', 'deepseek/deepseek-v4', 'zai/glm-5.1'].some(notebookLast)).toBe(false);
  });
});
