/** Bringing a card back to Paige: card → notebook pieces, and the notebook's changes → back to the card. No host calls here. */
import { longContent, personKeys, asLong, CAST_LABEL, fieldOf, PAIR_NOTE, paired, SHORT_LABEL, shortEntry, LOOKS_LABEL, looksEntry, LORE_TYPES, listOf, personaName, PLAYER_RULE, readLooksEntry, storyText, withAppearance, withoutAddedName, type Block, type BlockType, type CardField, type EntryPlan } from './blocks';
import { referenceFor, digest, type Reference } from './editorial';
import { uuid } from './safe-id';

/** The card fields Paige can fix besides the description and scenario, with the names she uses for them. */
export const FIELD_NAMES: Record<Exclude<CardField, 'description' | 'scenario'>, string> = {
  personality: 'Personality', mes_example: 'Example dialogue', system_prompt: 'System prompt', post_history_instructions: 'Post-history instructions',
};
const fieldByName = (name: string): CardField | undefined =>
  (Object.entries(FIELD_NAMES) as [CardField, string][]).find(([, label]) => label.toLowerCase() === name.trim().toLowerCase())?.[0];

export interface CardIn {
  creator?: string; creator_notes?: string; tags?: string[]; extensions?: unknown;
  id: string; name: string; description: string; personality: string; scenario: string; first_mes: string; mes_example: string;
  system_prompt: string; post_history_instructions: string; alternate_greetings: string[]; world_book_ids: string[];
}
export interface EntryIn { id: string; world_book_id: string; key: string[]; content: string; comment: string; constant: boolean; disabled: boolean; extensions: Record<string, unknown>; group_name?: string }

/** What the notebook remembers about the card it came from. */
export interface CardSource {
  reference?: Reference;
  signature?: string;
  characterId: string; name: string; bookIds: string[]; entryIds: string[]; greetings: string[];
  /** The lorebook Paige adds new entries to, once there is one. */
  paigeBookId?: string;
  /** A narrator card's cast list entry, which Paige keeps up to date herself, and its text when it was brought. */
  castEntryId?: string; cast?: string;
  /** Short halves of Short/Long pairs, by group: Paige rebuilds them from the notebook like the cast list. */
  shorts?: { id: string; group: string; content: string }[];
  /** The switched-off entry with everyone's full look, and its text when it was brought. */
  looksEntryId?: string; looks?: string;
  /** Entries left out because the lorebook was very big; they stay as they are. */
  skipped: number;
  broughtAt: number;
}

export const MAX_ENTRIES = 300;
const PAIGE_LABEL = /^\[(Main character|Side character|Scenario|Location|Item|Faction|History|Concept)\]\n/;
const ALWAYS = '(always on)';

/** A card as notebook pieces. Paige's own entries come back as the pieces they were; anyone else's are Lore pieces. */
export function cardToBlocks(card: CardIn, entries: EntryIn[], id: () => string = () => uuid(), now = Date.now()): { blocks: Block[]; source: CardSource } {
  const blocks: Block[] = [];
  const add = (type: BlockType, name: string, body: string, extra: Partial<Block> = {}) => {
    const text = body.replace(/\r/g, '').trim();
    if (!text) return;
    blocks.push({ id: id(), type, name: name.trim().slice(0, 120) || type, body: text, updatedAt: now, origin: text, ...extra });
  };
  const narrator = /^\s*\[Narrator\]\s*\n/.exec(card.description ?? '');
  if (narrator) add('Narrator', fieldOf(card.description, 'Name') || card.name, card.description.slice(narrator[0].length), { source: { field: 'description' } });
  else add('Main character', fieldOf(card.description, 'Name') || card.name, card.description, { source: { field: 'description' } });
  add('Scenario', 'Scenario', card.scenario, { source: { field: 'scenario' } });
  for (const [field, label] of Object.entries(FIELD_NAMES) as [CardField, string][]) add('Card field', label, String(card[field as keyof CardIn] ?? ''), { source: { field } });
  const greetings = [card.first_mes, ...(card.alternate_greetings ?? [])].map(g => (g ?? '').replace(/\r/g, '').trim()).filter(Boolean);
  greetings.forEach((g, i) => add('First message', `First message ${i + 1}`, g, { keep: true }));
  // The cast list isn't a piece: Paige rebuilds it from the people in the notebook.
  const castEntry = entries.find(e => !e.disabled && !!e.extensions?.paige && e.content.startsWith(CAST_LABEL));
  // The full looks live in a switched-off entry; they go back into each person's piece so Paige (and LumiCast) see them whole.
  const looksStore = entries.find(e => !!e.extensions?.paige && e.content.startsWith(LOOKS_LABEL));
  const fullLooks = readLooksEntry(looksStore?.content ?? '');
  // Short halves of pairs aren't pieces either: they're rebuilt from the full piece.
  const shortEntries = entries.filter(e => !e.disabled && !!e.extensions?.paige && e.content.startsWith(SHORT_LABEL));
  const live = entries.filter(e => !e.disabled && e !== castEntry && !shortEntries.includes(e) && !(!!e.extensions?.paige && e.content.startsWith(LOOKS_LABEL)));
  const used = live.slice(0, MAX_ENTRIES);
  for (const entry of used) {
    const mine = !!entry.extensions?.paige && PAIGE_LABEL.test(entry.content);
    if (mine) {
      const type = PAIGE_LABEL.exec(entry.content)![1] as BlockType;
      const body = entry.content.replace(PAIGE_LABEL, '');
      const name = fieldOf(body, 'Name') || entry.comment.replace(/^.*?·\s*/, '').replace(/\s*\((?:Long|Short)\)\s*$/i, '') || entry.key[0] || type;
      add(type, name, body, { source: { entryId: entry.id, bookId: entry.world_book_id, keys: entry.key } });
    } else {
      const name = entry.comment.trim() || entry.key[0] || 'Entry';
      const head = `Name: ${name}\nTrigger words: ${entry.constant ? ALWAYS : entry.key.join(', ')}`;
      add('Lore', name, `${head}\n\n${entry.content}`, { source: { entryId: entry.id, bookId: entry.world_book_id, foreign: true, keys: entry.key } });
    }
  }
  for (const b of blocks) if ((b.type === 'Main character' || b.type === 'Side character') && fullLooks.has(b.name.toLowerCase())) {
    b.body = withAppearance(b.body, fullLooks.get(b.name.toLowerCase())!); b.origin = b.body;
  }
  const paigeBook = entries.find(e => e.extensions?.paige)?.world_book_id;
  return {
    blocks,
    source: { reference: referenceFor(card), signature: digest([card.name,card.description,card.scenario,card.personality,card.mes_example,card.system_prompt,card.post_history_instructions,greetings,card.world_book_ids,entries]), characterId: card.id, name: card.name, bookIds: [...card.world_book_ids], entryIds: used.map(e => e.id), greetings, skipped: live.length - used.length, broughtAt: now, ...(paigeBook ? { paigeBookId: paigeBook } : {}), ...(castEntry ? { castEntryId: castEntry.id, cast: castEntry.content } : {}), ...(shortEntries.length ? { shorts: shortEntries.map(e => ({ id: e.id, group: e.group_name || e.comment.replace(/\s*\(Short\)\s*$/i, ''), content: e.content })) } : {}), ...(looksStore ? { looksEntryId: looksStore.id, looks: looksStore.content } : {}) },
  };
}

/** A notebook piece as a lorebook entry, in Paige's usual layout, or back in the original layout for someone else's entry. */
export function entryFor(block: Block, narratorCard = false, blocks: Block[] = []): EntryPlan & { foreign: boolean } {
  const entry = plainEntry(block, narratorCard, blocks);
  return !entry.foreign && paired(block, narratorCard) ? { ...asLong(entry, block), foreign: false } : entry;
}
function plainEntry(block: Block, narratorCard: boolean, blocks: Block[]): EntryPlan & { foreign: boolean } {
  if (block.type === 'Lore' || block.source?.foreign) {
    let body = block.body.replace(/\r/g, '');
    const triggers = fieldOf(body, 'Trigger words');
    // The Name and Trigger words lines were added to show the entry to Paige; they come off again.
    body = body.replace(/^[ \t]*[*_]*Name[*_]*[ \t]*:.*\n?/im, '').replace(/^[ \t]*[*_]*Trigger words[*_]*[ \t]*:.*\n?/im, '').trim();
    // The human-readable header is lossy for regexes, commas and long lists.
    // Keep the actual key array verbatim on a prose-only revision.
    if (block.source?.foreign && block.origin && block.source.keys && triggers === fieldOf(block.origin,'Trigger words')) {
      return {comment:block.name, key:block.source.keys, content:body, constant:triggers===ALWAYS, foreign:true};
    }
    const always = triggers.trim().toLowerCase() === ALWAYS;
    const key = always ? [] : listOf(triggers).slice(0, 24);
    return { comment: block.name, key: key.length || always ? key : [block.name], content: body, constant: always, foreign: true };
  }
  if (block.type === 'Main character' || block.type === 'Side character') {
    const key = personKeys(block, blocks);
    // Preserve existing custom keys when the user hasn't changed the aliases.
    if (block.source?.keys && block.origin && fieldOf(block.origin, 'Aliases') === fieldOf(block.body, 'Aliases') &&
        fieldOf(block.origin, 'Name') === fieldOf(block.body, 'Name')) {
      for (const k of block.source.keys) if (!key.includes(k)) key.push(k);
    }
    return { comment: `${block.type} · ${block.name}`, key, content: longContent(block), constant: block.type === 'Main character' && !narratorCard, foreign: false };
  }
  if (block.type === 'Scenario') return { comment: 'Scenario (more)', key: [], content: longContent(block), constant: true, foreign: false };
  const triggers = listOf(fieldOf(block.body, 'Trigger words'));
  return { comment: `${block.type} · ${block.name}`, key: (triggers.length ? triggers : [block.name]).slice(0, 16), content: `[${block.type}]\n${block.body}`, constant: false, foreign: false };
}

const ENTRY_TYPES: BlockType[] = ['Side character', 'Lore', ...LORE_TYPES];
export const changed = (b: Block) => b.origin === undefined || withoutAddedName(b) !== withoutAddedName({ ...b, body: b.origin });

export interface FixPlan {
  /** Only the card fields that changed. */
  patch: Partial<Record<CardField, string>> & { first_mes?: string; alternate_greetings?: string[] };
  updates: { entryId: string; plan: EntryPlan }[];
  /** Pieces deleted from the notebook: their entries are switched off, not deleted, in case the lorebook is shared. */
  disable: string[];
  create: EntryPlan[];
  persona: { name: string; title: string; description: string } | null;
  notes: string[];
  /** Plain list of what will change, for the panel. */
  summary: string[];
}

export function planFix(blocks: Block[], source: CardSource, preserve = false): FixPlan {
  const notes: string[] = [], summary: string[] = [];
  const narratorCard = blocks.some(b => b.type === 'Narrator');
  const patch: FixPlan['patch'] = {};
  const updates: FixPlan['updates'] = [], create: EntryPlan[] = [];
  const fromField = (field: CardField) => blocks.find(b => b.source?.field === field);
  // Card fields
  for (const field of ['description', 'scenario', ...Object.keys(FIELD_NAMES)] as CardField[]) {
    const block = fromField(field);
    if (block && changed(block)) { patch[field] = block.type === 'Narrator' ? `[Narrator]\n${withoutAddedName(block)}` : storyText(block.type, withoutAddedName(block)); summary.push(`card ${field === 'description' ? 'description' : field === 'scenario' ? 'scenario' : FIELD_NAMES[field as keyof typeof FIELD_NAMES].toLowerCase()}`); }
  }
  const hadDescription = !!fromField('description'), hadScenario = !!fromField('scenario');
  for (const block of blocks.filter(b => !b.source)) {
    if (block.type === 'Narrator') {
      // A new narrator takes over the description; a main character who was there moves to an always-on entry.
      if (patch.description === undefined || fromField('description')?.type !== 'Narrator') {
        const was = fromField('description');
        patch.description = `[Narrator]\n${block.body.trim()}`; summary.push('card description (now a narrator card)');
        if (was?.type === 'Main character') { create.push(entryFor({ ...was, body: withoutAddedName(was) }, true, blocks)); summary.push(`new lorebook entry: ${was.name}`); }
      } else notes.push('There is already a narrator, so the second one was left out.');
    } else if (block.type === 'Main character') {
      if (!hadDescription && patch.description === undefined) { patch.description = storyText('Main character', block.body).trim(); summary.push('card description'); }
      else { create.push(entryFor(block, narratorCard, blocks)); summary.push(`new lorebook entry: ${block.name}`); }
    } else if (block.type === 'Scenario') {
      if (!hadScenario && patch.scenario === undefined) { patch.scenario = block.body.trim(); summary.push('card scenario'); }
      else { create.push(entryFor(block, narratorCard, blocks)); summary.push('new lorebook entry: more scenario'); }
    } else if (block.type === 'Card field') {
      const field = fieldByName(block.name);
      if (field) { patch[field] = withoutAddedName(block); summary.push(`card ${FIELD_NAMES[field as keyof typeof FIELD_NAMES].toLowerCase()}`); }
      else notes.push(`“${block.name}” isn’t a card field Paige can fill, so it was left out.`);
    } else if (ENTRY_TYPES.includes(block.type)) { create.push(entryFor(block, narratorCard, blocks)); summary.push(`new lorebook entry: ${block.name}`); }
  }
  // Greetings, in order
  const greetings = blocks.filter(b => b.type === 'First message' && b.keep !== false).map(b => b.body.trim()).filter(Boolean);
  if (greetings.join('\u0000') !== source.greetings.join('\u0000')) {
    patch.first_mes = greetings[0] ?? ''; patch.alternate_greetings = greetings.slice(1);
    summary.push('greetings');
    if (!greetings.length) notes.push('No first message is kept, so new chats will start empty.');
  }
  // Lorebook entries that came from the card
  const present = new Set<string>();
  for (const block of blocks) {
    const entryId = block.source?.entryId;
    if (!entryId) continue;
    present.add(entryId);
    if (changed(block)) { updates.push({ entryId, plan: entryFor(block, narratorCard, blocks) }); summary.push(`lorebook entry: ${block.name}`); }
  }
  const disable = source.entryIds.filter(id => !present.has(id));
  // Short halves follow their full pieces: made when missing, rewritten when they'd say something else, switched off when the piece is gone.
  // A piece from before pairs (no short yet) gets its entry rewritten too, so it becomes the long half.
  const shorts = new Map((source.shorts ?? []).map(s => [s.group.toLowerCase(), s]));
  const kept = new Set<string>();
  let pairsMade = false;
  for (const block of blocks) {
    if (!paired(block, narratorCard) || block.source?.foreign) continue;
    const plan = shortEntry(block), had = shorts.get(plan.group!.toLowerCase());
    // A targeted rework must not migrate unrelated lore or refresh a hand-edited short.
    if (preserve && block.source?.entryId && !changed(block)) {
      if (had) kept.add(had.id);
      continue;
    }
    if (had) {
      // Augment older Paige pairs without dropping hand-added trigger words.
      const stored = block.source?.keys;
      if (block.source?.entryId && stored && !changed(block) && block.type !== 'Location') {
        const first = block.name.split(/\s+/)[0];
        if (!stored.some(k => k.toLowerCase() === first.toLowerCase()) && !personKeys(block, []).includes(first) && personKeys(block, blocks).includes(first)) {
          updates.push({ entryId: block.source.entryId, plan: { ...entryFor(block, narratorCard, blocks), key: [...stored, first] } });
          summary.push(`added trigger: ${first}`);
        }
      }
      kept.add(had.id); if (had.content !== plan.content) { updates.push({ entryId: had.id, plan }); summary.push(`short entry: ${block.name}`); } continue; }
    create.push(plan); pairsMade = true; summary.push(`new short entry: ${block.name}`);
    const entryId = block.source?.entryId;
    if (entryId && !changed(block)) { updates.push({ entryId, plan: entryFor(block, narratorCard, blocks) }); summary.push(`lorebook entry: ${block.name} (now the long one)`); }
  }
  for (const s of source.shorts ?? []) if (!kept.has(s.id) && (!preserve || source.entryIds.some(id => !present.has(id)))) disable.push(s.id);
  if (pairsMade) notes.push(PAIR_NOTE);
  // The old always-on cast list is replaced by the people's short entries.
  if (!preserve && source.castEntryId) { disable.push(source.castEntryId); summary.push('cast list switched off (the short entries replace it)'); }
  const looks = !preserve || blocks.some(b => (b.type === 'Main character' || b.type === 'Side character') && changed(b))
    ? looksEntry(blocks) : '';
  const looksPlan: EntryPlan = { comment: 'Looks for pictures (switched off)', key: [], content: looks, constant: false, disabled: true };
  if (source.looksEntryId) { if (looks && looks !== source.looks) { updates.push({ entryId: source.looksEntryId, plan: looksPlan }); summary.push('looks for pictures'); } }
  else if (looks) { create.push(looksPlan); summary.push('new switched-off entry: looks for pictures'); }
  if (disable.length) summary.push(`${disable.length} lorebook ${disable.length === 1 ? 'entry' : 'entries'} switched off`);
  // Persona, made the same way as for a new card
  const personaBlock = blocks.find(b => b.type === 'Persona');
  const realName = personaBlock ? personaName(personaBlock) : '';
  if (personaBlock && !realName) notes.push('Your persona doesn’t have a real name yet (it says {{user}}), so it wasn’t made. Give it a name in the notebook first.');
  const persona = personaBlock && realName ? { name: realName, title: source.name, description: `${storyText('Persona', personaBlock.body).trim().replace(/\{\{\s*user\s*\}\}/gi, realName)}\n\n${PLAYER_RULE}` } : null;
  return { patch, updates, disable, create, persona, notes, summary };
}
