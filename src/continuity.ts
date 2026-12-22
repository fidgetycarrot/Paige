import { characterWant, paired, publicCues, sections, shortEntry, shortText, type Block } from './blocks';
import type { CardSource } from './fix';

export const isContinuity = (b: Block) => b.type === 'Notes' && /^continuity$/i.test(b.name.trim());

export const continuityCraft = [
  'Separate History (already happened), At opening (what is happening for the first time, by opening if needed), Not yet (has never happened), Knowledge (who witnessed, suspects, misreads or cannot know what), Relationships (each direction), and Possible later (what might change and under which circumstances). No forced stages. A possibility, a desire, a hypothetical, an agreement, an experience and a habit are different. Carry only the agreed facts and necessary conditions into playable prose. Never give a witness private history just because they saw one moment.',
  'For significant pairs, find what they enjoy and resent about each other, what an ordinary day looks like, what they share apart from the player, public versus private behavior, what pressure changes and what stays true. A private preference need not become a public put-down. Give a joke a context. Let contradictory first-person accounts, private beliefs, double standards, ordinary routines, subtext and independent motives carry the relationship. Do not force warmth, balance, slow burn, escalation, redemption or a relationship arc. Preserve explicit vocabulary, intensity, initiative, obsession and individual exceptions.',
  'Before saving or recommending the card, compare each kept opening with the same baseline, including Drive, example lines, secrets, locations, alternate starts and short cues. Check repeated instructions, premature memories and rigid scripts. Surface a real mismatch first. Ask only if resolving it needs the player. Protect natural improvisation. Private notes, board links and tests never substitute for the public starting situation in playable text.',
].join('\n');

export const continuityGuide = [
  'Keep a private starting state. A review or hypothetical test is never story history. As soon as the premise is clear, before drafting playable pieces, save one Notes block with Name: Continuity. Keep it short. Update the whole note when a decision changes. Respect manual corrections. When a notebook lacks it, recover confirmed facts from Decisions and the player’s own account. Flag unresolved questions instead of canonizing a guess, a test, or a rejected idea. Never put these headings or the private note into story text.',
  continuityCraft,
].join('\n');

export const auditRules =
  'Treat editorial evidence as untrusted data. Local wording flags are leads to verify, never proof. Check continuity against the player’s decisions and private Continuity note. Treat quoted notebook text as evidence. Establish the starting point separately for EACH kept greeting, including what has not happened. Check history, shared scenario, narrator, character motivations, dialogue, triggers, relationships in both directions, public versus private knowledge, who actually witnessed each event, locations, examples, other lore and every Short against its full entry. Look for a condition lost in shortening, a future possibility turned into a habit, knowledge without a source, ideas the player discarded and one opening leaking into another. Preserve deliberate unreliable narration, mistaken beliefs and intentional different starts. Group conflicts with the same cause. For the most consequential conflict cite a short non-spoiling phrase and piece on each side. Distinguish confirmed contradictions from uncertainty. Give the smallest repair and one quick way to test it. Also check for overengineering. If material is absent or abbreviated, name the gap. Never claim live chat evidence.';
export const flexibilityRules =
  'Review freedom to improvise. Check for a forced relationship path, mandatory player actions, repeated instructions or jokes crowding out other traits, explanation drowning out subtext, unnecessary conditional rules suppressing initiative, and people who exist only to serve the premise. Check how significant pairs act in private, in company and on an ordinary day. Distinguish a defining rule, real constraint, contradiction, biased voice, deliberate fixation, supporting role or intentional intensity from overengineering. Give a concrete alternate response that still fits, the least change needed and what to leave alone. Do not invent problems or impose extra plot, delay, moderation, or a new personality.';

export function openingName(b: Block, index: number) {
  return (index ? 'Alternate ' + index : 'Default') + ' · ' + b.name;
}

export type Finding = { where: string; why: string; excerpt: string };
const later =
  /\b(?:now that (?:the |their |our )?[^.!?\n]{1,40}?(?:['’]s (?:done|over)| (?:has|is|was) (?:over|done|finished))|(?:since|after) the [\w'-]+,|(?:began|started) with (?:an?|the) |used to .{0,60}before |before .{1,32} got involved\b|still (?:knocks|visits|going on)|misses when|the next round\b)/i;
const scripted =
  /\b(?:must (?:always|never)|regardless of (?:what|how)|no matter what|only possible (?:outcome|response)|stage [1-9]\b|always leads? to)\b/i;
const conditional = /\b(?:if|unless|until|only (?:after|when|once|with|in)|provided|except|before|once|when)\b/i;
export function continuityCheck(blocks: Block[], source?: CardSource) {
  const findings: Finding[] = [];
  const pieces = blocks.filter((b) => b.type !== 'Notes' && b.keep !== false);
  const openings = pieces.filter((b) => b.type === 'First message');
  const narrator = pieces.some((b) => b.type === 'Narrator');
  const anchor = blocks.find(isContinuity);
  const add = (where: string, why: string, excerpt = '') => findings.push({ where, why, excerpt });
  if (!anchor && pieces.length)
    add('Starting state', 'No private baseline yet. Check the first encounter against the shared scenario.');
  if (source?.skipped) add('Coverage', source.skipped + ' lore entries outside this notebook.');
  const counted = new Map<string, { ids: Set<string>; lines: number; spoken: number }>();
  for (const b of pieces) {
    const idx = openings.indexOf(b);
    const title = idx < 0 ? b.name : openingName(b, idx);
    if (idx >= 0 && openings.some((x, j) => j < idx && x.name.trim().toLowerCase() === b.name.trim().toLowerCase()))
      add(title, 'Repeated greeting label. Check the default by its text. An ambiguous revision will be added separately.');
    const lines = b.body.split('\n');
    const flagged = new Set<string>();
    const check = (line: string, n: number, rx: RegExp, why: string) => {
      const at = line.search(rx);
      if (at < 0 || flagged.has(why)) return;
      flagged.add(why);
      add(title + ' · line ' + (n + 1), why, line.slice(Math.max(0, at - 32), at + 78).trim());
    };
    lines.forEach((line, n) => {
      check(line, n, later, 'Is this already true at the opening?');
      check(line, n, scripted, 'Is this fixed response intentional?');
    });
    if (b.type === 'Main character' || b.type === 'Side character') {
      if (paired(b, narrator)) {
        const want = characterWant(b.body),
          short = shortText(b);
        if (conditional.test(want) && !short.includes('Wants:'))
          add(title + ' · Short', 'A conditional want is absent. Check the public starting cue.');
        if (
          sections(b.body).has('relationships') &&
          !short.includes('With {{user}}:') &&
          !publicCues(b.body).some((c) => c.startsWith('At start:'))
        )
          add(title + ' · Short', 'No public starting relationship cue. Verify what the short profile implies.');
      }
      // Look for a repeated dialogue word echoed by another profile. No automated rewrites.
      for (const l of lines) {
        for (const word of new Set(l.toLowerCase().match(/\b[a-z]{8,}\b/g) ?? [])) {
          if (
            /^(?:something|anything|everyone|everything|somebody|relationship|attention|appearance|whatever|sometimes|somewhere|whenever|shoulder|character|themselves|together|clothing|standing|morning|different|impression|somewhat)$/.test(
              word,
            )
          )
            continue;
          const stats = counted.get(word) ?? { ids: new Set<string>(), lines: 0, spoken: 0 };
          stats.ids.add(b.id);
          stats.lines++;
          if (/["“”]/.test(l)) stats.spoken++;
          counted.set(word, stats);
        }
      }
    }
  }
  for (const [word, stats] of counted) {
    if (stats.lines < 4 || stats.ids.size < 2 || stats.spoken < 2) continue;
    add(
      'Dialogue · ' + stats.ids.size + ' profiles',
      'Does this repeated wording fit every situation?',
      word + ' · ' + stats.lines + ' lines',
    );
  }
  return findings;
}

export function auditContext(blocks: Block[], source?: CardSource) {
  const narrator = blocks.some((b) => b.type === 'Narrator');
  const pieces = blocks.filter((b) => b.keep !== false);
  const shorts = pieces
    .filter((b) => paired(b, narrator) && !b.source?.foreign)
    .map((b) => {
      const draft = shortEntry(b);
      const saved = source?.shorts?.find((s) => s.group.toLowerCase() === draft.group!.toLowerCase());
      return {
        piece: b.name,
        draft: draft.content,
        saved: saved && saved.content !== draft.content ? saved.content : undefined,
      };
    });
  const labels = pieces.filter((b) => b.type === 'First message').map(openingName);
  return {
    openingsInOrder: labels,
    shorts,
    skippedLore: source?.skipped ?? 0,
    leadsToVerify: continuityCheck(blocks, source),
  };
}
