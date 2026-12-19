import { expect, test } from 'bun:test';
import type { SpindleAPI, SpindleFrontendContext, UserPresetDTO } from 'lumiverse-spindle-types';
import type { Snapshot } from '../src/contracts';
import { presetTrial } from '../src/playtest';
import { playContext } from '../src/play-profile';

const draft = [
  { id: 'a', type: 'Main character' as const, name: 'Iris', body: 'A poet. {{setvar::draft::private}}', updatedAt: 1 },
  { id: 'b', type: 'First message' as const, name: 'Scene', body: '{{char}} opens the door.', updatedAt: 1 },
  { id: 'c', type: 'Persona' as const, name: 'Jan', body: 'The neighbor.', updatedAt: 1 },
];
const options = [{ id: 'a', label: 'A', value: 'One' }, { id: 'b', label: 'B', value: 'Two' }];
function preset(orders: object[]) {
  return {
    id: 'p', name: 'Street',
    prompt_order: orders.map((o, i) => ({ id: String(i), name: String(i), enabled: true, content: '', role: 'system', ...o })),
    metadata: { promptVariables: { '0': { speed: 20, style: ['b', 'a'], pick: 'b', on: 0, extra: '' } } },
    parameters: { samplerOverrides: { enabled: true, maxTokens: 9999, temperature: 0.8, topP: 0, api_key: 'not a sampler' } },
  } as unknown as UserPresetDTO;
}

test('Loom variables preserve explicit off and empty choices, option values, declaration order, placement and draft isolation', async () => {
  const p = preset([
    {
      marker: 'main_prompt', content: '{{var::style}}|{{getvar::pick}}|{{.speed}}|{{var::extra}}|{{varDefault::pick}}|{{var::style::ison::a,b}}',
      variables: [
        { type: 'select', id: 'x', name: 'pick', defaultValue: 'a', options },
        { type: 'multiselect', name: 'style', defaultValue: [], options, separator: '+' },
        { type: 'switch', name: 'on', defaultValue: 1 },
        { type: 'number', name: 'speed', defaultValue: 4, max: 7 },
        { type: 'textarea', name: 'extra', defaultValue: 'FALLBACK' },
      ],
      placementBinding: { variableId: 'x', options: { b: { role: 'user', position: 'in_history', depth: 0 } } },
    },
    { content: 'Player {{user}}. {{if::{{var::on}}}}unwanted{{/if}}' },
    { marker: 'char_description' }, { marker: 'chat_history' },
    { marker: 'jailbreak', content: 'Use {{promptVar::pick}}' },
    { content: 'NEVER', injectionTrigger: ['swipe'] }, { content: 'DISABLED', enabled: false },
  ]);
  let called = false;
  const api = { macros: { resolve: async (text: string, opts: object) => {
    called = true;
    expect(opts).toEqual({ userId: 'u', commit: false });
    expect(text).not.toContain('private');
    expect(text).toContain('{{if::0}}');
    return { text: text.replace('{{if::0}}unwanted{{/if}}', ''), diagnostics: [] };
  } } } as unknown as SpindleAPI;
  const result = await presetTrial(api, 'u', p, draft, { source: 'none' }, 'Model');
  expect(called).toBe(true);
  expect(result.parameters).toEqual({ max_tokens: 1800, temperature: 0.8 });
  expect(result.messages.slice(-2)).toEqual([
    { role: 'user', content: 'One+Two|Two|7||One|true' },
    { role: 'system', content: 'Use Two' },
  ]);
  const combined = result.messages.map(m => m.content).join('\n');
  expect(combined).toContain('Player Jan.');
  expect(combined).toContain('Iris opens the door.');
  expect(combined.match(/A poet/g)).toHaveLength(1);
  expect(combined).not.toMatch(/unwanted|NEVER|DISABLED|FALLBACK/);
  expect(result.preview.variables.join()).toContain('on — Off');
  expect(result.preview.warnings).toEqual([]);
});

test('same-named variables stay local, radio choices are exclusive, skipped blocks warn', async () => {
  const def = { name: 'tone', type: 'text', defaultValue: 'early' };
  const p = preset([
    { content: '{{.tone}}', variables: [def] },
    { content: '{{var::tone}}', variables: [{ ...def, defaultValue: 'late' }] },
    { content: '{{presetVar::tone}}' }, { content: 'secret', sealed: true },
    { marker: 'category', categoryMode: 'radio' }, { content: 'first' }, { content: 'second' },
  ]);
  const result = await presetTrial({} as SpindleAPI, undefined, p, [], { source: 'none' }, 'Model');
  expect(result.messages.slice(1, -1).map(m => m.content)).toEqual(['early', 'late', 'late', 'first']);
  expect(result.preview.warnings.join()).toContain('sealed');
});

test('profile lookup mirrors the open Lumi selection and never sends history or a different preset’s values', async () => {
  const ctx = {
    state: { get: (key: string) => ({ 'loom.activePresetId': 'p', 'connections.active': { activeProfileId: 'main' }, 'persona.activeId': 'me' })[key] },
    getActiveChat: () => ({ chatId: 'chat/1' }),
  } as unknown as SpindleFrontendContext;
  const snap = { permissions: { presets: true, personas: true, chats: true } } as Snapshot;
  const orig = globalThis.fetch;
  const calls: string[] = [];
  try {
    globalThis.fetch = (async (url: string, init: RequestInit) => {
      calls.push(url);
      expect(init.mode).toBe('same-origin');
      expect(init.cache).toBe('no-store');
      expect(init.body).toBeUndefined();
      return Response.json({ source: 'chat', binding: { preset_id: 'p', prompt_variables: { a: { tone: 'fresh' } } } });
    }) as unknown as typeof fetch;
    const settings = { playMode: 'active' as const, presetId: 'other', connectionId: 'c', thinking: 'light' as const, perspective: 'preset' as const, aboutMe: '' };
    const data = await playContext(ctx, snap, settings);
    expect(data).toMatchObject({ activeId: 'p', source: 'chat', binding: { preset_id: 'p' } });
    expect(calls[0]).toBe('/api/v1/preset-profiles/resolve/chat%2F1?preset_id=p&connection_id=main&persona_id=me');
    const other = await playContext(ctx, snap, { ...settings, playMode: 'preset' });
    expect(other.binding).toBeUndefined();
    await playContext(ctx, snap, { ...settings, playMode: 'quick' });
    expect(calls).toHaveLength(2);
    globalThis.fetch = (async () => { throw new Error('Unavailable'); }) as unknown as typeof fetch;
    expect(await playContext(ctx, snap, settings)).toMatchObject({ activeId: 'p', unavailable: true });
  } finally { globalThis.fetch = orig; }
});
