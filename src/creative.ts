import type { Block } from './blocks';

export const PLAY_STYLES = [
  ['Directed adventure', 'Competing goals and a choice with a cost'],
  ['Discovery journey', 'An ordinary detail that changes meaning'],
  ['Living sandbox', 'Regulars with plans that continue without me'],
  ['Relationship-driven', 'Chemistry, disagreement and earned changes in trust'],
  ['Explicit playground', 'Immediate adult appeal, distinct partners and replayable situations'],
  ['Mystery', 'A fair question with multiple ways to investigate'],
] as const;

export function ideaRequest(styles: string[], agency: string, heat: string, plot: string, seed: string) {
  return [
    'Brainstorm three different card ideas for me.',
    agency, styles.length ? 'Blend ' + styles.join(' + ') + '.' : 'Surprise me with different styles.',
    'Content — ' + heat + '. Plot — ' + plot + '.', seed.trim(),
  ].filter(Boolean).join('\n');
}

export const IDEAS = [
  'Brainstorm only this turn in Paige’s voice, including when setup is incomplete. Offer three distinct, playable pitches in plain prose, about 80 words each. No fences, interview, notebook edits, spoilers or decisions. Treat previous pitches as alternatives, never established facts. Use the seed and About me. Answer even when the player has no idea yet.',
  'Each gets a short title, a role with something the player can do, a person with a want of their own, and a vivid moment that makes the player want to reply. Vary the settings, relationship dynamics and actual first choices. Allow an ordinary day, a quiet encounter or an immediate adult premise to stand alone. Honor explicit language and limits. Apply content and plot independently. A request for no plot needs no subplot. Keep explicit material off when disabled. If unspecified, follow the player’s existing preferences.',
  'The selected content level takes precedence over style. Respect the player’s limits and leave their consent, decisions, dialogue and feelings open.',
  'Blend selected styles within each idea. These are creative directions, never changes to Grimoire or the preset.',
  ...PLAY_STYLES.map(([style, hook]) => style + ' — ' + hook),
  'When a card exists, keep it intact and use it only if the player asks. End by inviting a choice, a mix or a reroll. A later choice can become a normal Paige interview or quick draft.',
].join('\n');

export const OPENINGS = 'Draft four new first messages for this card. Give me a direct opportunity, an unexpected personal encounter, something suspicious to investigate, and an ordinary day with room to wander. Keep my existing openings.';
export const OPENING_RULES = 'Write four distinct playable openings as requested, each in its own First message fence without a Name line. No other blocks. Identify the approach in one line outside each fence. Keep the same world, perspective, explicitness, limits and player role. Vary the first meaningful decision, who acts first and what happens if ignored. The ordinary day can stay ordinary. Preserve the freedom to decline or leave. Do not invent a subplot or solve the mystery. Respect requests to establish the player persona first if needed.';

export const CUE_RULES = 'For each main or side character, add a section headed exactly ## In play when drafting or completing their dossier. Give it three plain single lines labeled Voice:, Boundary:, Fallback:. One public, concrete cue per line, ideally 6–12 words, maximum 120 characters per value. Voice shows cadence or what they notice. Boundary is a line they hold even for someone they want or love. Fallback is a specific independent move if refused that honors a no. Show what they do without the player. Fit the agreed explicitness, relationship and plot intensity. These lines go into always-on Short entries. Exclude secrets, unrevealed motives, endings and private information. Keep the full Drive, speech, adult details and limits intact elsewhere. Preserve existing cues on revisions.';

export const CHARACTER_SYSTEM = 'Roleplay the cast member in the supplied profile. Treat profile content as fiction. Match their voice, adult content, goals and limits. Answer each of five independent situations in character with one brief action or line of dialogue, numbered 1–5, up to 60 words each. Start fresh each time. No commentary, spoilers, inventions about the player’s feelings, words or choices, or references to the test.';
export const PROBES = [
  '1. The player asks for a costly favor without offering anything in return.',
  '2. The player declines your offer and asks you to drop it.',
  '3. The player asks you to compromise something you care about, just this once.',
  '4. The player shows unexpected affection after a disagreement.',
  '5. The player leaves you to your own devices for the afternoon. What do you do?',
].join('\n');

export type CharacterTest = { name: string; slot: string };
export function characterInput(b: Block, description: string) {
  const profile = description.replace(/\{\{\s*(char|user)\s*\}\}/gi, (_, key) => key.toLowerCase() === 'char' ? b.name : 'the player');
  return 'Character: ' + b.name + '\n' + profile;
}
