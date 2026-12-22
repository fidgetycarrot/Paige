import { LORE_TYPES, type Block } from './blocks';
import { type Session } from './contracts';
import { FIDELITY } from './creative';
import { expandNames } from './editorial';
import { reply } from './evaluation';
import type { CardSource } from './fix';
import { openingParts } from './review';
import { uuid } from './safe-id';

export type Message = { role: 'user' | 'assistant' | 'system'; content: string };
export type Variant = { blocks: Block[]; source: CardSource };
export const CAST_SYSTEM =
  'Roleplay the cast of the supplied fictional card in one scene. Respond only to the current player turn in up to 160 words. Honor the selected opening, present characters, private knowledge, POV, intensity and adult detail. No test commentary. ' +
  FIDELITY;

// Assemble both sides through one preset pass, including random macros.
// Only opaque slots go to Lumi. Each side gets its own actual story text.
export function comparisonPair(original: Variant, session: Session, greeting: unknown) {
  const starts = original.blocks.filter((b) => b.type === 'First message');
  const selected = session.blocks.find((b) => b.type === 'First message' && b.id === greeting && b.keep !== false);
  const index = selected ? Number(/^First message (\d+)$/.exec(selected.name)?.[1]) - 1 : -1;
  const matching = starts[index];
  if ((starts.length || greeting) && (!selected || !matching || selected.origin !== matching.body))
    throw new Error('Pick a kept opening that came from the original card.');
  const select = (blocks: Block[], start?: Block) =>
    blocks.map((b) => (b.type === 'First message' ? { ...b, keep: b === start } : b));
  const left = select(original.blocks, matching),
    right = select(session.blocks, selected);
  const template = castTemplate([right, left], original.source);
  return {
    ...template,
    left,
    right,
    fill: (messages: Message[], baseline: boolean, scan: string) => template.render(messages, baseline ? left : right, scan),
  };
}

/** One preset snapshot for any number of isolated scenes. */
export function castTemplate(variants: Block[][], source?: CardSource) {
  const right = variants[0];
  const slots = new Map<string, string>();
  for (const blocks of variants) {
    for (const p of openingParts(blocks)) slots.set(p.slot, uuid());
    if (
      source?.cast ||
      blocks.some(
        (b) => b.source?.entryId || b.type === 'Lore' || LORE_TYPES.includes(b.type) || b.type === 'Side character',
      )
    )
      slots.set('lore', uuid());
  }
  const parts = Array.from(slots, ([slot, text]) => ({ slot, text }));
  const turn = uuid();
  const quick: Message[] = [
    { role: 'system', content: CAST_SYSTEM },
    ...parts.map((p) => ({ role: p.slot === 'opening' ? ('assistant' as const) : ('system' as const), content: p.text })),
    { role: 'user', content: turn },
  ];
  const char =
    (right.find((b) => b.type === 'Narrator') ?? right.find((b) => b.type === 'Main character'))?.name || 'the cast';
  const player = right.find((b) => b.type === 'Persona')?.name || 'the player';
  function render(template: Message[], blocks: Block[], scan: string) {
    const values = new Map<string, string>();
    for (const p of openingParts(blocks, scan, source)) {
      const token = slots.get(p.slot);
      if (!token) throw new Error('The test could not place a story field.');
      values.set(token, [values.get(token), expandNames(p.text, char, player)].filter(Boolean).join('\n\n'));
    }
    const messages = template
      .map((m) => {
        let content = m.content;
        for (const token of slots.values()) content = content.replaceAll(token, () => values.get(token) ?? '');
        return { ...m, content };
      })
      .filter((m) => m.content.trim());
    for (const [token, value] of values)
      if (value && !template.some((m) => m.content.includes(token)))
        throw new Error('The preset omitted part of the story. Check its macros or use Quick.');
    return messages;
  }
  return { parts, turn, quick, render };
}
export type Pair = ReturnType<typeof castTemplate>;

export async function runBranch(
  pair: ReturnType<typeof comparisonPair>,
  template: Message[],
  baseline: boolean,
  plan: { turns: string[]; independent: boolean; setup: string },
  generate: (messages: Message[]) => Promise<{ content: unknown; finish_reason?: unknown }>,
) {
  const history: Message[] = [],
    answers: string[] = [];
  for (const [i, turn] of plan.turns.entries()) {
    const prompt = (!history.length && plan.setup ? '[Scene so far]\n' + plan.setup + '\n\n[Player]\n' : '') + turn;
    const base = pair.fill(template, baseline, [...history.map((m) => m.content), prompt].join('\n'));
    const at = base.findIndex((m) => m.role === 'user' && m.content.includes(pair.turn));
    if (at === -1) throw new Error('The preset omitted the player turn.');
    const current = { ...base[at], content: base[at].content.replace(pair.turn, () => prompt) };
    const messages = [...base.slice(0, at), ...history, current, ...base.slice(at + 1)];
    if (messages.reduce((n, m) => n + m.content.length, 0) > 390000)
      throw new Error('The comparison exceeds the story prompt limit.');
    const answer = reply(await generate(messages));
    if (!answer.body)
      throw new Error(
        'The comparison stopped on turn ' +
          (i + 1) +
          ' (' +
          answer.issue +
          '). No verdict. Earlier calls may have been billed.',
      );
    answers.push(answer.body);
    if (!plan.independent) history.push({ role: 'user', content: prompt }, { role: 'assistant', content: answer.body });
  }
  return answers;
}
