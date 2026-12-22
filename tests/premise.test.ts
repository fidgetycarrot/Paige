import { expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import { freshSession, setupBackend } from '../src/backend';
import { setup } from '../src/frontend';
import type { Block } from '../src/blocks';
import type { Turn } from '../src/contracts';
import { announcedShift, draftKey, heldDraft, holdReason, prepareDraft } from '../src/premise';
import { premisePanel } from '../src/premise-view';
import { buildMessages, sheetText, SHEET_BUDGET } from '../src/prompt';

test('a full notebook makes room for kept openings with duplicate names and a requested side character', () => {
  const blocks: Block[] = [
    { id: '1', type: 'Lore', name: 'The town', body: 'A'.repeat(SHEET_BUDGET - 100) + 'LORE_END', updatedAt: 1 },
    { id: '2', type: 'First message', name: 'First message 4', body: 'B'.repeat(500) + 'DEFAULT_END', updatedAt: 1 },
    { id: '3', type: 'First message', name: 'First message 4', body: 'C'.repeat(500) + 'ALT_END', updatedAt: 1 },
    { id: '4', type: 'First message', name: 'Not kept', body: 'UNUSED', keep: false, updatedAt: 1 },
    { id: '5', type: 'Side character', name: 'Lin Farrow', body: 'D'.repeat(300) + 'LIN_END', updatedAt: 1 },
  ];
  const text = sheetText(blocks, false, false, false, 'Fix the timeline for Lin.');
  for (const piece of blocks.filter((b) => ['2', '3', '5'].includes(b.id)))
    expect(text.includes(piece.body)).toBe(true);
  expect(text.indexOf('DEFAULT_END')).toBeLessThan(text.indexOf('ALT_END'));
  expect(/LORE_END|UNUSED/.test(text)).toBe(false);
});

test('private brief reaches writing and leaves the shared prefix and read-only test prompt alone', () => {
  const input = { mode: 'full' as const, blocks: [], turns: [{ role: 'user' as const, content: 'Rework the scene.' }] };
  const pin = { ...input, adultPremise: 'PERSONAL_HOOK' };
  const written = buildMessages(pin);
  expect(written[0]).toEqual(buildMessages(input)[0]);
  expect(JSON.stringify(written).includes('PERSONAL_HOOK')).toBe(true);
  expect(JSON.stringify(buildMessages({ ...pin, review: 'Review only' })).includes('PERSONAL_HOOK')).toBe(false);
});

test('covered proposals expose neither names nor text, and opening the comparison is unavailable', () => {
  const previous = globalThis.document;
  const win = new Window();
  Object.assign(globalThis, { document: win.document });
  try {
    const session = freshSession('surprise');
    session.adultPremise = 'SECRET_BRIEF';
    session.turns.push({ role: 'user', content: 'Draft the cast.', at: 1 });
    const content = '\x60\x60\x60Main character\nName: SECRET_PERSON\n## Drive\nSECRET_WANT\n\x60\x60\x60';
    const turn: Turn = { role: 'assistant', content, at: 2, hold: 'pending', holdKey: draftKey(session, content, 2) };
    session.turns.push(turn);
    const ui = premisePanel({ save: async () => {}, decide: async () => {} });
    ui.update(session);
    const status = ui.status(session, turn, true);
    expect(status.outerHTML + ui.dialog.outerHTML).not.toMatch(/SECRET|Review changes/);
    expect(status.textContent).toContain('Save this draft');
    expect(heldDraft(session, turn).sheet[0].covered).toBe(true);
  } finally {
    Object.assign(globalThis, { document: previous });
    void win.happyDOM.close();
  }
});

test('spots a premise change said in passing, but not ordinary talk about parents', () => {
  for (const line of ['I’m keeping the family relationships nonsexual in these rewrites.', "I'll keep the family dynamics nonsexual.", 'I’ve kept the family interactions nonsexual and left every decision to you.', 'The den opener uses a different dare from the original.', 'I changed the original premise.'])
    expect(announcedShift(line)).toBe(true);
  for (const line of ['I kept both parents nonsexual, as agreed.', 'She raises the stakes instead of backing down, which is exactly how the dare happened.', 'I’ve kept everything explicit.', 'It stays nonsexual between the two of them.'])
    expect(announcedShift(line)).toBe(false);
});

test('any piece that loses its sexual content is held and named, even a place', () => {
  const session = freshSession('full');
  const room = 'Name: The den\n## Overall vibe & senses\nPorn on the big screen, lube in the drawer.';
  session.blocks = [{ id: 'l', type: 'Location', name: 'The den', body: room, updatedAt: 1 }];
  const reply = (body: string) => '\x60\x60\x60Location\n' + body + '\n\x60\x60\x60';
  const clean = reply('Name: The den\n## Overall vibe & senses\nMovies and popcorn.');
  expect(holdReason(session, clean, prepareDraft(session, clean, false))).toContain('The den');
  const fine = reply(room + ' A quilt.');
  expect(holdReason(session, fine, prepareDraft(session, fine, false))).toBe('');
});

test('the panel keeps what you typed while a draft is waiting', async () => {
  const win = new Window({ width: 1024, height: 768 });
  const names = ['window', 'document', 'HTMLElement', 'SVGElement', 'localStorage', 'getComputedStyle', 'requestAnimationFrame', 'CSS'] as const;
  const g = globalThis as Record<string, unknown>, before = names.map((n) => g[n]);
  Object.assign(globalThis, { window: win, document: win.document, HTMLElement: win.HTMLElement, SVGElement: win.SVGElement, localStorage: win.localStorage,
    getComputedStyle: win.getComputedStyle.bind(win), requestAnimationFrame: (cb: FrameRequestCallback) => setTimeout(() => cb(0), 0), CSS: { escape: (s: string) => s }, matchMedia: () => ({ matches: false }) });
  try {
    const session = freshSession('full');
    session.blocks = [{ id: 's', type: 'Scenario', name: 'Scenario', body: 'Genre: Smut', updatedAt: 1 }];
    session.turns.push({ role: 'user', content: 'Fix it.', at: 1 });
    const content = '\x60\x60\x60Scenario\nGenre: Comedy\n\x60\x60\x60';
    session.turns.push({ role: 'assistant', content, at: 2, hold: 'pending', holdKey: draftKey(session, content, 2) });
    const store = new Map<string, unknown>([['settings.json', { connectionId: 'c1', thinking: 'off' }], ['session.json', session]]);
    let listener: (m: unknown, u?: string, s?: string) => void = () => {}, calls = 0;
    const handlers: ((m: unknown) => void)[] = [];
    const none = async () => ({ data: [], total: 0 });
    setupBackend({ permissions: { has: () => true }, onFrontendMessage: (fn: typeof listener) => { listener = fn; return () => {}; },
      sendToFrontend: (m: unknown) => { setTimeout(() => handlers.forEach((h) => h(structuredClone(m))), 0); },
      userStorage: { getJson: async (p: string, o: { fallback: unknown }) => store.has(p) ? structuredClone(store.get(p)) : o.fallback, setJson: async (p: string, v: unknown) => { store.set(p, structuredClone(v)); } },
      presets: { list: none, get: async () => null, blocks: { list: async () => [] } },
      connections: { list: async () => [{ id: 'c1', name: 'Fast', provider: 'openrouter', model: 'x', is_default: true }], get: async () => ({ id: 'c1', name: 'Fast', provider: 'openrouter', model: 'x' }) },
      generate: { rawStream: async function* () { calls++; yield { type: 'done', content: 'ok', finish_reason: 'stop' }; } },
      characters: { list: none }, chats: { list: none }, personas: {}, world_books: {} } as never);
    const root = win.document.createElement('div') as unknown as HTMLElement;
    win.document.body.append(root as never);
    const cleanup = setup({ sendToBackend: (m: unknown) => { setTimeout(() => listener(structuredClone(m), 'u1', 's1'), 0); }, onBackendMessage: (h: (m: unknown) => void) => { handlers.push(h); return () => {}; },
      ui: { registerDrawerTab: () => ({ root, destroy() {} }) }, dom: { addStyle: () => () => {} } } as never);
    const wait = () => new Promise((r) => setTimeout(r, 40));
    await wait();
    const box = root.querySelector<HTMLTextAreaElement>('textarea[aria-label="Your message"]')!, send = root.querySelector<HTMLButtonElement>('.pg-send')!;
    box.value = 'Ok, lets do it'; send.click(); await wait();
    expect(calls).toBe(0); expect(box.value).toBe('Ok, lets do it');
    expect(root.textContent).toContain('Your message is still here');
    [...root.querySelectorAll('button')].find((b) => b.textContent === 'Keep original')!.click(); await wait();
    send.click(); await wait();
    expect(calls).toBe(1); expect(box.value).toBe('');
    cleanup();
  } finally {
    await new Promise((r) => setTimeout(r, 60));
    // Late timers in the panel still read styles, so only put back what was there before.
    names.forEach((n, i) => { if (before[i] !== undefined || n === 'document' || n === 'window') g[n] = before[i]; });
    void win.happyDOM.close();
  }
});
