import type { Block } from './blocks';
import { castTemplate, type Message } from './compare';
import { record, text } from './contracts';
import { reply } from './evaluation';
import { openingName } from './continuity';
import type { CardSource } from './fix';

export type Moment = { greeting: string; setup: string; turn: string; expectation: string };
export function momentsOf(raw: unknown): Moment[] {
  if (!Array.isArray(raw) || !raw.length || raw.length > 5) throw new Error('Pick one to five situations.');
  return raw.map((r) => {
    const v = record(r);
    const turn = text(v.turn, 'player turn', 600);
    if (!turn) throw new Error('Type a player turn for each selected situation.');
    return {
      turn,
      greeting: text(v.greeting ?? '', 'opening', 128),
      setup: text(v.setup ?? '', 'situation', 1000),
      expectation: text(v.expectation ?? '', 'expectation', 600),
    };
  });
}

export function momentTest(blocks: Block[], moments: Moment[], source?: CardSource) {
  const starts = blocks.filter((b) => b.type === 'First message' && b.keep !== false);
  const variants = moments.map((m) => {
    if (m.greeting && !starts.some((b) => b.id === m.greeting))
      throw new Error('That opening is no longer kept. Choose another opening.');
    // Remove unselected greetings entirely, including from keyword extraction.
    const variant = blocks.filter((b) => b.type !== 'First message' || b.id === m.greeting);
    if (!variant.some((b) => b.type !== 'Notes')) throw new Error('Pick an opening or add a character first.');
    return variant;
  });
  const template = castTemplate(variants, source);
  async function evaluate(
    messages: Message[],
    generate: (prompt: Message[]) => Promise<{ content: unknown; finish_reason?: unknown }>,
  ) {
    // Validate all variants before paying for any samples.
    const prompts = moments.map((m, i) => {
      const input = (m.setup ? '[Scene so far]\n' + m.setup + '\n\n[Player]\n' : '') + m.turn;
      const prompt = template.render(messages, variants[i], input);
      const player = prompt.find((x) => x.role === 'user' && x.content.includes(template.turn));
      if (!player) throw new Error('The preset omitted the player turn.');
      player.content = player.content.replace(template.turn, () => input);
      if (prompt.reduce((n, p) => n + p.content.length, 0) > 390000)
        throw new Error('This situation exceeds the story prompt limit.');
      return prompt;
    });
    const rows = [];
    let received = 0;
    for (const [i, m] of moments.entries()) {
      const answer = reply(await generate(prompts[i]));
      const n = starts.findIndex((b) => b.id === m.greeting);
      rows.push({
        case: i + 1,
        opening: n < 0 ? 'No opening' : openingName(starts[n], n),
        setup: m.setup,
        turn: m.turn,
        judgeOnly: m.expectation,
        ...answer,
      });
      if (!answer.body) break;
      received++;
    }
    const incomplete = received !== moments.length;
    const coverage =
      'Independent moments · ' +
      received +
      '/' +
      moments.length +
      ' usable · estimated lore · no live chat or Grimoire' +
      (incomplete ? '\nStopped at ' + rows.length + ' · ' + rows.at(-1)?.issue + '. Remaining cases skipped.' : '');
    return { received, incomplete, coverage, samples: coverage + '\n' + JSON.stringify(rows) };
  }
  return { template, evaluate };
}
