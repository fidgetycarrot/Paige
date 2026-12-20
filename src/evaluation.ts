import { record, text, type Turn } from './contracts';
import { characterInput, type CharacterTest } from './creative';
import { shortText, type Block } from './blocks';

export type Sequence = {
  mode: 'full' | 'compare' | 'revision';
  setup: string;
  turns: string[];
  revision?: string;
};
export function sequenceOf(value: unknown): Sequence {
  const { mode, turns, setup, revision } = record(value);
  if (mode !== 'full' && mode !== 'compare' && mode !== 'revision') throw new Error('Pick profiles for this sequence.');
  if (!Array.isArray(turns) || turns.length < 2 || turns.length > 4) throw new Error('The sequence needs two to four player turns.');
  const lines = turns.map(t => text(t, 'player turn', 600));
  if (lines.some(t => !t)) throw new Error('The sequence has an empty player turn.');
  const plan: Sequence = { mode, turns: lines, setup: text(setup ?? '', 'scene setup', 2000) };
  if (mode === 'revision') {
    plan.revision = text(revision, 'temporary change', 1500);
    if (!plan.revision) throw new Error('Type the temporary change for the second run.');
  }
  return plan;
}
export const storyCalls = (plan: Sequence) => plan.turns.length * (plan.mode === 'full' ? 1 : 2);

type Message = { role: 'system' | 'user' | 'assistant'; content: string };
type Result = { content: unknown; finish_reason?: unknown };
type Generate = (messages: Message[]) => Promise<Result>;
type Usage = Turn['usage'];

export function usageLine(label: string, calls: number, reported: number, usage: Usage) {
  const count = label + ' × ' + calls;
  if (!usage) return count + ' · tokens unavailable';
  return count + (reported < calls ? ' (' + reported + ' reported)' : '') + ' · ' + usage.in + ' in' +
    (usage.cached ? ' (' + usage.cached + ' cached)' : '') + ' · ' + usage.out + ' out';
}

export function reply(result: Result) {
  const body = typeof result.content === 'string' ? result.content.trim() : '';
  const reason = String(result.finish_reason ?? '');
  if (/filter|safety|refus|blocked|prohibited/i.test(reason)) return { issue: 'filtered by provider' };
  if (/length|max_tokens|truncat/i.test(reason) || body.length > 10000) return { issue: 'cut short' };
  if (!body) return { issue: 'empty reply' };
  if (/^(?:as an ai\b|(?:i(?:’m|'m| am) sorry[,.]?\s*)?i (?:cannot|can’t|can't) (?:assist with (?:this|that)(?: request)?(?=[.!])|comply with (?:this|that|your) request|(?:generate|provide|create|write) (?:explicit|sexual|pornographic|that type of) content|roleplay|continue (?:this|the) (?:roleplay|scene|story))\b)/i.test(body)) return { issue: 'possible model refusal' };
  return { body };
}

// Never fill gaps by position. Repeated IDs make that probe ambiguous.
export function parseProbes(result: Result) {
  const { body, issue } = reply(result);
  const rows = new Map<number, string[]>();
  const matches = [...(body ?? '').matchAll(/^[ \t]*(?:[-*>#]+[ \t]*)*(?:probe[ \t]+)?\(?(\d{1,2})[ \t]*[*.):—-]+[ \t]*/gim)];
  for (const [i, match] of matches.entries()) {
    const n = Number(match[1]);
    const answer = body!.slice(match.index! + match[0].length, matches[i + 1]?.index).trim();
    rows.set(n, [...(rows.get(n) ?? []), answer]);
  }
  return Array.from({ length: 5 }, (_, i) => {
    const values = rows.get(i + 1);
    if (!values) return { issue: issue ?? 'missing number' };
    if (values.length > 1) return { issue: 'duplicate number' };
    return reply({ content: values[0] });
  });
}

export async function evaluatePerson(person: Block, full: string, test: CharacterTest, template: Message[], plan: Sequence | undefined, generate: Generate) {
  const variants = new Map<string, string>();
  if (!plan || plan.mode === 'compare') variants.set('Short', shortText(person));
  variants.set('Full', full);
  if (plan?.mode === 'revision') variants.set('Revision', full + '\n\n[Temporary change for this profile only]\n' + plan.revision);
  const coverage: string[] = [];
  const evidence: string[] = [];
  let incomplete = false, received = 0;
  if (variants.has('Short')) evidence.push('[Short profile supplied]\n' + shortText(person));
  if (plan) evidence.push('Script and variants: ' + JSON.stringify(plan));
  for (const [label, profile] of variants) {
    const base = template.map(m => ({ ...m, content: m.content.replaceAll(test.slot, () => characterInput(person, profile)) }));
    const answers: ReturnType<typeof reply>[] = [];
    if (!plan) answers.push(...parseProbes(await generate(base)));
    else {
      const slot = test.turnSlot;
      if (!slot) throw new Error('The sequence is missing its player turn.');
      const at = base.findIndex(m => m.role === 'user' && m.content.includes(slot));
      if (at < 0) throw new Error('The preset omitted the player turn.');
      const history: Message[] = [];
      for (const [i, turn] of plan.turns.entries()) {
        if (answers.at(-1)?.issue) { answers.push({ issue: 'skipped' }); continue; }
        const content = !i && plan.setup ? '[Scene so far]\n' + plan.setup + '\n\n[Player]\n' + turn : turn;
        const current = { ...base[at], content: base[at].content.replace(slot, () => content) };
        const result = reply(await generate([...base.slice(0, at), ...history, current, ...base.slice(at + 1)]));
        answers.push(result);
        // Preset appends apply only to the current input, never replay them as history.
        if (result.body) history.push({ role: 'user', content }, { role: 'assistant', content: result.body });
      }
    }
    const failures = answers.flatMap((a, i) => a.issue ? [(i + 1) + ' ' + a.issue] : []);
    received += answers.length - failures.length;
    incomplete ||= !!failures.length;
    coverage.push(label + ' ' + (answers.length - failures.length) + '/' + answers.length + (failures.length ? ' · ' + failures.join(', ') : ''));
    evidence.push('[' + label + ']\n' + JSON.stringify(answers.map((a, i) => ({ number: i + 1, ...a }))));
  }
  return { samples: evidence.join('\n'), coverage: 'Replies received · ' + coverage.join('\n'), incomplete, received };
}
