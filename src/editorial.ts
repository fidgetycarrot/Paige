import type { Block } from './blocks';
import type { CardIn, CardSource } from './fix';
import { record, text, type Session } from './contracts';
import { sha256Bytes } from './safe-id';

export type Reference = { creator: string; tags: string[]; notes: string; janitor: boolean; duplicate: boolean };
export type Brief = {
  mode: string;
  change: string;
  keep: string;
  open: string;
  locks: string;
  feedback: string;
  style: string;
};
export type Retheme = { brief: Brief; analysis?: string; audition?: string; applied?: boolean };
export type Revision = { id: string; body: string };
export const modes = ['Remove', 'Replace', 'Reinterpret', 'Reconstruct'];

export function briefOf(input: unknown): Brief {
  const r = record(input);
  const field = (key: string, limit = 2000) => text(r[key] ?? '', key, limit);
  return {
    mode: modes.includes(String(r.mode)) ? String(r.mode) : modes[0],
    change: field('change'),
    keep: field('keep'),
    open: field('open'),
    locks: field('locks', 4000),
    feedback: field('feedback'),
    style: field('style', 1200),
  };
}

export function restoreRetheme(value: unknown): Retheme | undefined {
  const r = record(value);
  if (!r.brief) return;
  try {
    return {
      brief: briefOf(r.brief),
      applied: r.applied === true,
      analysis: typeof r.analysis === 'string' ? r.analysis.slice(0, 12000) : undefined,
      audition: typeof r.audition === 'string' ? r.audition.slice(0, 12000) : undefined,
    };
  } catch {
    return;
  }
}

// Plain text only, never mount markup or load remote assets.
export const isListing = (s: string) => /<(?:div|img|p|a|span|details|section|table)\b[^>]*>/i.test(s);
export function readable(s: string) {
  if (!isListing(s)) return s.trim();
  const entities: Record<string, string> = {
    amp: '&',
    lt: '<',
    gt: '>',
    quot: '"',
    apos: "'",
    nbsp: ' ',
    rsquo: '’',
    lsquo: '‘',
    ldquo: '“',
    rdquo: '”',
  };
  return s
    .replace(/<(style|script)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, '')
    .replace(/<\/?(?:div|p|li|br|hr|h[1-6]|tr|section|details|summary)\b[^>]*>/gi, '\n')
    .replace(/<\/?(?:[abius]|img|bdi|font|span|em|strong|small|table|td|tbody|ol|ul|center|figure|figcaption)\b[^>]*>/gi, '')
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, k: string) => {
      if (!k.startsWith('#')) return Object.hasOwn(entities, k) ? entities[k] : m;
      const n = k[1].toLowerCase() === 'x' ? parseInt(k.slice(2), 16) : Number(k.slice(1));
      return n >= 32 && n <= 0x10ffff ? String.fromCodePoint(n) : ' ';
    })
    .split('\n')
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join('\n\n');
}

export function referenceFor(card: CardIn): Reference {
  const notes = card.creator_notes?.trim() ?? '';
  return {
    creator: card.creator?.trim().slice(0, 150) ?? '',
    tags: (card.tags ?? [])
      .filter((t) => typeof t === 'string')
      .slice(0, 80)
      .map((t) => t.slice(0, 100)),
    duplicate: !!notes && notes === card.description?.trim(),
    notes: readable(notes).slice(0, 12000),
    janitor: record(record(card.extensions).jar_card_pulls).source === 'janitor-native',
  };
}
export function restoreReference(value: unknown): Reference | undefined {
  const r = record(value);
  if (typeof r.creator !== 'string') return;
  return {
    creator: r.creator.slice(0, 150),
    tags: Array.isArray(r.tags)
      ? r.tags
          .filter((t) => typeof t === 'string')
          .slice(0, 80)
          .map((t) => t.slice(0, 100))
      : [],
    notes: String(r.notes ?? '').slice(0, 12000),
    janitor: r.janitor === true,
    duplicate: r.duplicate === true,
  };
}

// A backup or a new host response can reorder object properties without changing a card.
export const digest = (data: unknown) =>
  Array.from(
    sha256Bytes(
      JSON.stringify(data, (_, item) =>
        item && typeof item === 'object' && !Array.isArray(item)
          ? Object.fromEntries(
              Object.keys(item)
                .sort()
                .map((k) => [k, item[k]]),
            )
          : item,
      ),
    ),
    (n) => n.toString(16).padStart(2, '0'),
  ).join('');
export const revisionKey = (s: Session) => digest([s.id, s.source?.characterId, s.blocks, s.retheme]);
export const realPieces = (blocks: Block[]) => blocks.filter((b) => b.type !== 'Notes' && b.keep !== false);
const ooc = (s: string) => s.match(/~~~[\s\S]*?~~~|\(\(\s*OOC\b[\s\S]*?\)\)|^\s*(?:\[OOC\b|OOC:).*$/gim) ?? [];
export const macro = /\{\{\{\s*(user|char)\s*\}\}\}|\{\{\s*(user|char)\s*\}\}/gi;
export function expandNames(s: string, char: string, player: string) {
  return s.replace(macro, (_, triple, pair) => ((triple ?? pair).toLowerCase() === 'char' ? char : player));
}
export const titleOnly = (s: string) => s.replace(/^\[Short\]\s*/, '').split('\n').length === 1;
export function inspectCard(blocks: Block[], src: CardSource) {
  const active = realPieces(blocks);
  const desc = active.find((b) => b.source?.field === 'description')?.body ?? '';
  const starts = active.filter((b) => b.type === 'First message');
  const places = active.filter((b) => ooc(b.body).length).map((b) => b.name);
  const triples = active.reduce((n, b) => n + (b.body.match(/\{\{\{\s*(user|char)\s*\}\}\}/gi)?.length ?? 0), 0);
  const monologues = desc.match(/^\[.*?monologue\]/gim)?.length ?? 0;
  const scenario = active.find((b) => b.type === 'Scenario')?.body ?? '';
  const multi =
    (desc.match(/^\[[^\n\]]{1,60}\./gm)?.length ?? 0) > 1 || src.reference?.tags.some((t) => /multiple|ensemble/i.test(t));
  return [
    [
      src.reference?.janitor && 'JanitorAI import',
      src.reference?.creator || 'Unknown creator',
      starts.length + ' openings',
      active.filter((b) => b.source?.entryId).length + ' lore pieces',
    ]
      .filter(Boolean)
      .join(' · '),
    src.reference?.janitor && 'The import does not verify the original definition.',
    isListing(desc) && 'HTML in the playable description. Check for menus and alternate scene summaries.',
    src.reference?.duplicate &&
      isListing(desc) &&
      'Description duplicates creator notes. Treat missing characterization as uncertain.',
    monologues && monologues + ' labeled monologues. Keep their viewpoints separate.',
    /private knowledge|monologues represent private/i.test(scenario) &&
      'Scenario controls who knows what. Preserve private viewpoints.',
    multi && 'Possible ensemble in one description. Test the whole cast together.',
    starts.some((b) => b.body.trim() === '.') && 'A period marks a possible freeform start. Keep its slot.',
    places.length && 'Embedded scene instructions in ' + places.join(', ') + '.',
    triples && triples + ' triple-brace names. Simulations resolve them locally.',
    src.skipped && src.skipped + ' lore entries outside the notebook. Coverage is partial.',
    active.some((b) => b.source?.foreign) && 'Imported lore triggers may include conditions the simulation can’t reproduce.',
  ]
    .filter(Boolean)
    .join('\n');
}

// Literal fragments only. Never evaluate regular expressions from the card or the player.
export function findMentions(blocks: Block[], query: string) {
  const terms = [
    ...new Set(
      query
        .slice(0, 300)
        .toLowerCase()
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean),
    ),
  ];
  if (!terms.length) return [];
  return realPieces(blocks).flatMap((b) => {
    const body = b.source?.field === 'description' ? readable(b.body) : b.body;
    const lower = body.toLowerCase();
    const hits = terms.filter((t) => lower.includes(t));
    if (!hits.length) return [];
    const at = Math.min(...hits.map((t) => lower.indexOf(t)));
    return [{ name: b.name, terms: hits, excerpt: body.slice(Math.max(0, at - 70), at + 120) }];
  });
}

export function cleanup(blocks: Block[], trimMenu: boolean, normalize: boolean): Revision[] {
  return realPieces(blocks).flatMap((b) => {
    let body = b.body;
    if (b.source?.field === 'description' && isListing(body)) {
      body = readable(body);
      if (trimMenu)
        body = body
          .split(/^\s*(?:pick|choose|select) (?:your |an? )?(?:intro|opening|greeting|scenario)s?\s*[:.!]?\s*$/im)[0]
          .trim();
    }
    if (normalize) body = body.replace(/\{\{\{\s*(user|char)\s*\}\}\}/gi, '{{$1}}');
    return body === b.body ? [] : [{ id: b.id, body }];
  });
}

export function anchors(brief: Brief, blocks: Block[]) {
  const locks = brief.locks
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean);
  if (locks.some((l) => !realPieces(blocks).some((b) => b.body.includes(l))))
    throw new Error('The protected text must match a passage exactly. Use one excerpt per line.');
  return locks;
}
function structure(b: Block, body: string) {
  const macros = body.match(/\{\{[^{}]*\}\}|<START>/gi) ?? [];
  const header = b.source?.foreign ? body.split('\n').slice(0, 2) : [];
  // HTML presentation tags can disappear during cleanup. Keep actual card directives.
  const plain = b.source?.field === 'description' && isListing(body) ? readable(body) : body;
  const rules = plain.match(/^\s*(?:Name|Aliases|Trigger words)\s*:.*$|^<\/?[a-z_]+>$/gim) ?? [];
  // Label changes can silently transfer one character's thoughts to someone else.
  const labels =
    plain.match(
      /^\[(?:[^\]\n]{1,80}\bmonologue\]|(?:private knowledge|relationships|scenario|appearance):|response guidelines\])/gim,
    ) ?? [];
  const sections = plain.match(/^\[[A-Z][A-Z ]{1,60}\]$/gm) ?? [];
  return JSON.stringify([header, macros, ooc(body), rules, labels, sections]);
}
export function checkedRevisions(blocks: Block[], brief: Brief, raw: unknown): Revision[] {
  if (!Array.isArray(raw) || raw.length > 400) throw new Error('Invalid changes.');
  const seen = new Set<string>(),
    locks = anchors(brief, blocks);
  const changes: Revision[] = [];
  for (const value of raw) {
    const r = record(value),
      b = realPieces(blocks).find((x) => x.id === r.id);
    if (!b || seen.has(b.id)) throw new Error('Invalid or repeated piece.');
    seen.add(b.id);
    const body = text(r.body, 'revised piece (maximum 40,000 characters)', 40000);
    if (body === b.body) continue;
    if (!body || b.body.trim() === '.') throw new Error('The revision would remove a piece or overwrite a freeform start.');
    if (structure(b, b.body) !== structure(b, body))
      throw new Error(
        'The change to ' +
          b.name +
          ' would alter a macro, scene instruction, section label, name or trigger. Review that piece separately.',
      );
    if (locks.some((l) => b.body.split(l).length > body.split(l).length))
      throw new Error('The change to ' + b.name + ' would remove protected text.');
    changes.push({ id: b.id, body });
  }
  if (!changes.length) throw new Error('There are no changes to apply.');
  return changes;
}
