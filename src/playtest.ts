import { CHARACTER_SYSTEM, SEQUENCE_SYSTEM, PROBES, type CharacterTest } from './creative';
import type { PromptBlockSnapshotDTO as Prompt, PromptVariableDefDTO, SpindleAPI, UserPresetDTO } from 'lumiverse-spindle-types';
import type { Block } from './blocks';
import { record } from './contracts';
import { openingParts, PLAY_SYSTEM } from './review';
import { CAST_SYSTEM, type Pair } from './compare';
import { expandNames } from './editorial';
import { uuid } from './safe-id';

export interface PlayPreview {
  label: string;
  blocks: string[];
  variables: string[];
  warnings: string[];
}

// Range was added in Lumi after the current Spindle type release.
type Definition = PromptVariableDefDTO | { type: 'range'; min: number; max: number; defaultValue: number[] };
function resolveValue(def: Definition, saved?: unknown) {
  const raw = saved ?? def.defaultValue;
  let text = String(raw ?? ''), label = '', ids: string[] = [];
  if (def.type === 'select' || def.type === 'multiselect') {
    const options = def.options ?? [];
    const wanted = Array.isArray(raw) ? raw.map(String) : text.split(',').map(s => s.trim());
    const chosen = def.type === 'select'
      ? [options.find(o => o.id === text) ?? options.find(o => o.id === def.defaultValue) ?? options[0]].filter(Boolean)
      : options.filter(o => wanted.includes(o.id));
    ids = chosen.map(o => o.id);
    text = chosen.map(o => o.value).join(def.type === 'multiselect' ? def.separator ?? '\n\n' : '');
    label = chosen.map(o => o.label || o.id).join(', ') || 'None';
  } else if (def.type === 'switch') {
    text = /^(1|on|yes|true)$/i.test(text.trim()) ? '1' : '0';
    label = text === '1' ? 'On' : 'Off';
  } else if (def.type === 'slider' || def.type === 'number' || def.type === 'range') {
    const clamp = (n: number) => Math.min(def.max ?? Infinity, Math.max(def.min ?? -Infinity, n));
    if (def.type === 'range') {
      const pair = Array.isArray(raw) && raw.length === 2 && raw.every(v => Number.isFinite(Number(v))) ? raw : def.defaultValue;
      text = pair.map(clamp).sort((a, b) => a - b).join(', ');
    } else text = String(clamp(Number.isFinite(Number(raw)) ? Number(raw) : def.defaultValue));
  }
  return { text, ids, label: label || text || '(empty)' };
}

function samplers(preset: UserPresetDTO) {
  const params: Record<string, number> = { max_tokens: 1800 };
  const values = record(preset.parameters?.samplerOverrides);
  if (values.enabled !== true) return params;
  for (const [name, key] of Object.entries({
    temperature: 'temperature', topK: 'top_k', topP: 'top_p', minP: 'min_p',
    frequencyPenalty: 'frequency_penalty', presencePenalty: 'presence_penalty', repetitionPenalty: 'repetition_penalty',
  })) {
    const n = values[name] ?? (name === 'temperature' ? 1 : undefined);
    if (typeof n === 'number' && Number.isFinite(n) && (n !== 0 || name === 'topK')) params[key] = n;
  }
  if (typeof values.maxTokens === 'number' && values.maxTokens > 0) params.max_tokens = Math.min(1800, values.maxTokens);
  return params;
}

const markers = new Map(Object.entries({
  char_description: 'description', char_personality: 'personality', persona_description: 'persona',
  scenario: 'scenario', dialogue_examples: 'mes_example', world_info_before: 'lore', world_info_after: 'lore',
}));
const fields = new Map(Object.entries({
  description: 'description', personality: 'personality', persona: 'persona', scenario: 'scenario',
  mesexamples: 'mes_example', systemprompt: 'system_prompt', posthistoryinstructions: 'post_history_instructions',
  firstmessage: 'opening', firstmes: 'opening',
}));
type Message = { role: 'system' | 'user' | 'assistant'; content: string };
type Value = ReturnType<typeof resolveValue> & { defaultText: string };

/** Render an unsaved draft without a live chat. Never copy chat history into a
 * test, write a binding or evaluate the notebook as a Lumi macro template. */
export async function presetTrial(api: SpindleAPI, userId: string | undefined, preset: UserPresetDTO,
  blocks: Block[], context: unknown, connection: string, test?: CharacterTest, pair?: Pair) {
  const profile = record(context);
  const warnings = new Set<string>();
  const match = record(profile.binding);
  const bound = match.preset_id === preset.id && ['chat', 'persona', 'character', 'connection', 'defaults'].includes(String(profile.source));
  const source = bound ? String(profile.source) : 'preset';
  if (!bound && (profile.unavailable || !profile.source)) warnings.add('Profile unavailable. Using preset values.');
  else if (!bound && profile.source !== 'none') warnings.add('Different profile preset. Using preset values.');
  const states = record(bound && match.block_states);
  const overrides = record(bound && match.prompt_variables);
  const base = record(preset.metadata?.promptVariables);
  const active: Prompt[] = [];
  const global = new Map<string, Value>();
  const local = new Map<string, Map<string, Value>>();
  const variables: string[] = [];
  let radio = false, taken = false;
  for (const block of preset.prompt_order) {
    const enabled = typeof states[block.id] === 'boolean' ? states[block.id] : block.enabled;
    if (block.marker === 'category') {
      radio = block.categoryMode === 'radio';
      taken = false;
    } else if (radio && enabled) {
      if (taken) continue;
      taken = true;
    }
    if (!enabled) continue;
    const values = new Map<string, Value>();
    local.set(block.id, values);
    const saved = { ...record(base[block.id]), ...record(overrides[block.id]) };
    let placed = block;
    for (const def of block.variables ?? []) {
      const value = { ...resolveValue(def, Object.hasOwn(saved, def.name) ? saved[def.name] : undefined), defaultText: resolveValue(def).text };
      global.set(def.name, value);
      values.set(def.name, value);
      variables.push(block.name + ' · ' + (def.label || def.name) + ' — ' + value.label);
      const binding = block.placementBinding;
      if (binding?.variableId === def.id && def.type === 'select') {
        const pos = binding.options[value.ids[0]];
        if (pos) placed = { ...block, role: pos.role, position: pos.position, depth: pos.depth };
      }
    }
    if (block.injectionTrigger?.length && !block.injectionTrigger.includes('normal')) continue;
    if (block.characterTagTrigger?.length) { warnings.add('Skipped tag-dependent blocks.'); continue; }
    if (block.sealed) { warnings.add('Skipped sealed blocks.'); continue; }
    if (block.marker === 'category' && !block.content?.trim()) continue;
    active.push(placed);
  }
  if (!active.length) throw new Error('The story preset has no readable, enabled blocks. Check its settings or choose Quick.');
  // Assemble the preset once for both probes, including random macros.
  // A slot keeps all card text outside macro evaluation and other cast out.
  const parts = pair ? pair.parts : test ? [{ slot: 'description', text: test.slot }] : openingParts(blocks);
  const char = test?.name || (blocks.find(b => b.type === 'Narrator') ?? blocks.find(b => b.type === 'Main character'))?.name || 'the cast';
  const player = test ? 'the player' : blocks.find(b => b.type === 'Persona')?.name || 'the player';
  const names = (s: string) => expandNames(s, char, player);
  const draft = new Map<string, string>();
  for (const p of parts) draft.set(p.slot, [draft.get(p.slot), names(p.text)].filter(Boolean).join('\n\n'));
  const token = uuid();
  const slot = (key: string) => draft.has(key) ? token + ':' + key + ':' : '';
  function template(block: Prompt) {
    const key = markers.get(block.marker ?? '');
    if (key) return slot(key);
    const lookup = (name: string) => local.get(block.id)?.get(name) ?? global.get(name);
    const content = (block.content || '').replace(
      /\{\{\s*(?:(getvar|(?:prompt|preset)?var(?:default)?|has(?:prompt|preset)?var)\s*::\s*|\.)\s*([\w-]+)\s*(?:::ison::([^{}]*))?\s*\}\}/gi,
      (whole, op: string | undefined, name: string, keys?: string) => {
        const v = lookup(name);
        if (!v) return whole; // May be a runtime variable set by another block.
        if (keys !== undefined) return String(keys.split(',').map(k => k.trim()).filter(Boolean).every(k => v.ids.includes(k)));
        if (/^has/i.test(op ?? '')) return 'true';
        return /default$/i.test(op ?? '') ? v.defaultText : v.text;
      });
    return content.replace(/\{\{\s*(\w+)\s*\}\}/gi, (whole, raw) => {
      const name = raw.toLowerCase();
      if (name === 'char' || name === 'user') return token + ':' + name + ':';
      return fields.has(name) ? slot(fields.get(name)!) : whole;
    });
  }
  // One dry pass lets Lumi evaluate nested conditionals and share transient
  // setvar values across blocks. Keep message boundaries and roles intact.
  const divider = '|' + token + '|';
  let rendered = active.map(template);
  const combined = rendered.join(divider);
  if (combined.length > 300000) throw new Error('The story preset is too large to playtest.');
  if (combined.includes('{{')) {
    if (/\{\{\s*(?:lastmessage|lastusermessage|chatid|history|worldinfo|charversion)\b/i.test(combined)) warnings.add('Chat macros lack live context.');
    const result = await api.macros?.resolve(combined, { userId, commit: false }).catch(() => null);
    if (!result) throw new Error('Paige couldn’t resolve the story preset’s macros. Check Lumi or choose Quick.');
    rendered = result.text.split(divider);
    if (rendered.length !== active.length) throw new Error('The preset changes message boundaries. Check its macros or choose Quick.');
    if (result.diagnostics?.length || result.text.includes('{{')) warnings.add('Some macros could not be resolved.');
  }

  const consumed = new Set<string>();
  const before: Message[] = [], after: Message[] = [], append: Message[] = [];
  const history = active.findIndex(b => b.marker === 'chat_history');
  for (const [i, block] of active.entries()) {
    if (block.marker === 'chat_history') continue;
    const content = rendered[i].replace(new RegExp(token + ':(\\w+):', 'g'), (_, key) => {
      if (key === 'char') return char;
      if (key === 'user') return player;
      if (consumed.has(key) && markers.has(block.marker ?? '')) return '';
      consumed.add(key);
      return draft.get(key) ?? '';
    }).trim();
    if (!content) continue;
    const role = block.role?.startsWith('assistant') ? 'assistant' : block.role?.startsWith('user') ? 'user' : 'system';
    const late = block.position === 'in_history' ? block.depth === 0
      : block.marker && history >= 0 ? i > history : block.position === 'post_history';
    (block.role?.endsWith('_append') ? append : late ? after : before).push({ role, content });
  }
  const messages: Message[] = [{ role: 'system', content: pair ? CAST_SYSTEM : test?.turnSlot ? SEQUENCE_SYSTEM : test ? CHARACTER_SYSTEM : PLAY_SYSTEM }, ...before];
  for (const [key, content] of draft) {
    if (!consumed.has(key) && key !== 'opening') messages.push({ role: 'system', content });
  }
  if (draft.has('opening') && !consumed.has('opening')) messages.push({ role: 'assistant', content: draft.get('opening')! });
  messages.push({ role: 'user', content: pair ? pair.turn : test ? test.turnSlot ?? PROBES : 'Run the three independent opening tests now. Reset to the same opening each time.' });
  for (const extra of append) {
    const target = [...messages].reverse().find(m => m.role === extra.role);
    if (target) target.content += '\n\n' + extra.content;
    else messages.push(extra);
  }
  messages.push(...after);
  if (messages.reduce((size, m) => size + m.content.length, 0) > 390000) throw new Error('The assembled story prompt is too large to playtest.');
  const preview: PlayPreview = {
    label: [preset.name, connection, source === 'preset' ? 'preset values' : source + ' profile'].join(' · '),
    blocks: active.map(b => b.name), variables, warnings: [...warnings],
  };
  return { messages, parameters: samplers(preset), preview };
}
