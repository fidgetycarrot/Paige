import { uuid } from './safe-id';
/** Reading Paige's finished blocks out of her replies, keeping the Sheet, and laying the Sheet out as a card. No host calls here. */

export const BLOCK_TYPES = ['Narrator', 'Main character', 'Side character', 'Scenario', 'Location', 'Item', 'Faction', 'History', 'Concept', 'Lore', 'Card field', 'Persona', 'First message', 'Notes'] as const;
/** Paige's own working notes: kept in the notebook so she remembers them, never saved to the card. */
export const NOTE_TYPES: BlockType[] = ['Notes'];
export type BlockType = typeof BLOCK_TYPES[number];
export type Mode = 'full' | 'quick' | 'surprise';
export const modeOf = (v: unknown): Mode => v === 'quick' || v === 'surprise' ? v : 'full';
export const LORE_TYPES: BlockType[] = ['Location', 'Item', 'Faction', 'History', 'Concept'];

export interface Block {
  id: string;
  type: BlockType;
  name: string;
  /** The sheet text without the label line. */
  body: string;
  updatedAt: number;
  /** First messages only: whether it goes on the card. */
  keep?: boolean;
  /** True once the user changed it on the Sheet. */
  edited?: boolean;
  /** Kept out of sight so the player can find it out in play. They can open it any time. */
  covered?: boolean;
  /** Where a piece of a card brought back to Paige lives in Lumiverse, so a fix goes back to the same place. */
  source?: BlockSource;
  /** The text as it was when the card was brought in; anything different is a change to save. */
  origin?: string;
}
export type CardField = 'description' | 'scenario' | 'personality' | 'mes_example' | 'system_prompt' | 'post_history_instructions';
export interface BlockSource { field?: CardField; entryId?: string; bookId?: string; foreign?: boolean; keys?: string[] }

const LABELS: Record<string, BlockType> = {
  'main character': 'Main character', 'main': 'Main character', 'character': 'Main character',
  'narrator': 'Narrator', 'narrator card': 'Narrator', 'game master': 'Narrator',
  'notes': 'Notes', 'note': 'Notes', 'diagnosis notes': 'Notes', 'diagnosis': 'Notes', 'cast map': 'Notes',
  'side character': 'Side character', 'side': 'Side character', 'npc': 'Side character',
  'scenario': 'Scenario',
  'location': 'Location', 'item': 'Item', 'faction': 'Faction', 'history': 'History', 'history event': 'History', 'event': 'History', 'concept': 'Concept',
  'persona': 'Persona', 'user persona': 'Persona',
  'lore': 'Lore', 'lore entry': 'Lore', 'lorebook entry': 'Lore', 'entry': 'Lore',
  'card field': 'Card field', 'field': 'Card field',
  'first message': 'First message', 'greeting': 'First message', 'opening message': 'First message', 'alternate greeting': 'First message',
};

/** "**Side character:**", "## Location", "Block: Item", "First message 2" all count. */
export function labelOf(line: string): BlockType | null {
  let text = line.trim().replace(/^[#>*_\s]+|[*_\s:]+$/g, '').replace(/^(?:block|type)\s*[:\-–—]\s*/i, '').trim().toLowerCase();
  text = text.replace(/\s*(?:block)$/, '').replace(/\s*(?:#?\d+|\(\d+\))$/, '').replace(/\s*[:\-–—].*$/, '').trim();
  return LABELS[text] ?? null;
}

const nameLine = /^[ \t]*[*_]*Name[*_]*[ \t]*:[*_]*[ \t]*(.+?)[ \t]*$/im;
export function fieldOf(body: string, label: string): string {
  const re = new RegExp(`^[ \\t]*[*_]*${label.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')}[*_]*[ \\t]*:[*_]*[ \\t]*(.+?)[ \\t]*$`, 'im');
  return re.exec(body)?.[1]?.trim() ?? '';
}
export function listOf(value: string): string[] {
  const seen = new Set<string>();
  return value.split(/[,;\/]/).map(v => v.replace(/^["'“”]+|["'“”.]+$/g, '').trim()).filter(v => v && !/^(?:none|n\/a|-)$/i.test(v) && !seen.has(v.toLowerCase()) && seen.add(v.toLowerCase()));
}

export interface ParsedBlock { type: BlockType; name: string; body: string }

/** Every labeled code block in a reply, in order. Unlabeled fences (sample lines, anything else) are left alone. */
const CLOSED_FENCES = /(^|\n)[ \t]*(```+|~~~+)([^\n]*)\n([\s\S]*?)\n[ \t]*\2[ \t]*(?=\n|$)/g;
const REMEMBER = /^[ \t]*[*_#]*[ \t]*remember[ \t]*[*_:]*[ \t]*$/i;
/** Is this fenced piece a line Paige suggests remembering, rather than a notebook piece? */
export function isRemember(info: string, body: string): boolean {
  return REMEMBER.test(info) || (!info.trim() && REMEMBER.test(body.split('\n').find(l => l.trim()) ?? ''));
}
/** The lines Paige suggests adding to the about-me note, from finished Remember pieces. */
export function rememberLines(reply: string): string[] {
  const lines: string[] = [];
  for (const m of reply.matchAll(CLOSED_FENCES)) {
    if (!isRemember(m[3], m[4])) continue;
    const body = m[3].trim() ? m[4] : m[4].replace(/^\s*[^\n]*\n?/, '');
    const line = body.replace(/\s+/g, ' ').replace(/^[-*•]\s*/, '').trim();
    if (line) lines.push(line.slice(0, 240));
  }
  return lines;
}

/** A piece Paige started but never closed, because the reply ended first. Returns its first line, or null. */
export function unfinishedPiece(reply: string): string | null {
  const rest = reply.replace(CLOSED_FENCES, '\n');
  const open = /(^|\n)[ \t]*(```+|~~~+)([^\n]*)\n([\s\S]*)$/.exec(rest);
  if (!open) return null;
  const info = open[3].trim() || (open[4].split('\n').find(l => l.trim()) ?? '').trim();
  const name = fieldOf(open[4], 'Name');
  return [info, name].filter(Boolean).join(': ').slice(0, 120) || 'a piece';
}

export function parseBlocks(reply: string): ParsedBlock[] {
  const found: ParsedBlock[] = [];
  for (const match of reply.matchAll(CLOSED_FENCES)) {
    const info = match[3].trim();
    let content = match[4].replace(/\r/g, '');
    let type = info ? labelOf(info) : null;
    let rawLabel = info;
    if (!type) {
      const lines = content.split('\n');
      const first = lines.findIndex(l => l.trim());
      if (first < 0) continue;
      rawLabel = lines[first];
      type = labelOf(lines[first]);
      if (!type) continue;
      content = lines.slice(first + 1).join('\n');
    }
    let body = content.trim();
    if (!body) continue;
    // A first message only carries a Name line when it's replacing one ("Name: First message 2"); the line isn't part of the message.
    const firstName = type === 'First message' ? /^[ \t]*[*_]*Name[*_]*[ \t]*:[*_]*[ \t]*(First message[^\n]*?)[ \t]*\n/i.exec(body) : null;
    if (firstName) body = body.slice(firstName[0].length).trim();
    if (!body) continue;
    const defaultNoteName = type === 'Notes' && /cast\s+map/i.test(rawLabel) ? 'Cast map' : type;
    const name = type === 'Scenario' ? (fieldOf(body, 'Name') || 'Scenario') : type === 'First message' ? (firstName?.[1].replace(/[*_]+/g, '').trim() ?? '') : (nameLine.exec(body)?.[1]?.replace(/[*_]+/g, '').trim() ?? '');
    found.push({ type, name: name.slice(0, 120) || (type === 'First message' ? '' : defaultNoteName), body });
  }
  return found;
}

// Only compact confirmed saves in the model's copy. A reply may also contain
// unsaved drafts, unrelated code, or a final fence cut off mid-piece.
export function withoutSavedPieces(reply: string, saved: string[]): string {
  const remaining = saved.map(line => line.replace(/^(Added|Updated) /i, ''));
  return reply.replace(CLOSED_FENCES, (block, prefix) => {
    const piece = parseBlocks(block)[0];
    if (!piece) return block;
    const kind = piece.type.toLowerCase() + ': ';
    // New greetings get numbered by the notebook, even if the draft had a Name.
    const index = remaining.findIndex(line => piece.type === 'First message'
      ? line.startsWith(kind) : line === kind + piece.name);
    if (index < 0) return block;
    remaining.splice(index, 1);
    return prefix + '[Saved in the notebook: ' + piece.type + ']';
  });
}

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** A greeting is replaced only when its name identifies a single existing opening. Returns what changed, for the chat. */
export function upsertBlocks(sheet: Block[], parsed: ParsedBlock[], now = Date.now(), id: () => string = () => uuid()): { sheet: Block[]; added: Block[]; replaced: Block[] } {
  const next = sheet.map(b => ({ ...b }));
  const added: Block[] = [], replaced: Block[] = [];
  for (const p of parsed) {
    let name = p.name;
    if (p.type !== 'First message') {
      // There is one scenario per story; a second Scenario block is a revision.
      const index = next.findIndex(b => b.type === p.type && (p.type === 'Scenario' || same(b.name, p.name)));
      if (index >= 0) {
        next[index] = { ...next[index], name: p.name, body: p.body, updatedAt: now, edited: false };
        replaced.push(next[index]);
        continue;
      }
    } else {
      // Some older notebooks contain different greetings under the same label.
      // Never overwrite an arbitrary one when Paige refers to an ambiguous name.
      const matches = p.name ? next.filter(b => b.type === 'First message' && same(b.name, p.name)) : [];
      const index = matches.length === 1 ? next.indexOf(matches[0]) : -1;
      if (matches.length > 1) name = '';
      if (index >= 0) {
        next[index] = { ...next[index], body: p.body, updatedAt: now, edited: false };
        replaced.push(next[index]);
        continue;
      }
      if (next.some(b => b.type === 'First message' && b.body.trim() === p.body.trim())) continue;
    }
    if (p.type === 'First message' && !name) {
      let index = next.filter(b => b.type === 'First message').length + 1;
      do { name = 'First message ' + index++; }
      while (next.some(b => b.type === 'First message' && same(b.name, name)));
    }
    const block: Block = { id: id(), type: p.type, name: name || p.type, body: p.body, updatedAt: now, ...(p.type === 'First message' ? { keep: true } : {}) };
    next.push(block);
    added.push(block);
  }
  return { sheet: next, added, replaced };
}

/** A piece as Paige sees it. Pieces whose text has no Name line (from a card she didn't make) get one, so she can refer to them. */
export function fence(block: Block): string {
  const body = block.body.trim();
  const named = block.type === 'Scenario' || nameLine.test(body) || (block.type === 'First message' && !block.source && !block.origin);
  return '```\n' + block.type + '\n' + (named ? '' : `Name: ${block.name}\n`) + body + '\n```';
}

/** Takes off a Name line Paige put on top of text that didn't have one, so it doesn't leak into the card. */
export function withoutAddedName(block: Block): string {
  const body = block.body.trim();
  const had = block.origin !== undefined && nameLine.test(block.origin.split('\n')[0] ?? '');
  if (had || block.type === 'Main character' && block.origin === undefined) return body;
  return body.replace(/^[ \t]*[*_]*Name[*_]*[ \t]*:.*\n?/i, '').trim();
}

/** "## Appearance & vibe" sections, by title. */
// ── Nothing intimate goes missing in a rewrite ──
const INTIMATE = /intima|sexual|kink|turn-?ons?/i;
const REMOVED = /^\W*removed\W*$/i;
interface Part { title: string; text: string }
/** A sheet as its opening lines plus each "## Section", in order, with nothing changed. */
function splitSheet(body: string): { top: string; parts: Part[] } {
  const bits = body.split(/^(?=[ \t]*#{2,3}[ \t]+\S)/m);
  const top = /^[ \t]*#{2,3}[ \t]/.test(bits[0] ?? '') ? '' : bits.shift() ?? '';
  return { top, parts: bits.map(text => ({ title: text.split('\n')[0].replace(/[#*_]+/g, '').trim(), text })) };
}
const inside = (text: string) => text.split('\n').slice(1).join('\n').trim();
/** "Label: ..." fields with the lines under each. */
function labelled(text: string): { label: string; text: string }[] {
  const out: { label: string; text: string }[] = [];
  for (const line of inside(text).split('\n')) {
    const m = /^[ \t]*[*_]*([A-Z][^:\n*_]{1,50})[*_]*:/.exec(line);
    if (m) out.push({ label: m[1].trim(), text: line });
    else if (out.length) out[out.length - 1].text += `\n${line}`;
  }
  return out.map(f => ({ ...f, text: f.text.trimEnd() }));
}
/**
 * A model rewriting a person sometimes leaves out their body or what they're into without saying so. This puts any
 * intimate section or field the old sheet had back, word for word, unless the new one marks it "(removed)".
 * `gone` lists other sections the rewrite left out; those are only reported.
 */
export function keepIntimate(before: string, after: string): { body: string; kept: string[]; gone: string[] } {
  const old = splitSheet(before), now = splitSheet(after), kept: string[] = [], gone: string[] = [];
  const at = (title: string) => now.parts.findIndex(p => same(p.title, title));
  old.parts.forEach((part, i) => {
    const found = at(part.title);
    if (!INTIMATE.test(part.title)) { if (found < 0 && inside(part.text)) gone.push(part.title); return; }
    if (found < 0) {
      if (!inside(part.text)) return;
      // Back where it was: after the nearest earlier section both sheets have.
      let place = 0;
      for (let j = i - 1; j >= 0; j--) { const k = at(old.parts[j].title); if (k >= 0) { place = k + 1; break; } }
      if (place > 0) now.parts[place - 1].text = now.parts[place - 1].text.replace(/\n*$/, '\n');
      now.parts.splice(place, 0, { title: part.title, text: part.text.replace(/\n*$/, '\n') });
      kept.push(part.title);
      return;
    }
    if (REMOVED.test(inside(now.parts[found].text))) return;
    const have = labelled(now.parts[found].text).map(f => f.label);
    for (const field of labelled(part.text)) {
      if (have.some(h => same(h, field.label)) || !field.text.slice(field.text.indexOf(':') + 1).trim()) continue;
      now.parts[found].text = `${now.parts[found].text.trimEnd()}\n${field.text}\n`;
      kept.push(field.label);
    }
  });
  // "(removed)" is a note to the app. It doesn't belong on the card.
  const parts = now.parts.filter(p => !REMOVED.test(inside(p.text)))
    .map(p => INTIMATE.test(p.title) ? { ...p, text: p.text.split('\n').filter(l => !/^[^:\n]{2,50}:\s*\(removed\)\s*$/i.test(l)).join('\n') } : p);
  return { body: (now.top + parts.map(p => p.text).join('')).trim(), kept, gone };
}
const SHEETS: BlockType[] = ['Main character', 'Side character', 'Persona'];
/** Runs keepIntimate over everything a reply rewrote, and says what it did in a line each. */
export function guardRewrites(before: Block[], sheet: Block[], replaced: Block[]): string[] {
  const notes: string[] = [];
  for (const r of replaced) {
    const old = before.find(b => b.id === r.id), now = sheet.find(b => b.id === r.id);
    if (!old || !now || !SHEETS.includes(now.type)) continue;
    const { body, kept, gone } = keepIntimate(old.body, now.body);
    now.body = body;
    if (kept.length) notes.push(`Kept from ${now.name}’s old sheet: ${kept.join(', ')}`);
    if (gone.length) notes.push(`No longer on ${now.name}’s sheet: ${gone.join(', ')}`);
  }
  return notes;
}
export function sections(body: string): Map<string, string> {
  const out = new Map<string, string>();
  const parts = body.split(/^[ \t]*#{2,3}[ \t]+(.+?)[ \t]*#*[ \t]*$/m);
  for (let i = 1; i < parts.length; i += 2) out.set(parts[i].replace(/[*_]+/g, '').trim().toLowerCase(), parts[i + 1].trim());
  return out;
}
function pick(body: string, titles: string[]): string[] {
  const all = sections(body);
  return titles.flatMap(title => {
    const key = [...all.keys()].find(k => k === title || k.replace(/\band\b/g, '&') === title || k.startsWith(title));
    const text = key ? all.get(key)!.trim() : '';
    return text ? [`## ${title.replace(/(^|\s)\S/g, c => c.toUpperCase())}\n${text}`] : [];
  });
}

const PLACEHOLDER = /^\s*\{\{\s*user\s*\}\}\s*$/i;
/** A persona's real name: its Name, else its Full name, as long as it isn't {{user}} or empty. */
export function personaName(block: Block): string {
  for (const value of [block.name, fieldOf(block.body, 'Full name')]) if (value.trim() && !PLACEHOLDER.test(value) && value.trim().toLowerCase() !== 'persona') return value.trim();
  return '';
}

/** role: how big a part they have, so Lumi Studio can put the leads first. Personas have none. */
export interface Look { name: string; aliases: string[]; kind: 'character' | 'persona'; role?: 'lead' | 'regular'; description: string }

/** What LumiCast needs to draw someone: who they are, what they look like. Clothes go in too; LumiCast keeps them apart. */
export function looksFrom(blocks: Block[]): Look[] {
  const looks: Look[] = [];
  for (const b of blocks) {
    const kind = b.type === 'Persona' ? 'persona' : 'character';
    const look = sections(b.body).has('appearance') || sections(b.body).has('appearance & vibe') ? 'appearance' : 'look';
    const parts = b.type === 'Main character' ? pick(b.body, ['identity', look === 'look' ? 'look' : 'appearance & vibe', 'body & intimate details'])
      : b.type === 'Side character' ? pick(b.body, ['identity', look])
      : b.type === 'Persona' ? pick(b.body, ['identity', look, 'body & intimate details'])
      : [];
    // Without a look section there is nothing to draw.
    if (!parts.some(p => !p.startsWith('## Identity'))) continue;
    // A persona with no real name yet can't be told apart in Lumi Studio, so it waits until it has one.
    const name = b.type === 'Persona' ? personaName(b) : b.name;
    if (!name) continue;
    const role = b.type === 'Main character' ? 'lead' as const : b.type === 'Side character' ? 'regular' as const : undefined;
    looks.push({ name, aliases: listOf(fieldOf(b.body, 'Aliases')).slice(0, 8), kind, ...(role ? { role } : {}), description: `${name} — appearance:\n\n${parts.join('\n\n').replace(/\{\{\s*user\s*\}\}/gi, name)}`.slice(0, 12_000) });
  }
  return looks;
}

/** The Identity lines that change a picture. Role, goal, attitude and the rest don't. */
const LOOK_IDENTITY = /^[ \t]*(?:[-*•][ \t]*)?[*_]*(?:full name|name|apparent age|age|gender|sex|pronouns|race|species|race \/ species|height)[*_]*[ \t]*:/i;

/** A short fingerprint of what a picture is drawn from: the look sections, plus only the Identity lines that matter. Formatting doesn't count. */
export function lookHash(look: Look): string {
  const text = look.description.split(/\n(?=##\s)/).map(part => /^##\s*identity\b/i.test(part)
    ? part.split('\n').filter(line => LOOK_IDENTITY.test(line)).join('\n')
    : part).join('\n').replace(/[*_`]+/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) { hash ^= text.charCodeAt(i); hash = Math.imul(hash, 0x01000193) >>> 0; }
  return hash.toString(16).padStart(8, '0');
}

/**
 * Who LumiCast hasn't seen (added) and whose look is different from what it last got (changed). What it last got is what
 * Paige sent it; for a card brought back to fix that Paige never sent, it's the card as it was brought in.
 */
export function lookStatus(blocks: Block[], sent: Record<string, string> = {}): { added: string[]; changed: string[] } {
  const before = new Map(looksFrom(blocks.filter(b => b.origin !== undefined).map(b => ({ ...b, body: b.origin! }))).map(l => [l.name.toLowerCase(), lookHash(l)]));
  const added: string[] = [], changed: string[] = [];
  for (const look of looksFrom(blocks)) {
    const key = look.name.toLowerCase(), base = sent[key] ?? before.get(key);
    if (base === undefined) added.push(look.name);
    else if (base !== lookHash(look)) changed.push(look.name);
  }
  return { added, changed };
}

/** People pieces: the ones with a look. */
export const PEOPLE: BlockType[] = ['Main character', 'Side character', 'Persona'];
const APPEARANCE = /^[ \t]*#{2,3}[ \t]+[*_]*appearance(?:[ \t]*(?:&|and)[ \t]*vibe)?[*_]*[ \t]*#*[ \t]*$/im;
const LOOK = /^[ \t]*#{2,3}[ \t]+[*_]*look[*_]*[ \t]*#*[ \t]*$/im;
const HEADING = /^[ \t]*#{2,3}[ \t]+\S/m;

/** The full Appearance section of a piece, heading and all, or ''. */
export function appearanceOf(body: string): string {
  const m = APPEARANCE.exec(body);
  if (!m) return '';
  const rest = body.slice(m.index + m[0].length);
  const next = HEADING.exec(rest);
  return body.slice(m.index, m.index + m[0].length + (next ? next.index : rest.length)).trim();
}
const hasLook = (body: string) => { const m = LOOK.exec(body); if (!m) return false; const rest = body.slice(m.index + m[0].length); const next = HEADING.exec(rest); return !!rest.slice(0, next ? next.index : rest.length).trim(); };

/**
 * What the story model reads for a person: their piece with the full Appearance taken out, when a short Look stands in for it.
 * The full look is for pictures (LumiCast) and stays in the notebook and the card's switched-off looks entry.
 */
export function storyText(type: BlockType, body: string): string {
  if (!PEOPLE.includes(type) || !hasLook(body)) return body;
  const full = appearanceOf(body);
  if (!full) return body;
  return body.replace(full, '').replace(/\n{3,}/g, '\n\n').trim();
}

/** Puts a full Appearance back after a piece's Look section (or at the end), for a card brought back to Paige. */
export function withAppearance(body: string, appearance: string): string {
  if (!appearance || appearanceOf(body)) return body;
  const m = LOOK.exec(body);
  if (!m) return `${body.trim()}\n\n${appearance}`;
  const rest = body.slice(m.index + m[0].length);
  const next = HEADING.exec(rest);
  const at = m.index + m[0].length + (next ? next.index : rest.length);
  return `${body.slice(0, at).trimEnd()}\n\n${appearance}${next ? `\n\n${body.slice(at).trimStart()}` : ''}`.trim();
}

/** The switched-off entry that keeps everyone's full look on the card, for pictures and for bringing the card back to Paige. */
export const LOOKS_LABEL = '[Looks for pictures]';
export function looksEntry(blocks: Block[]): string {
  const people = blocks.filter(b => (b.type === 'Main character' || b.type === 'Side character') && storyText(b.type, b.body) !== b.body);
  if (!people.length) return '';
  return `${LOOKS_LABEL}\nEveryone's full look, for pictures. This entry stays switched off; the story reads each person's short Look.\n\n${people.map(b => `### ${b.name}\n${appearanceOf(b.body)}`).join('\n\n')}`;
}
/** Name → full Appearance section, read back from the looks entry. */
export function readLooksEntry(text: string): Map<string, string> {
  const out = new Map<string, string>();
  if (!text.startsWith(LOOKS_LABEL)) return out;
  for (const part of text.split(/^###[ \t]+/m).slice(1)) {
    const nl = part.indexOf('\n');
    if (nl < 0) continue;
    const name = part.slice(0, nl).trim(), look = part.slice(nl + 1).trim();
    if (name && look) out.set(name.toLowerCase(), look);
  }
  return out;
}

/** Rough tokens (characters / 4, as Lumiverse's own rough count does). */
export const tokens = (text: string) => Math.round(text.length / 4);
export interface CardSize { always: number; people: number; lore: number; two?: number; pairs?: number }
/** Quiet scene, then the extra cost of replacing Shorts. Use the two largest
 * differences for a conservative two-person example, never a measured average. */
export function cardSize(blocks: Block[]): CardSize {
  const size: CardSize = { always: 0, people: 0, lore: 0 };
  const narratorCard = blocks.some(b => b.type === 'Narrator');
  const people: number[] = [];
  for (const b of blocks) {
    if (b.type === 'Notes' || b.type === 'First message') continue;
    if (paired(b, narratorCard)) {
      const short = tokens(shortText(b));
      const extra = tokens(longContent(b)) - short;
      size.always += short;
      if (b.type === 'Location') size.lore += extra;
      else { size.people += extra; people.push(extra); }
    } else {
      const t = tokens(storyText(b.type, b.body));
      if (LORE_TYPES.includes(b.type) || (b.type === 'Lore' && fieldOf(b.body, 'Trigger words').trim().toLowerCase() !== '(always on)')) size.lore += t;
      else size.always += t;
    }
  }
  size.pairs = people.length;
  size.two = size.always + people.sort((a, b) => b - a).slice(0, 2).reduce((a, b) => a + b, 0);
  return size;
}
export function sizeLine(size: CardSize): string {
  const k = (n: number) => n >= 1000 ? `${(n / 1000).toFixed(1).replace(/\.0$/, '')}k` : String(n);
  const parts = [`about ${k(size.always)} tokens always on`];
  if (size.people) parts.push(`${k(Math.abs(size.people))} ${size.people < 0 ? 'fewer' : 'more'} when the people come up`);
  if (size.lore) parts.push(`${k(Math.abs(size.lore))} ${size.lore < 0 ? 'fewer' : 'more'} lore when it comes up`);
  if (size.pairs && size.pairs > 2) parts.push(`about ${k(size.two!)} total with the two largest people active`);
  return parts.join(', ');
}

/** Cards play best with one lead and a couple of side characters; past that, or past this much always on plus people, the cast is heavy. */
export const CAST_LIMIT = { leads: 1, sides: 2, tokens: 6000 };
export interface CastCheck { leads: number; sides: number; heavy: boolean; keep?: boolean; /** People with the fewest ties to the rest of the notebook, best to cut or fold into someone else first. */ cut: string[] }
/**
 * Whether the cast has grown past one lead and a couple of side characters, or (on a narrator card, where everyone loads
 * most turns) past about 6k tokens with what's always on. Suggests cuts: the people other pieces mention least, biggest first on a tie.
 * Null when the cast is fine.
 */
export function castCheck(blocks: Block[]): CastCheck | null {
  const narratorCard = blocks.some(b => b.type === 'Narrator');
  const mains = blocks.filter(b => b.type === 'Main character'), sides = blocks.filter(b => b.type === 'Side character');
  const size = cardSize(blocks);
  const tooMany = mains.length > CAST_LIMIT.leads || sides.length > CAST_LIMIT.sides;
  const heavy = narratorCard && size.always + size.people > CAST_LIMIT.tokens;
  if (!tooMany && !heavy) return null;
  if (keepsCast(blocks)) return { leads: mains.length, sides: sides.length, heavy, keep: true, cut: [] };
  // The first lead stays; everyone else can be cut. A second lead is weighed like a side character.
  const others = [...mains.slice(1), ...sides];
  const pieces = blocks.filter(b => b.type !== 'First message' && !NOTE_TYPES.includes(b.type));
  const ties = (p: Block) => {
    // Full name, first name and aliases, as whole words: other pieces often say just "Marta".
    const names = [p.name, p.name.trim().split(/\s+/)[0], ...listOf(fieldOf(p.body, 'Aliases'))].map(n => n.trim()).filter(n => n.length > 2);
    const said = names.map(n => new RegExp(`(?<![\\p{L}\\p{N}])${n.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')}(?![\\p{L}\\p{N}])`, 'iu'));
    return pieces.filter(b => b !== p && said.some(re => re.test(b.body))).length;
  };
  const ranked = others.map(p => ({ p, ties: ties(p), size: tokens(storyText(p.type, p.body)) })).sort((a, b) => a.ties - b.ties || b.size - a.size);
  const excess = Math.max(0, mains.length - CAST_LIMIT.leads) + Math.max(0, sides.length - CAST_LIMIT.sides);
  const cut = ranked.slice(0, Math.max(excess, heavy && ranked.length ? 1 : 0)).map(r => r.p.name);
  return { leads: mains.length, sides: sides.length, heavy, cut };
}
export function castLine(check: CastCheck): string {
  const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
  const who = `${count(check.leads, 'lead', 'leads')} and ${count(check.sides, 'side character', 'side characters')}`;
  if (check.keep) return `Keeping the full cast (${who}).${check.heavy ? ' Over 6k with everyone active. Trim repetition first.' : ''}`;
  const why = check.leads > CAST_LIMIT.leads || check.sides > CAST_LIMIT.sides
    ? `Big cast: ${who}. Cards play best with one lead and a couple of side characters.`
    : `Heavy cast: on a narrator card everyone loads most turns, and this cast comes past about 6k tokens.`;
  const names = check.cut.length > 1 ? `${check.cut.slice(0, -1).join(', ')} and ${check.cut[check.cut.length - 1]}` : check.cut[0];
  return check.cut.length ? `${why} Cut or fold into someone else first: ${names} (fewest ties to the rest).` : why;
}

export const PLAYER_RULE = 'This is the human-controlled player. These are starting facts, not a script. During live play the human supplies their actions, dialogue, thoughts, feelings and decisions.';

export interface EntryPlan {
  comment: string; key: string[]; content: string; constant: boolean; /** Kept on the card but never read by the story model. */ disabled?: boolean;
  /** Lumiverse group: a short entry and its long one share it, and the long one has override on, so it replaces the short one when it comes up. */
  group?: string; override?: boolean;
}
export interface CardPlan {
  card: { name: string; description: string; scenario: string; first_mes: string; alternate_greetings: string[]; tags: string[]; creator: string; creator_notes: string };
  entries: EntryPlan[];
  persona: { name: string; title: string; description: string } | null;
  notes: string[];
}

/** Where each piece goes, as Paige's Job section says: main character in the description, scenario in the scenario field, everyone and everything else in the lorebook. */
/** On a narrator card, the people in the story, one line each, always on so the narrator knows who exists. Full entries load when they come up. */
export const CAST_LABEL = '[Cast]';
export function castList(blocks: Block[]): string {
  const people = blocks.filter(b => b.type === 'Main character' || b.type === 'Side character');
  if (!people.length) return '';
  const line = (b: Block) => {
    const what = b.type === 'Main character' ? fieldOf(b.body, 'Occupation') || fieldOf(b.body, 'Goal') : fieldOf(b.body, 'Role');
    const why = b.type === 'Side character' ? fieldOf(b.body, 'Why they show up') : '';
    return `- ${b.name}${what ? `: ${what.replace(/\.$/, '')}` : ''}${why ? `. ${why.replace(/\.$/, '')}` : ''}.`;
  };
  return `${CAST_LABEL}\nEveryone in this story. Each person's full entry loads when they come up.\n${people.map(line).join('\n')}`;
}

/**
 * Short/Long pairs. Side characters, locations, and every lead on a narrator card get two entries in one lorebook group:
 * "Name (Short)", always on, with what the story needs to keep them known, and "Name (Long)", the full piece, keyed on their
 * name with group override on, so it takes the short one's place whenever they come up.
 */
export const SHORT_LABEL = '[Short]';
export function paired(b: Block, narratorCard: boolean): boolean {
  return b.type === 'Side character' || b.type === 'Location' || (narratorCard && b.type === 'Main character');
}
const sentence = (text: string) => { const t = text.replace(/\s+/g, ' ').trim(); if (!t) return ''; const m = /^.+?[.!?](?=\s|$)/.exec(t); return (m ? m[0] : t).replace(/[.!?]?$/, '.'); };
const clause = (text: string) => { const t = text.replace(/\s+/g, ' ').trim().replace(/[.;,]+$/, ''); return t ? `${t[0].toUpperCase()}${t.slice(1)}.` : ''; };
export const isDecisions = (b: Block) => b.type === 'Notes' && /^decisions$/i.test(b.name.trim());
export const keepsCast = (blocks: Block[]) => blocks.some(b => isDecisions(b) && /^Keep full cast:[ \t]*yes[ \t]*$/im.test(b.body));

/** Read the same want on the Board and in the always-on entry, including bullets. */
export function characterWant(body: string): string {
  const fields = body.replace(/^[ \t]*[-*•][ \t]+/gm, '');
  const sec = sections(fields);
  const drive = sec.get('drive') ?? '';
  return fieldOf(drive, 'Wants') || fieldOf(drive, 'Want') ||
    fieldOf(fields, 'What they want from {{user}}') || fieldOf(fields, 'What they want') ||
    sec.get('what they want from {{user}}') || sec.get('what they want') || fieldOf(fields, 'Goal');
}
export const longContent = (b: Block) => `[${b.type}]\n${storyText(b.type, b.body)}`;

/** Only infer a first name actually used on its own in play. Don't promote
 * titles, shared names or planning-only mentions into broad lore triggers. */
export function personKeys(b: Block, blocks: Block[]): string[] {
  const keys = [b.name, ...listOf(fieldOf(b.body, 'Aliases'))];
  const [first, next] = b.name.trim().split(/\s+/);
  const same = (s: string) => s.toLowerCase() === first.toLowerCase();
  if (next && /^\p{Lu}[\p{L}’'-]{2,}$/u.test(first) && /^\p{Lu}/u.test(next) &&
      !/^(?:The|Lady|Lord|Captain|King|Queen|Doctor|Sir|Dame|Inquisitor|Prince|Princess|Master|Father|Mother|Miss|Madam|Professor|General|Commander|Duke|Count|Saint|Sister|Brother)$/i.test(first) &&
      !keys.some(same) && !blocks.some(x => x.id !== b.id && x.type !== 'Notes' &&
        [x.name.split(/\s+/)[0], ...listOf(fieldOf(x.body, 'Aliases')), ...listOf(fieldOf(x.body, 'Trigger words')), ...(x.source?.keys ?? [])].some(same))) {
    const pattern = new RegExp(`(?<![\\p{L}\\p{N}])${first}(?![\\p{L}\\p{N}])`, 'u');
    if (blocks.some(x => x.type !== 'Notes' && x.keep !== false &&
      pattern.test(storyText(x.type, x.body).split(b.name).join(' ')))) keys.push(first);
  }
  return b.type === 'Side character' ? keys.slice(0, 12) : keys;
}

// Only explicitly public cues belong in Short. Private Drive lines may reveal secrets.
export const CUE_LABELS = ['Voice', 'Boundary', 'Fallback'] as const;
export const CUE_MAX = 120;
function cueLines(section: string, labels: readonly string[] = CUE_LABELS) {
  const fields = section.replace(/^[ \t]*[-*•][ \t]+/gm, '');
  return labels.flatMap(label => {
    const s = fieldOf(fields, label);
    if (!s || s.length > CUE_MAX || /secret \(not known yet\b|^\[?(?:secret|private|hidden)\s*[:\]]|^(?:n\/a|tbd|none)\.?$|\x60{3}|~~~/i.test(s)) return [];
    return [label + ': ' + s];
  });
}
export function publicCues(body: string) {
  return cueLines(sections(body).get('in play') ?? '', ['At start', ...CUE_LABELS]);
}
export function suggestedCues(reply: string) {
  const lines = cueLines(reply);
  return lines.length === 3 ? '## In play\n' + lines.join('\n') : '';
}

export function publicWant(body: string) {
  // Keep the entire field, including qualifications after a period, semicolon
  // or line break. Skip ambiguous/oversize wants instead of promoting a fragment.
  const drive = sections(body.replace(/^[ \t]*[-*•][ \t]+/gm, '')).get('drive') ?? '';
  const lines = drive.split('\n');
  const index = lines.findIndex(line => fieldOf(line, 'Wants') || fieldOf(line, 'Want'));
  const parts = [characterWant(body)];
  if (index >= 0) {
    for (const line of lines.slice(index + 1)) {
      if (/^\s*[*_]*[\w &'-]{1,40}[*_]*\s*:/.test(line)) break;
      parts.push(line);
    }
  }
  // Older side dossiers append the offscreen routine to the want.
  const want = parts.join(' ').replace(/^wants?[: \t]+/i, '').replace(/\s+/g, ' ')
    .split(/(?<=[.!?]) While \{\{user\}\} isn['’]t around,/i)[0].trim();
  if (!want || want.length > 160 || /\b(?:secret|private|hidden|unrevealed|spoiler)\b/i.test(want)) return '';
  return /[.!?]$/.test(want) ? want : want + '.';
}

export function shortText(b: Block): string {
  const all = sections(b.body);
  const section = (...titles: string[]) => { const key = [...all.keys()].find(k => titles.some(t => k === t || k.startsWith(t))); return key ? all.get(key)!.trim() : ''; };
  const lines: string[] = [];
  if (b.type === 'Location') {
    const what = [fieldOf(b.body, 'Type'), fieldOf(b.body, 'Part of') && `part of ${fieldOf(b.body, 'Part of')}`].filter(Boolean).join(', ');
    lines.push(`${b.name}${what ? `: ${what.replace(/\.$/, '')}` : ''}.`);
    const vibe = sentence(section('overall vibe'));
    if (vibe) lines.push(vibe);
    const people = section('notable people').split('\n').map(l => l.replace(/^[ \t]*[-*•][ \t]*/, '').split(/[:–—]/)[0].trim()).filter(Boolean).slice(0, 6);
    if (people.length) lines.push(`People here: ${people.join(', ')}.`);
  } else {
    const what = b.type === 'Main character' ? fieldOf(b.body, 'Occupation') || fieldOf(b.body, 'Role') || fieldOf(b.body, 'Goal') : fieldOf(b.body, 'Role');
    lines.push(`${b.name}${what ? `: ${what.replace(/\.$/, '')}` : ''}.${fieldOf(b.body, 'Why they show up') ? ` ${clause(fieldOf(b.body, 'Why they show up'))}` : ''}`);
    // Keep qualifications with the intent. Never promote a clipped first sentence to an unconditional rule.
    const want = publicWant(b.body);
    if (want && !lines[0].toLowerCase().includes(want.toLowerCase())) lines.push('Wants: ' + want);
    const withUser = fieldOf(b.body, 'With {{user}}');
    if (withUser) lines.push(`With {{user}}: ${clause(withUser)}`);
    lines.push(...publicCues(b.body));
    const look = section('look').replace(/\s+/g, ' ').trim();
    if (look) lines.push(`Look: ${look}`);
  }
  return `${SHORT_LABEL}\n${lines.join('\n')}`;
}
export const groupOf = (b: Block) => b.name.trim().slice(0, 100);
export function shortEntry(b: Block): EntryPlan {
  return { comment: `${b.name} (Short)`, key: [], content: shortText(b), constant: true, group: groupOf(b), override: false };
}
/** Makes a piece's full entry the long half of its pair. */
export function asLong(entry: EntryPlan, b: Block): EntryPlan {
  return { ...entry, comment: `${b.name} (Long)`, constant: false, group: groupOf(b), override: true };
}
export const PAIR_NOTE = 'Side characters and places are in Short/Long pairs: a short entry that\u2019s always on, and the full one, which takes its place when they come up. Lumiverse can send grouped entries out of order unless Max Activated Entries is set: open the lorebook menu, Activation Settings, and set Max Activated Entries to a big number like 500 instead of 0.';

export function planCard(blocks: Block[], options: { name?: string } = {}): CardPlan {
  const of = (type: BlockType) => blocks.filter(b => b.type === type);
  const mains = of('Main character'), scenarios = of('Scenario'), narrators = of('Narrator'), notes: string[] = [];
  const name = (options.name?.trim() || narrators[0]?.name || mains[0]?.name || fieldOf(scenarios[0]?.body ?? '', 'Location') || 'New story').slice(0, 120);
  if (!mains.length && !narrators.length) notes.push('There is no main character or narrator, so the card description says what the story is instead.');
  if (narrators.length > 1) notes.push('There is more than one narrator; only the first one is used.');
  const entries: EntryPlan[] = [];
  const narratorCard = narrators.length > 0;
  // People and places go in as Short/Long pairs, the short one always on, so the story always knows who and where they are.
  const add = (b: Block, entry: EntryPlan) => { if (paired(b, narratorCard)) entries.push(shortEntry(b), asLong(entry, b)); else entries.push(entry); };
  // On a narrator card every lead is a pair; a second lead on a character card stays always on.
  for (const extra of narratorCard ? mains : mains.slice(1)) add(extra, { comment: `Main character · ${extra.name}`, key: personKeys(extra, blocks), content: longContent(extra), constant: !narratorCard });
  for (const extra of scenarios.slice(1)) entries.push({ comment: 'Scenario (more)', key: [], content: `[Scenario]\n${extra.body}`, constant: true });
  for (const side of of('Side character')) {
    add(side, { comment: `Side character · ${side.name}`, key: personKeys(side, blocks), content: longContent(side), constant: false });
  }
  for (const type of LORE_TYPES) for (const lore of of(type)) {
    const triggers = listOf(fieldOf(lore.body, 'Trigger words'));
    // Blank trigger words key on the name, as the section notes say.
    add(lore, { comment: `${type} · ${lore.name}`, key: (triggers.length ? triggers : [lore.name]).slice(0, 16), content: longContent(lore), constant: false });
  }
  if (entries.some(e => e.group)) notes.push(PAIR_NOTE);
  const looks = looksEntry(blocks);
  if (looks) entries.push({ comment: 'Looks for pictures (switched off)', key: [], content: looks, constant: false, disabled: true });
  const firsts = of('First message').filter(b => b.keep !== false).map(b => b.body.trim()).filter(Boolean);
  if (!firsts.length) notes.push('No first message is kept, so the chat will start empty.');
  const description = narrators[0] ? `[Narrator]\n${narrators[0].body.trim()}` : mains[0] ? storyText('Main character', mains[0].body).trim() : [`${name}`, scenarios[0] ? 'The story is set out in the scenario. Characters and lore are in the lorebook.' : 'Characters and lore are in the lorebook.'].join('\n\n');
  const personaBlock = of('Persona')[0];
  // The persona is the player's own character: it needs a real name, and {{user}} in its text becomes that name.
  const realName = personaBlock ? personaName(personaBlock) : '';
  if (personaBlock && !realName) notes.push('Your persona doesn’t have a real name yet (it says {{user}}), so it wasn’t made. Open it in the notebook, give it a name, then press Update.');
  const personaPlan = personaBlock && realName ? { name: realName, title: name, description: `${storyText('Persona', personaBlock.body).trim().replace(/\{\{\s*user\s*\}\}/gi, realName)}\n\n${PLAYER_RULE}` } : null;
  if (of('Persona').length > 1) notes.push('There is more than one persona; only the first one is made.');
  return {
    card: {
      name, description, scenario: scenarios[0]?.body.trim() ?? '', first_mes: firsts[0] ?? '', alternate_greetings: firsts.slice(1),
      tags: ['Paige'], creator: 'Paige', creator_notes: 'Built with Paige. Paige by Deiomo (https://deiomo.github.io/).',
    },
    entries, notes,
    persona: personaPlan,
  };
}
