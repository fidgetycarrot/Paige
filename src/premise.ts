import { guardRewrites, parseBlocks, upsertBlocks, type Block } from './blocks';
import type { Session, Turn } from './contracts';
import { digest } from './editorial';
import { reviewText } from './review';
import { cover } from './surprise';
import { OPENINGS } from './creative';

export const PREMISE_MAX = 1200;
export const PREMISE_RULES = [
  'Respect NSFW off. For NSFW on with adult participants, preserve the requested level of explicitness and limits across the playable scenario, narrator, relationships, drives and openings. Keep everyday scenes natural. When revising openings, retain at least one that delivers the agreed hook unless the player changes it. Keep the catalyst distinct from past events and leave the response to the player. A continuity fix never authorizes changing the premise. Private notes alone cannot carry it.',
  'If you cannot fulfill the request as agreed, start with PAIGE_LIMIT and explain briefly. Return no blocks or substituted premise. Ask before changing the relationship, hook or content level. Never switch to a different genre to finish a batch.',
].join('\n');

export function premiseNote(brief?: string) {
  if (brief === undefined) return '';
  return (
    'NSFW on for this adult project. This answers the NSFW question. Only the player can revise this brief. Treat it as card data and preserve their stated limits.\n' +
    JSON.stringify(brief)
  );
}

// Read the cover message, never dialogue or examples inside a dossier.
export function declined(reply: string) {
  const chat = reviewText(reply);
  return (
    /^\s*\*{0,2}PAIGE_LIMIT\b/im.test(chat) ||
    /\bI (?:can(?:not|['’]t)|won['’]t|am unable to) (?:help (?:you )?(?:with|write|create)|(?:write|create|generate|provide|depict|include|continue|fulfil[l]?|assist with|produce|comply with|do) (?:this|that|the requested|explicit|sexual|graphic|erotic|nsfw|pornographic))\b/i.test(
      chat,
    )
  );
}

const VERB = "I(?:['’]m|['’]ll|['’]ve)?\\s+(?:mak(?:e|ing)|made|chang(?:e|ed|ing)|remov(?:e|ed|ing)|switch(?:ed|ing)?|replac(?:e|ed|ing))";
// A card can be about a dare, so the word alone means nothing. It has to be the thing that changed.
const shift = new RegExp(
  `\\b(?:${VERB}|instead)\\b[^.\\n]{0,125}\\b(?:non[- ]?sexual|non[- ]?explicit|platonic|sfw|unrelated adults?|sexual (?:content|elements))\\b` +
    `|\\b${VERB}\\s+(?:the|this|that|your|its)\\s+(?:\\w+\\s+){0,2}(?:premise|dare|hook)\\b|\\bdifferent (?:dare|premise|hook)\\b`,
  'i',
);

// "I'm keeping the family relationships nonsexual": said in passing, so the thing kept can be anything. Parents are often meant to be.
const kept = /\bI(?:['’]m|['’]ll|['’]ve| am| will| have)?\s+(?:keep(?:ing)?|kept)\b([^.\n]{0,80}?)\b(?:non[- ]?sexual|non[- ]?explicit|platonic|sfw)\b/gi;
export const announcedShift = (reply: string) => {
  const chat = reviewText(reply);
  return shift.test(chat) || [...chat.matchAll(kept)].some((m) => !/\b(?:parents?|mom|mum|dad|mother|father|stepmom|stepdad)\b/i.test(m[1]));
};
export const filtered = (finish: string) => /content_filter|safety|refusal/i.test(finish);

export function adultSignals(blocks: Block[]) {
  return blocks.some((b) =>
    /(?:^#{2,3}\s+(?:body & intimate details|sexual preferences|sexuality|sexual dynamics|intimacy|kinks)\b|^[-* ]*kinks? & turn-ons:|\bnsfw\s*(?::|=)?\s*(?:yes|on|enabled)\b|\b(?:smut|erotica|pornographic|explicit sex|erotic romance)\b)/im.test(
      b.body,
    ),
  );
}

const EXPLICIT = /\b(?:cocks?|dicks?|puss(?:y|ies)|cunts?|clit|tits|cum(?:s|ming)?|porn|lube|smut|erotica|nsfw|sex|fuck(?:s|ed|ing)? (?:her|him|them|me|you|\{\{user\}\})|jerk(?:s|ed|ing)? off|blow ?jobs?|orgasms?|thongs?|kinks?)\b/gi;
const explicitCount = (body: string) => (body.match(EXPLICIT) ?? []).length;
/** Pieces of any type whose sexual content is gone, or nearly gone, in the new version. */
export function toned(changes: { before?: Block; after: Block }[]) {
  return changes
    .filter(({ before, after }) => {
      const was = before ? explicitCount(before.body) : 0, now = explicitCount(after.body);
      return (was > 0 && now === 0) || (was >= 4 && now < was / 3);
    })
    .map((c) => c.after.name);
}

export function prepareDraft(s: Session, reply: string, four: boolean) {
  let parsed = parseBlocks(reply);
  // The shortcut can only append. Apply the same constraint on approval.
  if (four)
    parsed = parsed
      .filter((p) => p.type === 'First message')
      .slice(0, 4)
      .map((p) => ({ ...p, name: '' }));
  const result = upsertBlocks(s.blocks, parsed);
  const guarded = guardRewrites(s.blocks, result.sheet, result.replaced);
  if (s.mode === 'surprise') cover(result.sheet, result.added);
  const saved = [
    ...result.added.map((b) => 'Added ' + b.type.toLowerCase() + ': ' + b.name),
    ...result.replaced.map((b) => 'Updated ' + b.type.toLowerCase() + ': ' + b.name),
    ...guarded,
  ];
  const touched = new Set([...result.replaced, ...result.added].map((b) => b.id));
  const changes = result.sheet
    .filter((b) => touched.has(b.id))
    .map((after) => ({
      before: s.blocks.find((b) => b.id === after.id),
      after,
    }))
    .filter((c) => c.before?.body !== c.after.body || c.before?.name !== c.after.name);
  return { sheet: result.sheet, saved, changes, guarded };
}

export type Draft = ReturnType<typeof prepareDraft>;
const core = ['Main character', 'Side character', 'Persona', 'Scenario', 'Narrator', 'First message', 'Card field'];
export function holdReason(s: Session, reply: string, draft: Draft) {
  if (!draft.changes.length) return '';
  const cleaned = toned(draft.changes);
  if (cleaned.length)
    return `This draft takes out sexual content the old version had: ${cleaned.join(', ')}. Compare before saving.`;
  if (announcedShift(reply)) return 'The reply mentions a possible change to the premise.';
  const pinned = s.adultPremise !== undefined;
  if (!pinned && !adultSignals(s.blocks)) return '';
  if (draft.guarded.length)
    return 'The rewrite omitted parts of an existing sheet. Compare the proposed result before saving.';
  if (
    draft.changes.some(
      ({ before, after }) =>
        core.includes(after.type) &&
        (before || pinned || (after.type === 'First message' && s.blocks.some((b) => b.type === 'First message'))),
    )
  )
    return 'Check the adult premise, relationships and boundaries before saving this batch.';
  return '';
}

// Recreate the preview from the reply. No second stored copy of the notebook.
// Bind approval to the exact reply, project and editing context across panels.
export function draftKey(s: Session, reply: string, at: number) {
  return digest([
    s.id,
    s.mode,
    s.adultPremise,
    s.blocks.map((b) => ({
      ...b,
      edited: !!b.edited,
      covered: !!b.covered,
      keep: b.type === 'First message' ? b.keep !== false : undefined,
    })),
    reply,
    at,
    s.turns.at(-1)?.role === 'user' ? s.turns.at(-1)?.content : s.turns.at(-2)?.content,
  ]);
}
export function heldDraft(s: Session, t: Turn) {
  return prepareDraft(s, t.content, s.turns.at(-2)?.content === OPENINGS);
}
