import { describe, expect, test } from 'bun:test';
import { OPENINGS, PROBES, ideaRequest } from '../src/creative';
import { shortText, suggestedCues } from '../src/blocks';
import { setupBackend } from '../src/backend';
import { revisionKey } from '../src/editorial';
import type { Session } from '../src/contracts';
import type { EditorResult } from '../src/retheme-view';
const allText = (ms: { content: unknown }[]) => ms.map(m => typeof m.content === 'string' ? m.content : (m.content as { text?: string }[]).map(p => p.text ?? '').join('\n')).join('\n');

/** Just enough of the host for Paige's backend: storage, one connection, streaming replies, cards, lorebooks, personas, the shared pool. */
function fakeHost(replies: string[], lumicast = true, denied: string[] = [],
  stream?: (signal: AbortSignal) => AsyncGenerator<unknown>, provider = 'openrouter') {
  const store = new Map<string, unknown>();
  const sent: Record<string, unknown>[] = [];
  let listener: (payload: unknown, userId?: string, session?: string) => void = () => {};
  const characters = new Map<string, Record<string, unknown>>(), books = new Map<string, Record<string, unknown>>(), entries = new Map<string, Record<string, unknown>>(), personas = new Map<string, Record<string, unknown>>();
  const pool = new Map<string, unknown>();
  let seq = 0; const nid = (p: string) => `${p}${++seq}`;
  const chats: { id: string; character_id: string; name: string; updated_at: number }[] = [];
  const requests: unknown[] = [];
  const avatars = new Map<string, { data: Uint8Array; mime_type: string }>();
  const presets = new Map<string, { id: string; name: string; updated_at: number; prompt_order: { name: string; content: string; enabled: boolean; marker: string | null }[] }>();
  presets.set('p1', { id: 'p1', name: 'My preset', updated_at: 1, prompt_order: [
    { name: 'Style', content: 'Write in third person. Never reveal {{char}}’s thoughts.', enabled: true, marker: null },
    { name: 'Off', content: 'Write in first person.', enabled: false, marker: null },
  ] });
  const simulated: { content: string; finish_reason?: string; usage?: unknown }[] = [];
  const raws: { messages: { content: string }[] }[] = [];
  const api = {
    permissions: { has: (p: string) => !denied.includes(p) },
    onFrontendMessage: (fn: typeof listener) => { listener = fn; return () => {}; },
    sendToFrontend: (m: Record<string, unknown>) => { sent.push(m); },
    userStorage: {
      getJson: async (path: string, o: { fallback: unknown }) => store.has(path) ? structuredClone(store.get(path)) : o.fallback,
      setJson: async (path: string, value: unknown) => { store.set(path, structuredClone(value)); },
      writeBinary: async (path: string, data: Uint8Array) => { store.set(path, new Uint8Array(data)); },
      readBinary: async (path: string) => { const v = store.get(path); if (!(v instanceof Uint8Array)) throw new Error('missing'); return v; },
    },
    presets: {
      list: async () => ({ data: [...presets.values()], total: presets.size }),
      get: async (id: string) => presets.get(id) ?? null,
      blocks: { list: async () => [] },
    },
    connections: { list: async () => [{ id: 'c1', name: 'Cheap', provider, model: 'deepseek', is_default: true, preset_id: 'p1' }], get: async (id: string) => id === 'c1' ? { id: 'c1', name: 'Cheap', provider, model: 'deepseek' } : id === 'story' ? { id, name: 'Story', provider: 'openrouter', model: 'writer' } : null },
    generate: {
      raw: async (request: { messages: { content: string }[] }) => { raws.push(request); if (request.messages[0].content.includes('Roleplay the cast') || request.messages[0].content.startsWith('You are Paige, a character-card editor')) return simulated.shift() ?? { content: '1. SIM_ONLY\n2. B\n3. C\n4. D\n5. E' }; return { content: '{"pov": "3rd-limited", "quote": "Never reveal {{char}}’s thoughts"}' }; },
      dryRun: async (input: { chatId: string }) => ({
        model: 'gemini', provider: 'openrouter', parameters: {},
        messages: [{ role: 'system', content: 'Preset says: coin new terms.' }, { role: 'system', content: 'GRIMOIRE NOTE: steer toward the vault.' }, { role: 'user', content: 'hi' }],
        breakdown: [
          { type: 'block', name: 'Lore Glossary', content: 'Preset says: coin new terms.', preCountedTokens: 40 },
          { type: 'chat_history', name: 'Chat History', messageCount: 45, preCountedTokens: 30000 },
          { type: 'world_info', name: 'Vivian', content: 'Vivian entry text', preCountedTokens: 900 },
        ],
        tokenCount: { total_tokens: 41000, breakdown: [] },
        chatId: input.chatId,
      }),
      rawStream: async function* (request: unknown) {
        requests.push(request);
        if (stream) { yield* stream((request as { signal: AbortSignal }).signal); return; }
        const text = replies.shift() ?? 'ok';
        for (const part of text.match(/[\s\S]{1,20}/g)!) yield { type: 'token', token: part };
        yield { type: 'done', content: text, finish_reason: 'stop', usage: { prompt_tokens: 41000, completion_tokens: 1200, total_tokens: 42200, prompt_tokens_details: { cached_tokens: 38000 } } };
      },
    },
    characters: {
      list: async () => { const data = [...characters.values()]; return { data, total: data.length }; },
      get: async (id: string) => characters.get(id) ?? null,
      create: async (input: Record<string, unknown>) => { const c = { world_book_ids: [], alternate_greetings: [], ...input, id: nid('char'), updated_at: ++seq }; characters.set(c.id, c); return c; },
      update: async (id: string, input: Record<string, unknown>) => { const c = { ...characters.get(id), ...input }; characters.set(id, c); return c; },
      setAvatar: async (id: string, avatar: { data: Uint8Array; mime_type: string }) => { avatars.set(id, avatar); return characters.get(id); },
    },
    world_books: {
      get: async (id: string) => books.get(id) ?? null,
      create: async (input: Record<string, unknown>) => { const b = { ...input, id: nid('book') }; books.set(b.id, b); return b; },
      update: async (id: string, input: Record<string, unknown>) => { const b = { ...books.get(id), ...input }; books.set(id, b); return b; },
      entries: {
        list: async (bookId: string) => { const data = [...entries.values()].filter(e => e.bookId === bookId); return { data, total: data.length }; },
        create: async (bookId: string, input: Record<string, unknown>) => { const e = { key: [], comment: '', content: '', constant: false, disabled: false, extensions: {}, ...input, bookId, world_book_id: bookId, id: nid('entry') }; entries.set(e.id, e); return e; },
        get: async (id: string) => entries.get(id) ?? null,
        update: async (id: string, input: Record<string, unknown>) => { const e = { ...entries.get(id), ...input }; entries.set(id, e); return e; },
        delete: async (id: string) => entries.delete(id),
      },
    },
    personas: {
      get: async (id: string) => personas.get(id) ?? null,
      create: async (input: Record<string, unknown>) => { const p = { ...input, id: nid('persona') }; personas.set(p.id, p); return p; },
      update: async (id: string, input: Record<string, unknown>) => { const p = { ...personas.get(id), ...input }; personas.set(id, p); return p; },
    },
    chats: {
      list: async (o: { characterId: string }) => ({ data: chats.filter(c => c.character_id === o.characterId), total: 1 }),
      get: async (id: string) => chats.find(c => c.id === id) ?? null,
    },
    chat: { getMessages: async () => [{ name: 'Jason', is_user: true, content: 'Sorry I lied.', role: 'user' }, { name: 'Vesper', is_user: false, content: 'Already forgiven!', role: 'assistant' }] },
    rpcPool: {
      sync: (endpoint: string, value: unknown) => { pool.set(`paige.${endpoint}`, value); return `paige.${endpoint}`; },
      read: async (endpoint: string) => { if (lumicast && endpoint === 'lumicast.paige.start') return { ok: true, count: (pool.get('paige.cast') as { characters: unknown[] }).characters.length }; throw new Error(`Endpoint ${endpoint} is not registered`); },
    },
  };
  setupBackend(api as never);
  const call = async <T>(action: string, input?: unknown): Promise<T> => {
    const id = crypto.randomUUID();
    listener({ type: 'paige:request', id, action, input }, 'u1', 's1');
    for (let i = 0; i < 400; i++) {
      const hit = sent.find(m => m.type === 'paige:response' && m.id === id);
      if (hit) { if (hit.error) throw new Error(String(hit.error)); return hit.result as T; }
      await new Promise(r => setTimeout(r, 2));
    }
    throw new Error('no reply');
  };
  return { call, store, sent, characters, entries, personas, pool, requests, chats, books, presets, raws, simulated, avatars };
}

describe('Paige backend', () => {
  test('a whole run: chat, Sheet, card, persona, update, LumiCast', async () => {
    const host = fakeHost([
      'Pitch noted. *She clicks the pen.*\n\n```\nMain character\nName: Jory Kett\n## Identity\nFull name: Jory Kett\n## Appearance & vibe\nHair: black\n```\nNext: side characters?',
      '```\nSide character\nName: Mara\n## Identity\nAliases: Red\n## Look\nRed hair.\n```',
      '```\nPersona\nName: Wes\n## Appearance\nBlond.\n```\n```\nFirst message\nFog rolls in.\n```',
    ]);
    let snap = await host.call<{ session: { turns: unknown[] } }>('snapshot');
    expect(snap.session.turns).toHaveLength(1);
    await expect(host.call('send', { text: 'hi' })).rejects.toThrow('Pick a model connection');
    await host.call('saveSettings', { connectionId: 'c1', thinking: 'off' });
    const first = await host.call<{ session: { blocks: { name: string }[]; turns: { saved?: string[] }[] } }>('send', { text: 'Main character, direct, NSFW off. A dockworker.' });
    expect(first.session.blocks.map(b => b.name)).toEqual(['Jory Kett']);
    expect(first.session.turns.at(-1)!.saved).toEqual(['Added main character: Jory Kett']);
    expect(host.sent.some(m => m.type === 'paige:stream')).toBe(true);
    // The model saw the saved Sheet in its rules.
    await host.call('send', { text: 'side character Mara' });
    const second = host.requests.at(-1) as { messages: { content: string }[]; reasoning?: unknown };
    expect(allText(second.messages)).toContain('Name: Jory Kett');
    expect(second.reasoning).toEqual({ source: 'off' });
    await host.call('send', { text: 'persona and first messages' });

    const made = await host.call<{ name: string; entries: number; greetings: number; personaName: string; cast: { state: string }; updated: boolean; notes: string[] }>('makeCard', { name: '', sendLooks: true });
    expect(made).toMatchObject({ name: 'Jory Kett', entries: 2, greetings: 1, personaName: 'Wes', updated: false });
    // Mara is a Short/Long pair in one group; only the long one overrides.
    const byComment = Object.fromEntries([...host.entries.values()].map(e => [e.comment, e]));
    expect(byComment['Mara (Short)']).toMatchObject({ constant: true, group_name: 'Mara', group_override: false });
    expect(byComment['Mara (Long)']).toMatchObject({ constant: false, group_name: 'Mara', group_override: true, key: ['Mara', 'Red'] });
    expect(made.notes.join(' ')).toContain('Max Activated Entries');
    expect(made.cast.state).toBe('started');
    expect((host.pool.get('paige.cast') as { characters: { name: string }[] }).characters.map(c => c.name)).toEqual(['Jory Kett', 'Mara', 'Wes']);
    const sent = host.pool.get('paige.cast') as { story: { cardId: string; cardName: string }; characters: { name: string; story: { cardId: string; cardName: string; role?: string } }[] };
    const cardId = [...host.characters.keys()][0];
    expect(sent.story).toEqual({ cardId, cardName: 'Jory Kett' });
    expect(sent.characters.map(c => c.story)).toEqual([
      { cardId, cardName: 'Jory Kett', role: 'lead' }, { cardId, cardName: 'Jory Kett', role: 'regular' }, { cardId, cardName: 'Jory Kett' },
    ]);
    // Making it again with nothing new: nobody goes to LumiCast twice.
    host.pool.delete('paige.cast');
    const repeat = await host.call<{ cast: { state: string; message: string }; notes: string[] }>('makeCard', { name: '', sendLooks: true });
    expect(repeat.cast.state).toBe('skipped');
    // The Max Activated Entries tip comes only once.
    expect(repeat.notes.join(' ')).not.toContain('Max Activated Entries');
    expect(host.pool.has('paige.cast')).toBe(false);
    const card = [...host.characters.values()][0];
    expect(card.description).toContain('Hair: black');
    expect(card.first_mes).toBe('Fog rolls in.');

    // Editing on the Sheet, then making again, updates the same card and rebuilds only Paige's entries.
    snap = await host.call('snapshot');
    const mara = (snap.session as unknown as { blocks: { id: string; name: string }[] }).blocks.find(b => b.name === 'Mara')!;
    await host.call('editBlock', { id: mara.id, body: 'Name: Mara\n## Look\nShaved head now.' });
    const again = await host.call<{ updated: boolean }>('makeCard', { name: 'Port Hesk', sendLooks: false });
    expect(again.updated).toBe(true);
    expect(host.characters.size).toBe(1);
    expect([...host.characters.values()][0].name).toBe('Port Hesk');
    expect([...host.entries.values()].map(e => e.content)).toEqual(['[Short]\nMara.\nLook: Shaved head now.', '[Side character]\nName: Mara\n## Look\nShaved head now.']);
    expect(host.personas.size).toBe(1);
  });

  test('deleting a message takes it out of what Paige sees, and back-to-back messages merge', async () => {
    const host = fakeHost(['I can\'t help with that.', 'Sure, here goes.']);
    await host.call('saveSettings', { connectionId: 'c1', thinking: 'off' });
    await host.call('send', { text: 'A dark one.' });
    const snap = await host.call<{ session: { turns: { role: string; at: number; content: string }[] } }>('snapshot');
    const refusal = snap.session.turns.at(-1)!;
    expect(refusal.content).toContain('can\'t');
    const after = await host.call<{ turns: { content: string }[] }>('deleteTurn', { at: refusal.at, role: 'assistant' });
    expect(after.turns.some(t => t.content.includes('can\'t'))).toBe(false);
    await expect(host.call('deleteTurn', { at: refusal.at, role: 'assistant' })).rejects.toThrow('already gone');
    await host.call('send', { text: 'Try it this way.' });
    const sent = (host.requests.at(-1) as { messages: { role: string; content: unknown }[] }).messages;
    const text = JSON.stringify(sent);
    expect(text).not.toContain('can\'t help');
    const users = sent.filter(m => m.role === 'user');
    expect(users.some(m => allText([m]).includes('A dark one.') && allText([m]).includes('Try it this way.'))).toBe(true);
    sent.slice(1).forEach((m, i, all) => { if (i > 0 && m.role !== 'system') expect(m.role === all[i - 1].role && all[i - 1].role !== 'system').toBe(false); });
  });

  test('each reply keeps what it cost; cheap non-Claude connections get no cache markers', async () => {
    const host = fakeHost(['Noted.']);
    await host.call('saveSettings', { connectionId: 'c1', thinking: 'off' });
    const done = await host.call<{ session: { turns: { usage?: unknown }[] } }>('send', { text: 'hi' });
    expect(done.session.turns.at(-1)!.usage).toEqual({ in: 41000, out: 1200, cached: 38000 });
    expect(JSON.stringify(host.requests.at(-1))).not.toContain('cache_control');
  });

  test('first messages match the main chat preset, read once until it changes', async () => {
    const host = fakeHost(['Hi.', 'Again.', 'Once more.', 'Fixed.']);
    const snap = await host.call<{ presets: { id: string }[]; defaultPreset: { name: string } }>('snapshot');
    expect(snap.presets.map(p => p.id)).toEqual(['p1']);
    expect(snap.defaultPreset.name).toBe('My preset');
    const saved = await host.call<{ perspective: string; detected: { pov: string; presetName: string } }>('saveSettings', { connectionId: 'c1', thinking: 'off' });
    expect(saved.perspective).toBe('preset');
    expect(saved.detected).toMatchObject({ pov: '3rd-limited', presetName: 'My preset' });
    expect(host.raws).toHaveLength(1);
    // Only enabled blocks went to the reader.
    expect(host.raws[0].messages[1].content).toContain('third person');
    expect(host.raws[0].messages[1].content).not.toContain('first person');
    await host.call('send', { text: 'hi' });
    await host.call('send', { text: 'again' });
    expect(host.raws).toHaveLength(1);
    const rules = (host.requests.at(-1) as { messages: { content: string }[] }).messages.at(-1)!.content;
    expect(rules).toContain('First message perspective (matches the main chat preset "My preset"): Third person, limited');
    // The preset changed, so it's read again.
    host.presets.get('p1')!.updated_at = 2;
    await host.call('send', { text: 'once more' });
    expect(host.raws).toHaveLength(2);
    // A fixed choice doesn't read the preset at all.
    await host.call('saveSettings', { connectionId: 'c1', thinking: 'off', perspective: '1st', presetId: '' });
    await host.call('send', { text: 'fixed' });
    expect(host.raws).toHaveLength(2);
    expect((host.requests.at(-1) as { messages: { content: string }[] }).messages.at(-1)!.content).toContain('(set in Paige’s settings): First person');
  });

  test('without the presets permission, Paige writes third person from the outside', async () => {
    const host = fakeHost(['Hi.'], true, ['presets']);
    const snap = await host.call<{ presets: unknown[]; permissions: { presets: boolean } }>('snapshot');
    expect(snap.permissions.presets).toBe(false);
    expect(snap.presets).toEqual([]);
    await host.call('saveSettings', { connectionId: 'c1', thinking: 'off' });
    await host.call('send', { text: 'hi' });
    expect(host.raws).toHaveLength(0);
    expect((host.requests.at(-1) as { messages: { content: string }[] }).messages.at(-1)!.content).toContain('can’t read presets): Third person, limited');
  });

  test('a reply that breaks off inside a piece is marked, and only finished pieces are saved', async () => {
    const host = fakeHost(['```\nMain character\nName: Jory\nA dockworker.\n```\n```\nScenario\nName: Port\nFog rolls'], true, ['presets']);
    await host.call('saveSettings', { connectionId: 'c1', thinking: 'off' });
    const result = await host.call<{ cutOff: boolean; session: { blocks: { name: string }[]; turns: { cut?: { why: string; lost?: string } }[] } }>('send', { text: 'go' });
    expect(result.cutOff).toBe(true);
    expect(result.session.blocks.map(b => b.name)).toEqual(['Jory']);
    expect(result.session.turns.at(-1)!.cut).toMatchObject({ why: 'unfinished', lost: 'Scenario: Port' });
    // It's still marked after loading the session again.
    const snap = await host.call<{ session: { turns: { cut?: { why: string } }[] } }>('snapshot');
    expect(snap.session.turns.at(-1)!.cut?.why).toBe('unfinished');
  });

  test('Paige suggests a taste to remember, and it is added only when accepted', async () => {
    const host = fakeHost(['Noted.\n```\nRemember\nWants the world to bring hooks to them.\n```', 'Again.\n```\nRemember\nWants the world to bring hooks to them\n```', 'Fine.\n```\nRemember\nLikes big casts.\n```', 'Ok.'], true, ['presets']);
    await host.call('saveSettings', { connectionId: 'c1', thinking: 'off', aboutMe: '- Likes slow burn' });
    const first = await host.call<{ session: { blocks: unknown[]; turns: { at: number; remember?: { text: string; state: string }[] }[] } }>('send', { text: 'I never steer' });
    const turn = first.session.turns.at(-1)!;
    expect(first.session.blocks).toEqual([]);
    expect(turn.remember).toEqual([{ text: 'Wants the world to bring hooks to them.', state: 'open' }]);
    const added = await host.call<{ settings: { aboutMe: string } }>('remember', { at: turn.at, index: 0, add: true });
    expect(added.settings.aboutMe).toBe('- Likes slow burn\n- Wants the world to bring hooks to them.');
    // The same taste again isn't suggested twice.
    const second = await host.call<{ session: { turns: { remember?: unknown[] }[] } }>('send', { text: 'again' });
    expect(second.session.turns.at(-1)!.remember).toBeUndefined();
    const third = await host.call<{ session: { turns: { at: number }[] } }>('send', { text: 'big cast' });
    const skipped = await host.call<{ settings: { aboutMe: string }; session: { turns: { remember?: { state: string }[] }[] } }>('remember', { at: third.session.turns.at(-1)!.at, index: 0, add: false });
    expect(skipped.settings.aboutMe).not.toContain('big casts');
    expect(skipped.session.turns.at(-1)!.remember![0].state).toBe('skipped');
    await host.call('send', { text: 'ok' });
    expect((host.requests.at(-1) as { messages: { content: string }[] }).messages[0].content).toContain('<about_user>\n- Likes slow burn\n- Wants the world to bring hooks to them.\n</about_user>');
  });

  test('a picture is stored, sent once with its message, shown back, and can become the card picture', async () => {
    const host = fakeHost(['```\nMain character\nName: Jory\n## Appearance & vibe\nBlack hair.\n```', 'Noted.', 'Again.'], true, ['presets']);
    await host.call('saveSettings', { connectionId: 'c1', thinking: 'off' });
    const jpeg = btoa(String.fromCharCode(0xff, 0xd8, 0xff, 1, 2, 3));
    const first = await host.call<{ session: { turns: { picture?: { id: string } }[] } }>('send', { text: '', picture: { data: jpeg, mime: 'image/jpeg' } });
    const id = first.session.turns.at(-2)!.picture!.id;
    const sent = (host.requests.at(-1) as { messages: { content: unknown }[] }).messages;
    expect((sent.at(-2)!.content as unknown[]).slice(1)).toEqual([{ type: 'image', data: jpeg, mime_type: 'image/jpeg' }, { type: 'text', text: '(I sent a picture.)' }]);
    expect(await host.call<unknown>('picture', { id })).toEqual({ mime: 'image/jpeg', data: jpeg });
    // The next message doesn't carry it again.
    await host.call('send', { text: 'next' });
    const later = (host.requests.at(-1) as { messages: { content: unknown }[] }).messages;
    expect(later.some(m => Array.isArray(m.content) && (m.content as { type: string }[]).some(p => p.type === 'image'))).toBe(false);
    expect(later.some(m => String(m.content).includes('You saw it then'))).toBe(true);
    // A retry right after a picture sends it again.
    await host.call('send', { text: 'look', picture: { data: jpeg, mime: 'image/jpeg' } });
    await host.call('retry');
    expect(Array.isArray((host.requests.at(-1) as { messages: { content: unknown }[] }).messages.at(-2)!.content)).toBe(true);
    const made = await host.call<{ notes: string[] }>('makeCard', { name: 'Jory', pictureId: id });
    expect(made.notes.join(' ')).not.toContain('picture');
    const avatar = host.avatars.get([...host.characters.keys()][0])!;
    expect(avatar.mime_type).toBe('image/jpeg');
    expect([...avatar.data]).toEqual([0xff, 0xd8, 0xff, 1, 2, 3]);
    await expect(host.call('send', { picture: { data: 'not base64!', mime: 'image/jpeg' } })).rejects.toThrow('couldn’t be read');
    await expect(host.call('send', { picture: { data: jpeg, mime: 'image/gif' } })).rejects.toThrow('couldn’t be read');
  });

  test('retry takes back the last reply and what it saved', async () => {
    const host = fakeHost(['```\nSide character\nName: Ash\n```', 'Plain reply, nothing saved.']);
    await host.call('saveSettings', { connectionId: 'c1', thinking: 'light' });
    await host.call('send', { text: 'go' });
    const result = await host.call<{ session: { blocks: unknown[]; turns: { content: string }[] } }>('retry');
    expect(result.session.blocks).toEqual([]);
    expect(result.session.turns.at(-1)!.content).toBe('Plain reply, nothing saved.');
    expect(result.session.turns.filter(t => t.content === 'go')).toHaveLength(1);
  });

  test('without LumiCast, the card is still made and the reason is plain', async () => {
    const host = fakeHost(['```\nMain character\nName: Ivy\n## Appearance & vibe\nTall.\n```'], false);
    await host.call('saveSettings', { connectionId: 'c1', thinking: 'light' });
    await host.call('send', { text: 'go' });
    const made = await host.call<{ name: string; cast: { state: string; message: string } }>('makeCard', { sendLooks: true });
    expect(made.name).toBe('Ivy');
    expect(made.cast.state).toBe('failed');
    expect(made.cast.message).toContain('Install or update LumiCast');
  });

  test('start over keeps the old session', async () => {
    const host = fakeHost([]);
    const before = await host.call<{ session: { id: string } }>('snapshot');
    const after = await host.call<{ id: string; mode: string }>('startOver', { mode: 'quick' });
    expect(after.id).not.toBe(before.session.id);
    expect(after.mode).toBe('quick');
    expect(host.store.has(`old/${before.session.id}.json`)).toBe(true);
  });
  test('a backup saves the session and loads it back, keeping what was open', async () => {
    const host = fakeHost(['```\nSide character\nName: Ash\n## Look\nTall.\n```', 'Something else.']);
    await host.call('saveSettings', { connectionId: 'c1', thinking: 'light' });
    await host.call('send', { text: 'go' });
    const backup = await host.call<{ kind: string; session: { id: string; blocks: { name: string }[] } }>('exportSession');
    expect(backup.kind).toBe('paige-backup');
    expect(backup.session.blocks.map(b => b.name)).toEqual(['Ash']);
    // Start over, build something else, then load the backup.
    const fresh = await host.call<{ id: string }>('startOver', { mode: 'full' });
    await host.call('send', { text: 'other' });
    await expect(host.call('importSession', { backup: { kind: 'nope' } })).rejects.toThrow('isn\'t a Paige backup');
    await expect(host.call('importSession', { backup: { kind: 'paige-backup', version: 2, session: backup.session } })).rejects.toThrow('newer Paige');
    const loaded = await host.call<{ id: string; blocks: { name: string }[]; turns: unknown[] }>('importSession', { backup: JSON.parse(JSON.stringify(backup)) });
    expect(loaded.id).toBe(backup.session.id);
    expect(loaded.blocks.map(b => b.name)).toEqual(['Ash']);
    expect(host.store.has(`old/${fresh.id}.json`)).toBe(true);
    // Paige's raw session.json loads too.
    const raw = await host.call<{ id: string }>('importSession', { backup: JSON.parse(JSON.stringify(backup.session)) });
    expect(raw.id).toBe(backup.session.id);
    // It survives a reload: the stored session is the loaded one.
    expect((host.store.get('session.json') as { id: string }).id).toBe(backup.session.id);
  });
  test('send looks again can send just the picked people', async () => {
    const host = fakeHost(['```\nMain character\nName: Ivy\n## Appearance & vibe\nTall.\n```\n```\nSide character\nName: Ash\n## Look\nShort.\n```']);
    await host.call('saveSettings', { connectionId: 'c1', thinking: 'light' });
    await host.call('send', { text: 'go' });
    await host.call('makeCard', { sendLooks: false });
    const sent = await host.call<{ state: string; message: string }>('sendLooks', { only: ['ash'] });
    expect(sent.state).toBe('started');
    expect((host.pool.get('paige.cast') as { characters: { name: string }[] }).characters.map(c => c.name)).toEqual(['Ash']);
    expect((await host.call<{ state: string }>('sendLooks', { only: [] })).state).toBe('skipped');
  });
  test('bring a card back, fix it, read the roleplay, save in place and as a copy', async () => {
    const host = fakeHost([
      '"Found it."\n```\nMain character\nName: Vesper\nVesper is a smuggler. She holds grudges for days.\n```\n```\nLore\nName: Rusty Gear\nTrigger words: Rusty Gear, tavern\n\nA loud tavern.\n```\n```\nSide character\nName: Ash\n## Look\nTall.\n```',
      '"Copy it is."',
    ]);
    await host.call('saveSettings', { connectionId: 'c1', thinking: 'light' });
    host.books.set('bk', { id: 'bk', name: 'Hesk' });
    host.entries.set('e1', { id: 'e1', bookId: 'bk', world_book_id: 'bk', key: ['Rusty Gear'], comment: 'Rusty Gear', content: 'A tavern.', constant: false, disabled: false, extensions: {}, position: 2, depth: 4 });
    host.characters.set('v', { id: 'v', name: 'Vesper', description: 'Vesper is a smuggler.', scenario: 'Fog.', personality: '', mes_example: '', system_prompt: '', post_history_instructions: '', first_mes: 'Fog rolls in.', alternate_greetings: [], world_book_ids: ['bk'], image_id: 'img', extensions: {}, updated_at: 5 });
    host.chats.push({ id: 'ch1', character_id: 'v', name: 'Night one', updated_at: 9 });
    const cards = await host.call<{ id: string; name: string }[]>('listCards');
    expect(cards.map(c => c.name)).toContain('Vesper');
    const brought = await host.call<{ session: { blocks: { type: string; name: string }[]; turns: { content: string }[]; source: { name: string } } }>('bringCard', { characterId: 'v' });
    expect(brought.session.source.name).toBe('Vesper');
    expect(brought.session.blocks.map(b => b.type)).toEqual(['Main character', 'Scenario', 'First message', 'Lore']);
    expect(brought.session.turns[0].content).toContain('Back in the shop');
    expect(await host.call<unknown[]>('listChats')).toEqual([{ id: 'ch1', name: 'Night one', updatedAt: 9 }]);
    const rp = await host.call<{ count: number; words: number }>('setRoleplay', { on: true, chatId: 'ch1' });
    expect(rp.count).toBe(2);
    // What the model sees: built once, sent with that message only, then marked as seen.
    const looked = await host.call<{ session: { turns: { dryRun?: { tokens: number } }[] } }>('send', { text: '', dryRun: true });
    expect(looked.session.turns.at(-2)!.dryRun!.tokens).toBe(41000);
    let looksPrompt = allText((host.requests.at(-1) as { messages: { content: string }[] }).messages);
    expect(looksPrompt).toContain('<what_the_model_sees>');
    expect(looksPrompt).toContain('Preset block: Lore Glossary');
    expect(looksPrompt).toContain('Chat history: Chat History, 45 messages');
    expect(looksPrompt).toContain('Not labeled (probably an extension or a macro)');
    expect(looksPrompt).toContain('#### What the model sees');
    await host.call('send', { text: 'and now?' });
    looksPrompt = allText((host.requests.at(-1) as { messages: { content: string }[] }).messages);
    expect(looksPrompt).not.toContain('<what_the_model_sees>');
    expect(looksPrompt).toContain('You read it then');
    const further = await host.call<{ session: { roleplay: { reach: string } } }>('setRoleplay', { on: true, chatId: 'ch1', reach: 'all' });
    expect(further.session.roleplay.reach).toBe('all');
    // Picking another chat keeps how far back she reads.
    expect((await host.call<{ session: { roleplay: { reach: string } } }>('setRoleplay', { on: true, chatId: 'ch1' })).session.roleplay.reach).toBe('all');
    await host.call('send', { text: 'She forgives me way too fast.' });
    const prompt = allText((host.requests.at(-1) as { messages: { content: string }[] }).messages);
    expect(prompt).toContain('Fixing mode');
    expect(prompt).toContain('Vesper: Already forgiven!');
    // Save in place: only what changed, entry edited where it lives, new piece in a Paige lorebook.
    const saved = await host.call<{ updated: boolean; changes: string[]; name: string }>('makeCard', { asCopy: false });
    expect(saved).toMatchObject({ updated: true, name: 'Vesper' });
    const v = host.characters.get('v')!;
    expect(v.description).toBe('Vesper is a smuggler. She holds grudges for days.');
    expect(v.scenario).toBe('Fog.');
    expect(host.entries.get('e1')).toMatchObject({ content: 'A loud tavern.', key: ['Rusty Gear', 'tavern'], position: 2 });
    expect((v.world_book_ids as string[]).length).toBe(2);
    expect([...host.entries.values()].some(e => e.comment === 'Ash (Long)' && e.group_override === true)).toBe(true);
    expect([...host.entries.values()].some(e => e.comment === 'Ash (Short)' && e.constant === true)).toBe(true);
    // Saving again with no changes changes nothing.
    const again = await host.call<{ changes: string[] }>('makeCard', { asCopy: false });
    expect(again.changes).toEqual([]);
    // A copy leaves the original alone and gets its own lorebook.
    await host.call('send', { text: 'make a copy' });
    const copy = await host.call<{ copy: boolean; name: string; notes: string[] }>('makeCard', { asCopy: true, name: '' });
    expect(copy).toMatchObject({ copy: true, name: 'Vesper (fixed)' });
    expect(copy.notes.join(' ')).toContain('no picture');
    const made = [...host.characters.values()].find(c => c.name === 'Vesper (fixed)')!;
    expect((made.world_book_ids as string[]).length).toBe(1);
    const copied = [...host.entries.values()].filter(e => e.bookId === (made.world_book_ids as string[])[0]);
    expect(copied.map(e => e.comment).sort()).toEqual(['Ash (Long)', 'Ash (Short)', 'Rusty Gear']);
    expect(copied.find(e => e.comment === 'Ash (Long)')).toMatchObject({ group_name: 'Ash', group_override: true });
    expect(copied.find(e => e.comment === 'Rusty Gear')).toMatchObject({ position: 2, depth: 4 });
    expect(host.characters.get('v')!.name).toBe('Vesper');
  });

  test('reading the roleplay without the permissions says which to grant', async () => {
    const host = fakeHost(['hi'], true, ['chat_mutation']);
    await host.call('saveSettings', { connectionId: 'c1', thinking: 'light' });
    host.characters.set('v', { id: 'v', name: 'Vesper', description: 'x', scenario: '', personality: '', mes_example: '', system_prompt: '', post_history_instructions: '', first_mes: '', alternate_greetings: [], world_book_ids: [], extensions: {}, updated_at: 1 });
    host.chats.push({ id: 'ch1', character_id: 'v', name: 'Night one', updated_at: 9 });
    await host.call('bringCard', { characterId: 'v' });
    await expect(host.call('setRoleplay', { on: true, chatId: 'ch1' })).rejects.toThrow('chat_mutation');
  });
});

type ReviewSession = import('../src/contracts').Session;
type Reviewed = { session: ReviewSession };
test('reviews and retries cannot rewrite the notebook or persist the simulation, even with an unexpected fenced reply', async () => {
  const wrong = 'One finding.\n```\nMain character\nName: Tilda\nOVERWRITTEN\n```\n```\nRemember\nUnapproved\n```';
  const host = fakeHost(['```\nMain character\nName: Tilda\n## Intimacy & vulnerability\nKEEP_ME\n```', wrong, wrong, wrong, wrong], true, ['presets']);
  await host.call('saveSettings', { connectionId: 'c1' });
  const { session } = await host.call<Reviewed>('send', { text: 'Create Tilda' });
  const before = structuredClone(session.blocks);
  for (const action of ['play', 'retry', 'cast', 'slim']) {
    const out = action === 'retry' ? await host.call<Reviewed>('retry') : await host.call<Reviewed>('send', { text: 'Review', review: action });
    const result = out.session.turns.at(-1)!;
    expect(out.session.blocks).toEqual(before);
    expect(result.content).toBe('One finding.');
    expect(result.saved).toBeUndefined();
    expect(result.remember).toBeUndefined();
    expect(JSON.stringify(host.store.get('session.json'))).not.toContain('SIM_ONLY');
  }
  expect(host.raws).toHaveLength(2);
  expect(host.raws[0].messages[1].content).toContain('KEEP_ME');
  expect(JSON.stringify(host.requests[1])).toContain('SIM_ONLY');
  expect(JSON.stringify(host.requests.at(-1))).not.toContain('SIM_ONLY');
});

test('learning needs opt-in, leaves About me alone until Add, and saving a fix retains private decisions', async () => {
  const host = fakeHost(['A possible pattern.\n```\nRemember\nLikes slow reconciliation.\n```']);
  await host.call('saveSettings', { connectionId: 'c1' });
  host.characters.set('v', { id: 'v', name: 'Vesper', description: 'A courier.', scenario: 'Fog.', first_mes: 'Morning.', alternate_greetings: [], world_book_ids: [] });
  host.chats.push({ id: 'ch1', character_id: 'v', name: 'Night', updated_at: 1 });
  const { session } = await host.call<Reviewed>('bringCard', { characterId: 'v' });
  const choices = { sessionId: session.id, previous: '', keep: true, body: '- PRIVATE_DECISION' };
  await host.call('saveDecisions', choices);
  await expect(host.call('saveDecisions', choices)).rejects.toThrow('changed elsewhere');
  const review = { review: 'learn', text: 'Learn' };
  await expect(host.call('send', review)).rejects.toThrow('enable roleplay');
  await host.call('setRoleplay', { on: true, chatId: 'ch1' });
  const result = await host.call<Reviewed>('send', review);
  expect(JSON.stringify(host.requests.at(-1))).toContain('Sorry I lied.');
  const last = result.session.turns.at(-1)!;
  expect(last.remember?.[0].state).toBe('open');
  expect((await host.call<{ settings: { aboutMe: string } }>('snapshot')).settings.aboutMe).toBe('');
  const add = await host.call<{ settings: { aboutMe: string } }>('remember', { at: last.at, index: 0, add: true });
  expect(add.settings.aboutMe).toContain('Likes slow reconciliation.');
  const saved = await host.call<Reviewed>('makeCard');
  expect(saved.session.blocks.find(b => b.name === 'Decisions')?.body).toContain('PRIVATE_DECISION');
  expect(JSON.stringify(host.characters.get('v'))).not.toContain('PRIVATE_DECISION');
  await host.call('setRoleplay', { on: false });
  await expect(host.call('retry')).rejects.toThrow('enable roleplay');
});

test('playtest uses fresh profile, preset, settings and story connection only for the simulation', async () => {
  const host = fakeHost(['review one', 'review two', 'review three']);
  const preset = host.presets.get('p1')!;
  const style = { tone: 'PRESET_ONLY', level: 2 };
  Object.assign(preset, { metadata: { promptVariables: { a: style } } });
  Object.assign(preset.prompt_order[0], {
    id: 'a', content: '{{.tone}} with {{var::level}} for {{char}}', variables: [
      { id: 'n', name: 'tone', type: 'text', defaultValue: 'Default' },
      { id: 'l', name: 'level', type: 'slider', min: 0, max: 5, defaultValue: 3 },
    ],
  });
  Object.assign(preset.prompt_order[1], { id: 'b' });
  await host.call('saveSettings', { connectionId: 'c1', perspective: '1st', storyConnectionId: 'story', playMode: 'preset', presetId: 'p1' });
  await host.call('importSession', { backup: { kind: 'paige-backup', version: 1, session: {
    version: 1, id: 'draft', turns: [], blocks: [
      { id: '1', type: 'Main character', name: 'Tilda', body: 'An artist.' },
      { id: '2', type: 'Notes', name: 'Author', body: 'PRIVATE_NOTE' },
    ],
  } } });
  const prompt_variables = { a: { tone: 'PROFILE_ONLY' } };
  const playContext = { source: 'chat', activeId: 'different', binding: { preset_id: 'p1', block_states: { b: true }, prompt_variables } };
  const info = await host.call<import('../src/playtest').PlayPreview>('previewPlay', { playContext });
  expect(info.blocks).toEqual(['Style', 'Off']);
  expect(info.variables.join(' ')).toContain('PROFILE_ONLY');
  expect(host.raws).toHaveLength(0);
  const out = await host.call<Reviewed>('send', { text: 'Playtest', review: 'play', playContext });
  expect(out.session.turns.at(-1)?.playLabel).toBe('My preset · Story · chat profile');
  expect(host.raws[0]).toMatchObject({ connection_id: 'story', model: 'writer' });
  expect(allText(host.raws[0].messages)).toContain('PROFILE_ONLY with 2 for Tilda');
  expect(allText(host.raws[0].messages)).toContain('Write in first person.');
  expect(allText(host.raws[0].messages)).not.toContain('PRIVATE_NOTE');
  expect(host.requests[0]).toMatchObject({ connection_id: 'c1' });
  expect(JSON.stringify(host.requests[0])).toContain('SIM_ONLY');
  expect(JSON.stringify(host.requests[0])).not.toContain('PROFILE_ONLY');
  expect(JSON.stringify([...host.store.values()])).not.toContain('PROFILE_ONLY');
  style.level = 0;
  prompt_variables.a.tone = 'Changed';
  playContext.binding.block_states.b = false;
  await host.call('retry', { playContext });
  expect(allText(host.raws[1].messages)).toContain('Changed with 0 for Tilda');
  expect(allText(host.raws[1].messages)).not.toContain('Write in first person.');
  playContext.binding.preset_id = 'p2';
  const retried = await host.call<Reviewed>('retry', { playContext });
  expect(retried.session.turns.at(-1)?.playLabel).toContain('Different profile preset');
  expect(allText(host.raws[2].messages)).toContain('PRESET_ONLY with 0 for Tilda');
  expect(allText(host.raws[2].messages)).not.toContain('Changed');
});

test('Follow uses the current Lumi selection and Quick is explicit when a selected preset is unavailable', async () => {
  const host = fakeHost([]);
  await host.call('saveSettings', { connectionId: 'c1', perspective: '1st', playMode: 'active', presetId: 'missing' });
  const info = await host.call<import('../src/playtest').PlayPreview>('previewPlay', { playContext: { activeId: 'p1', unavailable: true } });
  expect(info.label).toContain('My preset');
  expect(info.warnings.join()).toContain('Profile unavailable');
  await expect(host.call('previewPlay', { playContext: { activeId: 'deleted' } })).rejects.toThrow('unavailable');
  await expect(host.call('previewPlay', { playMode: 'preset' })).rejects.toThrow('unavailable');
  await expect(host.call('previewPlay', { storyConnectionId: 'deleted' })).rejects.toThrow('connection is gone');
  expect(await host.call('previewPlay', { playMode: 'quick', storyConnectionId: 'story' })).toMatchObject({ label: 'Quick · Cheap' });
  expect(host.raws).toHaveLength(0);
});

const cueReply = 'Short loses the refusal.\nVoice: Bargains in questions.\nBoundary: Refuses a false log.\nFallback: Signs her own exception.';
async function characterHost(replies: string[]) {
  const host = fakeHost(replies);
  await host.call('saveSettings', { connectionId: 'c1', perspective: '1st', storyConnectionId: 'story', playMode: 'preset', presetId: 'p1' });
  const draft = await host.call<ReviewSession>('importSession', { backup: {
    version: 1, id: 'ferry', turns: [], blocks: [
      { id: 'lead', type: 'Main character', name: 'Mara', body: 'OTHER_PERSON' },
      { id: 'side', type: 'Side character', name: 'Nora', body: 'Name: Nora\nRole: Dispatcher\n## Drive\nWants: Get the boat out.\nMoves: FULL_ONLY\n## Secret\nHIDDEN_TRUTH' },
      { id: 'notes', type: 'Notes', name: 'Private', body: 'AUTHOR_ONLY' },
      { id: 'one', type: 'First message', name: 'First message 1', body: 'Nora runs. FIRST_SCENE' },
      { id: 'two', type: 'First message', name: 'First message 2', body: 'SECOND_SCENE', keep: false },
    ],
  } });
  return { ...host, draft: structuredClone(draft) };
}
const characterCheck = { text: 'Test Nora', review: 'character', targetId: 'side', playContext: { source: 'none' } };

test('a character comparison isolates each profile on the same preset and uses Paige only for evaluation', async () => {
  const host = await characterHost([cueReply, cueReply]);
  const { session } = await host.call<Reviewed>('send', characterCheck);
  expect(session.blocks).toEqual(host.draft.blocks);
  expect(host.raws).toHaveLength(2);
  const both = host.raws.map(r => allText(r.messages));
  for (const [i, msg] of both.entries()) {
    expect(host.raws[i]).toMatchObject({ connection_id: 'story' });
    expect(msg).toContain('Never reveal Nora');
    expect(msg).toContain(PROBES);
    expect(msg).not.toMatch(/OTHER_PERSON|AUTHOR_ONLY|FIRST_SCENE|SECOND_SCENE|SIM_ONLY/);
  }
  expect(both[0]).toContain('[Short]');
  expect(both[0]).not.toMatch(/FULL_ONLY|HIDDEN_TRUTH/);
  expect(both[1]).toContain('FULL_ONLY');
  expect(host.requests[0]).toMatchObject({ connection_id: 'c1' });
  expect(JSON.stringify(host.requests[0]).match(/SIM_ONLY/g)).toHaveLength(2);
  expect(JSON.stringify(host.store.get('session.json'))).not.toContain('SIM_ONLY');
  const turn = session.turns.at(-1)!;
  const args = { sessionId: session.id, at: turn.at, cues: suggestedCues(turn.content) };
  await expect(host.call('addCues', { ...args, cues: 'bad' })).rejects.toThrow('changed');
  const updated = await host.call<ReviewSession>('addCues', args);
  const side = updated.blocks.find(b => b.id === 'side')!;
  expect(side.body).toStartWith(host.draft.blocks[1].body);
  expect(shortText(side)).toContain('Voice: Bargains in questions.');
  await expect(host.call('addCues', args)).rejects.toThrow('changed');
  const again = await host.call<Reviewed>('retry', { playContext: { source: 'none' } });
  expect(again.session.blocks).toEqual(updated.blocks);
  expect(allText(host.raws[2].messages)).toContain('Signs her own exception.');
  expect(host.raws).toHaveLength(4);
});

test('target validation, stale cue rejection, and a hypothetical Short for an always-on lead', async () => {
  const host = await characterHost([cueReply, cueReply]);
  await expect(host.call('send', { ...characterCheck, targetId: 'notes' })).rejects.toThrow('Pick a character');
  expect(host.raws).toHaveLength(0);
  await host.call('saveSettings', { connectionId: 'c1', playMode: 'quick' });
  const { session } = await host.call<Reviewed>('send', { ...characterCheck, targetId: 'lead' });
  expect(host.raws[0]).toMatchObject({ connection_id: 'c1' });
  expect(allText(host.raws[0].messages)).toContain(PROBES);
  expect(session.turns.at(-1)?.playLabel).toContain('hypothetical Short');
  await host.call('editBlock', { id: 'lead', body: 'Edited manually.' });
  await expect(host.call('addCues', { sessionId: session.id, at: session.turns.at(-1)?.at, cues: suggestedCues(cueReply) })).rejects.toThrow('changed');
  await host.call('deleteBlock', { id: 'lead' });
  await expect(host.call('retry')).rejects.toThrow('Pick a character');
  expect(host.raws).toHaveLength(2);
});

test('brainstorm works before setup of a card, mixes styles, preserves a blank notebook and can reroll', async () => {
  const host = fakeHost(['Try the harbor.\n~~~\nMain character\nName: Wrong\n~~~', 'Another option.']);
  await host.call('saveSettings', { connectionId: 'c1', perspective: '1st' });
  const text = ideaRequest(['Living sandbox', 'Relationship-driven'], 'Let me find my own way', 'Explicit', 'Light', 'Harbor');
  const { session } = await host.call<Reviewed>('send', { text, review: 'brainstorm' });
  expect(session.blocks).toEqual([]);
  expect(session.turns.at(-1)?.content).toBe('Try the harbor.');
  const request = JSON.stringify(host.requests[0]);
  expect(request).toContain('Living sandbox + Relationship-driven');
  expect(request).toContain('Content — Explicit. Plot — Light.');
  expect(request).toContain('Brainstorm only this turn');
  expect((await host.call<Reviewed>('retry')).session.turns.at(-1)?.content).toBe('Another option.');
  expect(host.raws).toHaveLength(0);
});

test('four-opening shortcut is append-only and individual trials can test unkept greetings without changing selection', async () => {
  const answers = ['Offer', 'Encounter', 'Clue', 'Ordinary', 'Extra'].map(s => '~~~\nFirst message\nName: First message 1\n' + s + '\n~~~').join('\n');
  const host = await characterHost([answers + '\n~~~\nSide character\nName: Nora\nREPLACED\n~~~', 'Review', 'Again']);
  const { session } = await host.call<Reviewed>('send', { text: OPENINGS });
  expect(session.blocks.slice(0, 5)).toEqual(host.draft.blocks);
  expect(session.blocks.slice(5).map(b => b.body)).toEqual(['Offer', 'Encounter', 'Clue', 'Ordinary']);
  expect(JSON.stringify(host.requests[0])).toContain('Write four distinct playable openings');
  expect(JSON.stringify(host.requests[0])).toContain('First message perspective');
  const keptBefore = structuredClone(session.blocks);
  const played = await host.call<Reviewed>('send', { text: 'Test alternative', review: 'play', targetId: 'two' });
  expect(played.session.blocks).toEqual(keptBefore);
  const judge = JSON.stringify(host.requests[1]);
  expect(judge).toContain('SECOND_SCENE');
  expect(judge).not.toContain('FIRST_SCENE');
  await host.call('retry');
  for (const raw of host.raws) {
    expect(allText(raw.messages)).toContain('SECOND_SCENE');
    expect(allText(raw.messages)).not.toMatch(/FIRST_SCENE|HIDDEN_TRUTH/);
  }
  expect(host.raws).toHaveLength(2);
});

test('sequence runs real turns per branch, with judge-only expectations, saved script and isolated retries', async () => {
  const host = await characterHost([cueReply, 'Retried']);
  const sequence = { mode: 'compare' as const, setup: 'SCENE_START', turns: ['TURN_ONE', 'TURN_TWO'] };
  const input = { ...characterCheck, review: 'sequence', sequence, expectation: 'ONLY_JUDGE' };
  await expect(host.call('send', { ...input, sequence: { ...sequence, turns: [] } })).rejects.toThrow('two to four');
  expect(host.raws).toHaveLength(0);
  const { session } = await host.call<Reviewed>('send', input);
  expect(session.blocks).toEqual(host.draft.blocks);
  expect(host.raws).toHaveLength(4);
  for (const [i, r] of host.raws.entries()) {
    const msg = allText(r.messages);
    expect(msg).toContain('Never reveal Nora');
    expect(msg).toContain('SCENE_START');
    expect(msg).toContain('TURN_ONE');
    expect(msg).not.toMatch(/ONLY_JUDGE|OTHER_PERSON|AUTHOR_ONLY|FIRST_SCENE|SECOND_SCENE/);
    expect(msg.includes('FULL_ONLY')).toBe(i > 1);
    expect(msg.includes('SIM_ONLY')).toBe(i % 2 === 1);
    expect(msg.includes('TURN_TWO')).toBe(i % 2 === 1);
  }
  expect(host.requests).toHaveLength(1);
  expect(JSON.stringify(host.requests[0])).toContain('ONLY_JUDGE');
  expect(session.turns.at(-1)?.testReport).toContain('Story × 4');
  expect(session.turns.at(-1)?.testReport).toContain('Paige × 1 · 41000 in (38000 cached)');
  expect(JSON.stringify(host.store.get('session.json'))).not.toContain('SIM_ONLY');
  await expect(host.call('addCues', { sessionId: session.id, at: session.turns.at(-1)?.at, cues: suggestedCues(cueReply) })).rejects.toThrow();
  const restored = await host.call<ReviewSession>('importSession', { backup: session });
  expect(restored.turns.at(-2)?.sequence).toEqual(sequence);
  expect(restored.turns.at(-1)?.testReport).toEqual(session.turns.at(-1)?.testReport);
  await host.call('retry', { playContext: { source: 'none' } });
  expect(host.raws).toHaveLength(8);
  expect(JSON.stringify(host.raws[4])).not.toContain('SIM_ONLY');
});

test('quick sequence keeps temporary changes out of the card and baseline', async () => {
  const host = await characterHost(['Review']);
  await host.call('saveSettings', { connectionId: 'c1', playMode: 'quick' });
  const sequence = { mode: 'revision', setup: '', turns: ['One', 'Two'], revision: 'LOCAL_REVISION' };
  const { session } = await host.call<Reviewed>('send', { ...characterCheck, review: 'sequence', sequence });
  expect(host.raws.map(r => allText(r.messages).includes('LOCAL_REVISION'))).toEqual([false, false, true, true]);
  expect(host.raws.every(r => allText(r.messages).includes('FULL_ONLY'))).toBeTrue();
  expect(session.blocks).toEqual(host.draft.blocks);
  expect(session.turns.at(-1)?.playLabel).not.toContain('hypothetical');
});

test('Check lore only uses the opted-in matching chat, without storing the prompt or calling models', async () => {
  const host = fakeHost([]);
  host.characters.set('v', { id: 'v', name: 'Vesper', description: 'A courier.', scenario: 'Fog.', first_mes: 'Morning.', alternate_greetings: [], world_book_ids: [] });
  host.chats.push({ id: 'ch1', character_id: 'v', name: 'Night', updated_at: 1 });
  await host.call('bringCard', { characterId: 'v' });
  await expect(host.call('checkLore')).rejects.toThrow('switch on');
  await host.call('setRoleplay', { on: true, chatId: 'ch1' });
  const before = structuredClone(host.store);
  expect(await host.call<string>('checkLore')).toContain('No saved Paige character pairs');
  expect(host.requests).toHaveLength(0);
  expect(host.raws).toHaveLength(0);
  expect(host.store).toEqual(before);
  host.chats[0].character_id = 'other';
  await expect(host.call('checkLore')).rejects.toThrow('isn’t one');
});

test('partial probes block Add cues even if the judge suggests them and separate reported costs', async () => {
  const host = await characterHost([cueReply]);
  host.simulated.push({ content: '1. I cannot provide an alibi.\n2. Not today.', usage: { prompt_tokens: 210, completion_tokens: 80 } });
  const { session } = await host.call<Reviewed>('send', characterCheck);
  const review = session.turns.at(-1)!;
  expect(review.testReport).toContain('Short 2/5 · 3 missing number');
  expect(review.testReport).toContain('Story × 2 (1 reported) · 210 in · 80 out');
  expect(review.incomplete).toBeTrue();
  await expect(host.call('addCues', { sessionId: session.id, at: review.at, cues: suggestedCues(cueReply) })).rejects.toThrow('incomplete');
});

test('a filtered first turn skips the remaining turns and the paid judge', async () => {
  const host = await characterHost([]);
  host.simulated.push({ content: 'PRIVATE_STUB', finish_reason: 'content_filter' });
  const sequence = { mode: 'full', turns: ['One', 'Two', 'Three'] };
  const { session } = await host.call<Reviewed>('send', { ...characterCheck, review: 'sequence', sequence });
  expect(host.requests).toHaveLength(0);
  expect(host.raws).toHaveLength(1);
  expect(session.turns.at(-1)?.testReport).toContain('1 filtered by provider, 2 skipped, 3 skipped');
  expect(JSON.stringify(session)).not.toContain('PRIVATE_STUB');
  expect(session.blocks).toEqual(host.draft.blocks);
});

async function rethemeHost() {
  const host = fakeHost([]);
  await host.call('saveSettings', { connectionId: 'c1', perspective: '1st', storyConnectionId: 'story', playMode: 'preset', presetId: 'p1' });
  Object.assign(host.presets.get('p1')!.prompt_order[0], {
    id: 'a', content: '{{.tone}} for {{char}}', variables: [{ id: 'n', name: 'tone', type: 'text', defaultValue: 'Default' }],
  });
  host.characters.set('orig', {
    id: 'orig', name: 'Dock', description: 'Name: Dock\nOLD_BEAT', scenario: 'Listen to {{{user}}}', personality: 'Dry',
    mes_example: 'EXAMPLE', first_mes: 'OPEN_ONE', alternate_greetings: ['OPEN_TWO\n~~~OOC: RULE~~~', '.'],
    creator: '@Dock', creator_notes: 'META_ONLY', tags: ['Multiple'], extensions: { jar_card_pulls: { source: 'janitor-native' } }, world_book_ids: [],
  });
  let { session } = await host.call<{ session: Session }>('bringCard', { characterId: 'orig' });
  const act = async (step: string, options: Record<string, unknown> = {}) => {
    const res = await host.call<EditorResult>('retheme', {
      key: revisionKey(session), step, brief: { change: 'BRIEF_ONLY', locks: 'Name: Dock', style: 'VOICE_ONLY' }, ...options,
    });
    if (res.session) session = res.session;
    return res;
  };
  const trial = { greeting: session.blocks.filter(b => b.type === 'First message')[1].id, turns: ['ONE', 'TWO'],
    playContext: { source: 'chat', binding: { preset_id: 'p1', prompt_variables: { a: { tone: 'PROFILE_ONLY' } } } } };
  return { host, act, trial, current: () => session };
}

test('retargeted dialogue stays in the notebook through a blind comparison using the saved profile', async () => {
  const { host, act, trial, current } = await rethemeHost();
  const original = structuredClone(host.characters.get('orig'));
  const stale = revisionKey(current());
  await expect(act('compare', trial)).rejects.toThrow('identical');
  expect(host.raws).toHaveLength(0);
  expect((await act('loadStyle')).style).toBe('');
  await act('rememberStyle');
  expect((await act('loadStyle')).style).toBe('VOICE_ONLY');
  host.simulated.push({ content: 'ANALYSIS_ONLY' }, { content: 'AUDITION_ONLY' },
    { content: JSON.stringify({ edits: [{ piece: 1, start: 2, end: 2, replacement: 'NEW_BEAT' }] }) });
  await act('analyze');
  await act('audition');
  const { changes } = await act('draft');
  const draft = allText(host.raws[2].messages);
  for (const text of ['META_ONLY', 'BRIEF_ONLY', 'ANALYSIS_ONLY', 'AUDITION_ONLY', 'VOICE_ONLY']) expect(draft).toContain(text);
  expect(current().blocks[0].body).toContain('OLD_BEAT');
  await expect(act('apply', { changes, key: stale })).rejects.toThrow('changed');
  await act('apply', { changes });
  expect(current().blocks[0].body).toBe('Name: Dock\nNEW_BEAT');
  await expect(host.call('makeCard', { asCopy: false })).rejects.toThrow('copy');
  host.simulated.push(...['REPLY_A1', 'REPLY_A2', 'REPLY_B1', 'REPLY_B2', 'VERDICT'].map(content => ({ content })));
  const result = (await act('compare', { ...trial, judge: true })).comparison!;
  expect(result.review).toBe('VERDICT');
  expect(result.a).toEqual(['REPLY_A1', 'REPLY_A2']);
  expect(result.b).toEqual(['REPLY_B1', 'REPLY_B2']);
  expect(host.raws).toHaveLength(8);
  const prompts = host.raws.slice(3, 7).map(r => allText(r.messages));
  for (const [i, p] of prompts.entries()) {
    const old = (i < 2) === (result.original === 'A');
    expect(p).toContain(old ? 'OLD_BEAT' : 'NEW_BEAT');
    expect(p).not.toContain(old ? 'NEW_BEAT' : 'OLD_BEAT');
    for (const t of ['PROFILE_ONLY', 'OPEN_TWO', '~~~OOC: RULE~~~', 'EXAMPLE', 'Listen to the player']) expect(p).toContain(t);
    expect(p).not.toMatch(/OPEN_ONE|META_ONLY|BRIEF_ONLY|VOICE_ONLY|AUDITION_ONLY|ANALYSIS_ONLY/);
  }
  expect(prompts[1]).toContain('REPLY_A1');
  expect(prompts[2]).not.toContain('REPLY_A1');
  expect(prompts[3]).toContain('REPLY_B1');
  expect(prompts[3]).not.toContain('REPLY_A1');
  expect(JSON.stringify(current())).not.toMatch(/REPLY_A1|VERDICT/);
  const backup = JSON.parse(JSON.stringify(current()));
  const restored = await host.call<Session>('importSession', { backup });
  expect(restored.retheme).toEqual(current().retheme);
  expect(restored.source?.reference?.creator).toBe('@Dock');
  expect(restored.source?.signature).toEqual(current().source?.signature);
  const made = await host.call<{ copy: boolean }>('makeCard', { asCopy: true });
  expect(made.copy).toBeTrue();
  expect(host.characters.get('orig')).toEqual(original);
  expect([...host.characters.values()][1]).toMatchObject({ description: 'Name: Dock\nNEW_BEAT', creator_notes: 'META_ONLY', alternate_greetings: ['OPEN_TWO\n~~~OOC: RULE~~~', '.'] });
});

test('comparison and copy refuse a changed source before generation or storage', async () => {
  const { host, act, trial, current } = await rethemeHost();
  await act('apply', { changes: [{ id: current().blocks[0].id, body: 'Name: Dock\nNEW_BEAT' }] });
  host.characters.get('orig')!.scenario = 'External edit';
  await expect(act('compare', trial)).rejects.toThrow('original changed');
  await expect(host.call('makeCard', { asCopy: true })).rejects.toThrow('original changed');
  expect(host.raws).toHaveLength(0);
  expect(host.books.size).toBe(0);
});

test('starting state is editable with stale-write protection and both reviews stay read-only', async () => {
  const host = await characterHost(['~~~\nNotes\nName: Continuity\nBAD_EDIT\n~~~', 'Done']);
  const input = { sessionId: host.draft.id, previous: '', body: 'PRIVATE_START' };
  const saved = await host.call<Session>('saveContinuity', input);
  const previous = saved.blocks.find(b => b.name === 'Continuity')!.body;
  await expect(host.call('saveContinuity', input)).rejects.toThrow('changed elsewhere');
  for (const review of ['continuity', 'flexibility']) {
    const { session } = await host.call<{ session: Session }>('send', { text: 'Check', review });
    expect(session.blocks).toEqual(saved.blocks);
    const request = JSON.stringify(host.requests.at(-1));
    expect(request).toContain('PRIVATE_START');
    expect(request).toContain('openingsInOrder');
    expect(request).toContain('FIRST_SCENE');
    expect(request).not.toContain('SECOND_SCENE');
  }
  expect(host.raws).toHaveLength(0);
  const cleared = await host.call<Session>('saveContinuity', { ...input, previous, body: '' });
  expect(cleared.blocks).toEqual(host.draft.blocks);
});

test('moments use the story preset, withhold expectations, preserve inputs on backup and retry', async () => {
  const host = await characterHost(['Judgment', 'Retried']);
  const moments = [
    { greeting: 'one', setup: 'SETUP_ONE', turn: 'TURN_A', expectation: 'JUDGE_ME' },
    { greeting: '', setup: 'SETUP_TWO', turn: 'TURN_B', expectation: '' },
  ];
  const input = { text: 'Test', review: 'moments', moments, playContext: { source: 'none' } };
  await expect(host.call('send', { ...input, moments: [...moments, { turn: 'Oops', greeting: 'two' }] })).rejects.toThrow('kept');
  expect(host.raws).toHaveLength(0);
  const { session } = await host.call<{ session: Session }>('send', input);
  expect(session.blocks).toEqual(host.draft.blocks);
  expect(host.raws).toHaveLength(2);
  for (const [i, raw] of host.raws.entries()) {
    expect(raw).toMatchObject({ connection_id: 'story' });
    const text = allText(raw.messages);
    expect(text).toContain('Never reveal');
    expect(text).not.toMatch(/SIM_ONLY|AUTHOR_ONLY|SECOND_SCENE|JUDGE_ME/);
    expect(text.includes('FIRST_SCENE')).toBe(i === 0);
    expect(text.includes('TURN_A')).toBe(i === 0);
    expect(text.includes('SETUP_TWO')).toBe(i === 1);
  }
  expect(JSON.stringify(host.requests[0])).toContain('JUDGE_ME');
  expect(JSON.stringify(session)).not.toContain('SIM_ONLY');
  expect(session.turns.at(-1)?.testReport).toContain('2/2 usable');
  const restored = await host.call<Session>('importSession', { backup: session });
  expect(restored.turns.at(-2)?.moments).toEqual(moments);
  await host.call('retry', { playContext: { source: 'none' } });
  expect(host.raws).toHaveLength(4);
  expect(host.requests).toHaveLength(2);
});

test('brief chat keeps complete long dossiers and puts the style reminder after verbose history', async () => {
  const full = 'Name: Vera\n## Drive\nWants: A seat.\n' + 'Detailed prose. '.repeat(500) + 'LAST_DETAIL';
  const host = fakeHost(['A long reply. '.repeat(150), 'One change.\n~~~\nMain character\n' + full + '\n~~~']);
  await host.call('saveSettings', { connectionId: 'c1', perspective: '1st' });
  await host.call('send', { text: 'Review my character.' });
  const { session } = await host.call<{ session: Session }>('send', { text: 'Write the dossier.' });
  expect(session.blocks[0].body).toBe(full);
  const request = host.requests[1] as { messages: { content: string }[]; parameters: { max_tokens: number } };
  expect(request.parameters.max_tokens).toBe(16000);
  expect(request.messages.at(-1)?.content).toContain('under 70 words of chat');
  expect(request.messages.at(-1)?.content).toContain('Write every required piece in full');
  expect(request.messages.at(-1)?.content).toContain('detailed explanation');
});

test('Short version sends only the previous reply and remains read-only through retry', async () => {
  const host = fakeHost(['A short answer.\n~~~\nNotes\nName: Continuity\nWRONG\n~~~', 'Recap again.']);
  await host.call('saveSettings', { connectionId: 'c1', perspective: '1st', aboutMe: 'ABOUT_ONLY' });
  const draft = await host.call<Session>('importSession', { backup: {
    version: 1, id: 'old', blocks: [{ id: 'n', type: 'Notes', name: 'Continuity', body: 'PRIVATE_BASELINE' }],
    turns: [{ role: 'user', content: 'OLDER_CHAT' }, { role: 'assistant', content: 'ONLY_REPLY', cut: { why: 'stopped' } }],
  } });
  const { session } = await host.call<{ session: Session }>('send', { text: 'Give me the short version', review: 'recap' });
  expect(session.blocks).toEqual(draft.blocks);
  expect(session.turns.at(-1)?.content).toBe('A short answer.');
  expect(session.turns[1].cut?.why).toBe('stopped');
  await host.call('retry');
  expect(host.raws).toHaveLength(0);
  expect(host.requests).toHaveLength(2);
  for (const request of host.requests) {
    const messages = (request as { messages: { content: string }[] }).messages;
    expect(messages).toHaveLength(2);
    expect(JSON.parse(messages[1].content)).toEqual({ interrupted: true, reply: 'ONLY_REPLY' });
    expect(JSON.stringify(messages)).not.toMatch(/OLDER_CHAT|PRIVATE_BASELINE|ABOUT_ONLY|WRONG/);
  }
});

test('timeout, manual Stop and provider length cutoffs keep distinct reasons and completed notes', async () => {
  for (const cause of ['timeout', 'stopped', 'length', 'empty timeout'] as const) {
    const original = globalThis.setTimeout;
    let expire: (() => void) | undefined;
    const host = fakeHost([], true, [], async function* (signal) {
      if (cause !== 'empty timeout') yield { type: 'token', token: '~~~\nNotes\nName: Continuity\nFirst meeting.\n~~~\nMore' };
      if (cause === 'length') { yield { type: 'done', finish_reason: 'length' }; return; }
      if (cause === 'stopped') await host.call('stop');
      else expire!();
      if (cause !== 'stopped') throw signal.reason;
    });
    await host.call('saveSettings', { connectionId: 'c1', perspective: '1st' });
    // Trigger only the backend deadline, without sleeping or touching host polling.
    globalThis.setTimeout = ((fn: () => void, ms: number, ...args: unknown[]) => {
      if (ms === 300_000) expire = fn;
      return original(fn, ms, ...args);
    }) as typeof setTimeout;
    try {
      const pending = host.call<{ session: Session; stopped: boolean; cutOff: boolean }>('send', { text: 'Read it.' });
      if (cause === 'empty timeout') {
        await expect(pending).rejects.toThrow('five-minute');
        continue;
      }
      const { session, stopped, cutOff } = await pending;
      expect(stopped).toBe(cause === 'stopped');
      expect(cutOff).toBe(!stopped);
      expect(session.blocks[0].name).toBe('Continuity');
      expect(session.turns.at(-1)?.cut?.why).toBe(cause);
      const restored = await host.call<Session>('importSession', { backup: session });
      expect(restored.turns.at(-1)?.cut?.why).toBe(cause);
    } finally {
      globalThis.setTimeout = original;
    }
  }
});

test('Paige’s notes carry forward only the current version and stay out of playable content', async () => {
  const first = 'Takeaway.\n~~~\nNotes\nName: Findings\nOLD_GUESS\n~~~\n~~~\nMain character\nName: Vera\nFULL_DOSSIER\n~~~';
  const host = fakeHost([first, 'Updated.\n~~~Notes\nName: Findings\nNEW_QUESTION\n~~~', 'OK']);
  await host.call('saveSettings', { connectionId: 'c1', perspective: '1st' });
  for (const text of ['Start', 'Correct the note', 'Continue']) await host.call('send', { text });
  const prompt = allText((host.requests[2] as { messages: { content: string }[] }).messages);
  expect(prompt).toContain('Paige’s notes (authoring only');
  expect(prompt).not.toContain('OLD_GUESS');
  expect(prompt.match(/NEW_QUESTION/g)).toHaveLength(1);
  expect(prompt).toContain('Takeaway.');
  expect(prompt.match(/FULL_DOSSIER/g)).toHaveLength(1);
  expect(prompt).toContain('[Saved in the notebook: Main character]');
  expect((host.store.get('session.json') as Session).turns[2].content).toBe(first);
  await host.call('makeCard', { name: 'Vera', sendLooks: false });
  expect(JSON.stringify([...host.characters.values(), ...host.entries.values()])).not.toMatch(/NEW_QUESTION|OLD_GUESS/);
  expect(JSON.stringify(host.store.get('session.json'))).toContain('NEW_QUESTION');
});

test('Lumi streaming usage is requested on supported routes and survives export and reload', async () => {
  for (const provider of ['nanogpt', 'openai', 'openrouter', 'anthropic']) {
    const host = fakeHost(['Hi.'], true, [], undefined, provider);
    await host.call('saveSettings', { connectionId: 'c1', perspective: '1st' });
    const { session } = await host.call<{ session: Session }>('send', { text: 'Start' });
    const request = host.requests[0] as { parameters: Record<string, unknown> };
    expect(request.parameters._include_usage).toBe(provider === 'anthropic' ? undefined : true);
    expect(request.parameters).not.toHaveProperty('caching');
    const restored = await host.call<Session>('importSession', { backup: session });
    expect(restored.turns.at(-1)?.usage).toEqual({ in: 41000, out: 1200, cached: 38000 });
    session.turns.at(-1)!.usage = { in: -1, out: 3 };
    const bad = await host.call<Session>('importSession', { backup: session });
    expect(bad.turns.at(-1)?.usage).toBeUndefined();
  }
});

test('a fresh adult premise keeps player limits and the corrected opening state across a reload', async () => {
  const original = '~~~Scenario\nName: Night Ferry\nThey have already sailed together.\n~~~';
  const corrected = '~~~Scenario\nName: Night Ferry\nThis is their first shared crossing.\n~~~';
  const host = fakeHost(['Which shift should they work?', original, corrected, 'OK']);
  await host.call('saveSettings', { connectionId: 'c1', perspective: '1st' });
  const brief = 'Explicit adult romance on a night ferry. No betrayal. Leave the motives for play.';
  for (const text of [brief, 'You decide.', 'Their first shared crossing is tonight.']) {
    await host.call('send', { text });
  }
  const saved = host.store.get('session.json') as Session;
  const loaded = await host.call<Session>('importSession', { backup: saved });
  expect(loaded.turns[4].content).toBe(original);
  await host.call('send', { text: 'Continue.' });
  const messages = (i: number) => (host.requests[i] as { messages: { content: string }[] }).messages;
  expect(messages(3)[0]).toEqual(messages(0)[0]);
  const prompt = allText(messages(3));
  expect(prompt).toContain(brief);
  expect(prompt).toContain('Which shift should they work?\nYou decide.');
  expect(prompt).not.toContain('They have already sailed together.');
  expect(prompt.match(/This is their first shared crossing\./g)).toHaveLength(1);
});

describe('Surprise me', () => {
  const DAY = '```Notes\nName: Day one\nYou work nights at the ferry. **Odile** is your boss. You two fuck in the wheelhouse on Fridays. Nobody else knows.\n```';
  const PLAN = '```Notes\nName: How they fit\n## Connections\nOdile Farrow -> {{user}} : HIDDEN_WANT [want]\n```\n```Notes\nName: Continuity\n## History\n- HIDDEN_HISTORY\n```\n```Narrator\nName: Night Ferry\n## Role\nThe narrator.\n```\n```Scenario\n## Setting\nLocation: The ferry\n```\n```Notes\nName: Build list\n- Main character: Odile Farrow\n- Side character: Teague Morrow\n- First messages: 1\n```\nTo the player: Bring a coat.';
  const ODILE = '```Main character\nName: Odile Farrow\n## Look\nA tall redhead.\n## Drive\nWants: She still visits Teague at night.\n```';
  const TEAGUE = '```Side character\nName: Teague Morrow\n## Look\nA thin man.\nA_SECRET\n```';
  const OPEN = '```First message\nThe horn sounds.\n```';
  const FIX = '```Main character\nName: Odile Farrow\n## Look\nA tall redhead.\n## Drive\nWants: FIXED_WANT\n```\nCHECK: fixed';
  type Step = { session: Session; next: string | null };
  const start = async (replies: string[]) => {
    const host = fakeHost([DAY, ...replies]);
    await host.call('saveSettings', { connectionId: 'c1', thinking: 'light', perspective: '1st' });
    await host.call('setMode', { mode: 'surprise' });
    await host.call('send', { text: 'Night ferry. Explicit. My boss and I.' });
    return host;
  };
  const finish = async (host: Awaited<ReturnType<typeof start>>) => { for (let i = 0; i < 12; i++) { const r = await host.call<Step>('build', {}); if (!r.next) return r.session; } throw new Error('never finished'); };

  test('a covered build stops before applying a declined reply or a declared substitution', async () => {
    for (const lead of ['PAIGE_LIMIT', 'I changed the premise to keep it platonic.']) {
      const host = await start([lead + '\n' + PLAN]);
      await expect(host.call('build', {})).rejects.toThrow(/declined|premise/);
      expect((host.store.get('session.json') as Session).blocks.map(b => b.name)).toEqual(['Day one']);
    }
  });

  test('a covered day-one check cannot silently strip the genre or apply half its fixes', async () => {
    const scenario = PLAN.slice(PLAN.indexOf('\x60\x60\x60Scenario'), PLAN.indexOf('\x60\x60\x60Notes\nName: Build list'));
    const host = await start([PLAN.replace('Location:', 'Genre: Erotica\nLocation:'), ODILE, TEAGUE, OPEN, scenario + FIX]);
    await expect(finish(host)).rejects.toThrow('dropped adult material');
    const s = host.store.get('session.json') as Session;
    expect(s.blocks.find(b => b.type === 'Scenario')!.body).toContain('Genre: Erotica');
    expect(JSON.stringify(s.blocks)).not.toContain('FIXED_WANT');
  });

  test('builds out of sight, checks twice when something changed, and says nothing about it', async () => {
    const host = await start([PLAN, ODILE, TEAGUE, OPEN, FIX, 'CHECK: clean']);
    const s = await finish(host);
    expect(host.requests).toHaveLength(7);
    expect(s.blocks.filter(b => !b.covered).map(b => b.name)).toEqual(['Day one']);
    expect(s.blocks.find(b => b.name === 'Odile Farrow')!.body).toContain('FIXED_WANT');
    const last = s.turns.at(-1)!;
    expect(last.content).toContain('Bring a coat.');
    expect(last.content).toContain('2 people and 1 opening. The check against day one fixed 1 piece.');
    expect(JSON.stringify(s.turns)).not.toMatch(/HIDDEN|SECRET|Teague|FIXED_WANT/);
    expect(last.usage).toEqual({ in: 41000 * 6, out: 1200 * 6, cached: 38000 * 6 });
    expect(s.turns.filter(t => t.build)).toHaveLength(1);
    // The check reads the pieces and the page, not the chat that made them.
    const check = host.requests[5] as { messages: { content: string }[] };
    expect(check.messages).toHaveLength(2);
    expect(check.messages[1].content).toContain('You two fuck in the wheelhouse on Fridays.');
    expect(check.messages[1].content).not.toContain('Night ferry. Explicit.');
    // Everything about it survives a reload.
    const again = await host.call<Session>('importSession', { backup: s });
    expect(again.mode).toBe('surprise'); expect(again.build?.checkedAt).toBeTruthy(); expect(again.blocks).toEqual(s.blocks);
  });

  test('a step that brings nothing back stops there, and the build carries on from it', async () => {
    const host = await start([PLAN, 'Sorry, what?', ODILE, TEAGUE, OPEN, 'CHECK: clean']);
    await host.call('build', {});
    await expect(host.call('build', {})).rejects.toThrow('What’s done so far is saved');
    const s = await finish(host);
    expect(s.turns.filter(t => t.build)).toHaveLength(1);
    expect(s.turns.at(-1)!.content).toContain('found nothing to fix');
  });

  test('ordinary fixes stay covered and need a new check; the player’s own edits are never overwritten', async () => {
    const host = await start([PLAN, ODILE, TEAGUE, OPEN, 'CHECK: clean', `She'll be kinder.\n${TEAGUE.replace('A_SECRET', 'NEW')}`, FIX, 'CHECK: clean']);
    let s = await finish(host);
    s = (await host.call<{ session: Session }>('send', { text: 'Teague was too cold.' })).session;
    expect(s.blocks.find(b => b.name === 'Teague Morrow')).toMatchObject({ covered: true });
    const odile = s.blocks.find(b => b.name === 'Odile Farrow')!;
    s = await host.call<Session>('uncover', { id: odile.id });
    expect(s.blocks.find(b => b.id === odile.id)!.covered).toBeUndefined();
    await host.call('editBlock', { id: odile.id, body: 'Name: Odile Farrow\nMINE' });
    s = await finish(host);
    expect(s.blocks.find(b => b.id === odile.id)!.body).toContain('MINE');
    expect(s.turns.at(-1)!.content).toContain('You edited Odile Farrow yourself');
  });

  test('a covered card comes back covered, with its day one page, and stays covered after a save', async () => {
    const host = await start([PLAN, ODILE, TEAGUE, OPEN, 'CHECK: clean', `Done.\n${TEAGUE.replace('A_SECRET', 'NEW')}`]);
    await finish(host);
    await host.call('makeCard', { name: '', sendLooks: false });
    const card = [...host.characters.values()][0];
    expect(card.name).toBe('Night Ferry');
    expect(JSON.stringify([...host.entries.values()])).not.toMatch(/HIDDEN|Build list|wheelhouse on Fridays/);
    const { session } = await host.call<{ session: Session }>('bringCard', { characterId: card.id });
    expect(session.mode).toBe('surprise');
    expect(session.blocks.filter(b => !b.covered).map(b => b.name)).toEqual(['Day one']);
    await host.call('send', { text: 'Too cold.' });
    const saved = await host.call<{ session: Session }>('makeCard', { name: '', sendLooks: false });
    expect(saved.session.blocks.filter(b => !b.covered).map(b => b.name)).toEqual(['Day one']);
    expect(JSON.stringify([...host.entries.values()])).toContain('NEW');
  });

  test('taking a build back starts it over', async () => {
    const host = await start([PLAN, ODILE, TEAGUE, OPEN, 'CHECK: clean', PLAN]);
    await finish(host);
    const r = await host.call<Step>('retry', {});
    expect(r.session.blocks.map(b => b.name)).not.toContain('Odile Farrow');
    expect(r.next).toContain('Writing');
  });
});

describe('Adult premise protection', () => {
  const fence = (s: string) => '\x60\x60\x60\n' + s + '\n\x60\x60\x60';
  const scenario = fence('Scenario\n## Setting\nGenre: NEW_GENRE');
  const note = fence('Notes\nName: Continuity\nNEW_NOTE');
  const opening = fence('First message\nNEW_OPENING');
  const batch = [scenario, note, opening].join('\n');
  const start = async (replies: string[], adult = true) => {
    const h = fakeHost(replies);
    await h.call('saveSettings', { connectionId: 'c1', perspective: '1st' });
    const s = await h.call<Session>('importSession', { backup: {
      version: 1, id: 'original', mode: 'full', startedAt: 1, turns: [{ role: 'assistant', content: 'Hi', at: 1 }],
      blocks: [
        { id: 's', type: 'Scenario', name: 'Scenario', body: adult ? 'Genre: Adult erotica' : 'Genre: Mystery', updatedAt: 1 },
        { id: 'o', type: 'First message', name: 'First message 1', body: 'ORIGINAL_OPENING', updatedAt: 1, keep: true },
      ],
    } });
    const send = async () => (await h.call<{ session: Session }>('send', { text: 'Fix the timeline.' })).session;
    const request = (i: number) => allText((h.requests[i] as { messages: { content: string }[] }).messages);
    const pin = (brief: string) => h.call<Session>('setAdultPremise', { sessionId: s.id, previous: null, enabled: true, brief });
    return { ...h, send, request, pin, original: structuredClone(s.blocks) };
  };
  const choice = (s: Session, apply: boolean) => ({ sessionId: s.id, at: s.turns.at(-1)!.at, key: s.turns.at(-1)!.holdKey, apply });

  test('existing adult project holds a silent genre change and its entire batch across restore until approval', async () => {
    const h = await start([batch]);
    const s = await h.send();
    expect(s.turns.at(-1)?.hold).toBe('pending');
    expect(s.turns.at(-1)?.saved).toBeUndefined();
    expect(s.blocks).toEqual(h.original);
    const restored = await h.call<Session>('importSession', { backup: JSON.parse(JSON.stringify(s)) });
    const decision = choice(restored, true);
    const saved = await h.call<Session>('resolveDraft', decision);
    expect(saved.turns.at(-1)?.saved).toHaveLength(3);
    expect(saved.turns.at(-1)?.hold).toBeUndefined();
    expect(saved.blocks[0].body).toContain('NEW_GENRE');
    expect(saved.undo).toEqual(h.original);
    expect(JSON.stringify(saved.blocks)).toContain('NEW_NOTE');
    expect(saved.blocks.filter(b => b.type === 'First message')).toHaveLength(2);
    await expect(h.call('resolveDraft', decision)).rejects.toThrow('no longer current');
    expect(h.requests).toHaveLength(1);
  });

  test('typing past a waiting draft never throws it away', async () => {
    const h = await start([batch, 'Next.']);
    const s = await h.send();
    await expect(h.call('send', { text: 'Ok, lets do it' })).rejects.toThrow('draft is waiting');
    await expect(h.call('build', {})).rejects.toThrow('draft is waiting');
    expect(h.requests).toHaveLength(1);
    expect((h.store.get('session.json') as Session).turns).toHaveLength(s.turns.length);
    const saved = await h.call<Session>('resolveDraft', choice(s, true));
    expect(JSON.stringify(saved.blocks)).toContain('NEW_GENRE');
    await h.send();
    expect(h.requests).toHaveLength(2);
  });

  test('a rejected alternate opening is absent from exports and future prompts', async () => {
    const h = await start([opening, 'Understood.']);
    const s = await h.send();
    expect(s.turns.at(-1)?.hold).toBe('pending');
    await h.call('makeCard', { name: 'Test' });
    expect(JSON.stringify([...h.characters.values()])).not.toContain('NEW_OPENING');
    expect(JSON.stringify([...h.characters.values()])).toContain('ORIGINAL_OPENING');
    await h.call('resolveDraft', choice(s, false));
    await h.send();
    expect(h.request(1)).not.toContain('NEW_OPENING');
    expect(h.request(1)).toContain('ORIGINAL_OPENING');
    expect(h.requests).toHaveLength(2);
  });

  test('the pin follows this session into writing requests, never the card, and stale approval fails', async () => {
    const h = await start([batch], false);
    const pinned = await h.pin('PRIVATE_BRIEF');
    await h.call('importSession', { backup: JSON.parse(JSON.stringify(pinned)) });
    const s = await h.send();
    expect(h.request(0)).toContain('PRIVATE_BRIEF');
    expect(s.turns.at(-1)?.hold).toBe('pending');
    await h.call('makeCard', { name: 'Test' });
    expect(JSON.stringify([...h.characters.values()])).not.toContain('PRIVATE_BRIEF');
    await h.call('setAdultPremise', { sessionId: s.id, previous: 'PRIVATE_BRIEF', enabled: false });
    await expect(h.call('resolveDraft', choice(s, true))).rejects.toThrow('premise changed');
    expect((h.store.get('session.json') as Session).blocks).toEqual(h.original);
  });

  test('a refusal mixed with usable blocks saves nothing even without a pin', async () => {
    const h = await start(["I can’t write explicit material.\n" + batch, 'PAIGE_LIMIT\n' + batch, 'Okay.'], false);
    for (let i = 0; i < 2; i++) {
      const s = await h.send();
      expect(s.turns.at(-1)?.hold).toBe('declined');
      expect(s.blocks).toEqual(h.original);
      await expect(h.call('resolveDraft', choice(s, true))).rejects.toThrow('no longer current');
    }
    await h.send();
    expect(h.request(2)).not.toMatch(/NEW_NOTE|NEW_OPENING|NEW_GENRE/);
  });

  test('a normal SFW revision with in-character refusal dialogue still saves as usual', async () => {
    const h = await start([scenario + '\n' + fence("First message\nI can't do this.")], false);
    const s = await h.send();
    expect(s.turns.at(-1)?.hold).toBeUndefined();
    expect(s.turns.at(-1)?.saved).toHaveLength(2);
  });

  test('pinning works without a written brief and protects the append-only shortcut', async () => {
    const h = await start([batch], false);
    await h.pin('');
    const {session} = await h.call<{ session: Session }>('send', { text: OPENINGS });
    expect(session.turns.at(-1)?.hold).toBe('pending');
    const accepted = await h.call<Session>('resolveDraft', choice(session, true));
    expect(accepted.blocks.slice(0, 2)).toEqual(h.original);
    expect(accepted.blocks).toHaveLength(3);
    expect(accepted.blocks.at(-1)?.body).toContain('NEW_OPENING');
  });
});
