import { fieldOf, listOf, personaName, sections, type Block } from './blocks';

export type NodeKind = 'you' | 'lead' | 'side' | 'faction' | 'location' | 'other';
export type EdgeKind = 'want' | 'clash' | 'ally' | 'secret' | 'tie';

export interface Swatch { part: string; name: string; hex: string }

export interface BoardNode {
  id: string;
  label: string;
  kind: NodeKind;
  role: string;
  want: string;
  look: string;
  signature: string;
  swatches: Swatch[];
  aliases: string[];
  blockId?: string;
  /** True when sketched from How they fit / The plan before a sheet exists. */
  planned?: boolean;
}

export interface BoardEdge {
  id: string;
  from: string;
  to: string;
  kind: EdgeKind;
  label: string;
  bidirectional?: boolean;
}

export interface DriveSpec {
  wants: string;
  because: string;
  but: string;
  moves: string;
  wontGiveUp: string;
}

export interface StoryThread {
  title: string;
  steps: string[];
}

export interface BoardGraph {
  nodes: BoardNode[];
  edges: BoardEdge[];
  threads: StoryThread[];
  engine: string;
  hasExplicitMap: boolean;
}

const COLOR_MAP: Record<string, string> = {
  black: '#1f2028', charcoal: '#363945', soot: '#282a33', ash: '#8b8f9e',
  grey: '#8e93a4', gray: '#8e93a4', silver: '#c4cad8', iron: '#686e7d', steel: '#7a8499',
  white: '#eceff6', snow: '#f4f6fb', ivory: '#efe8d8', cream: '#eadec9', pale: '#dfd5c7',
  platinum: '#dfe3ee', flaxen: '#e2cf9f', blond: '#dfc17b', blonde: '#dfc17b',
  gold: '#d9a84e', golden: '#d9a84e', brass: '#c49645', bronze: '#a87943', amber: '#d98a3c', yellow: '#dec05f', ochre: '#c2883a',
  ginger: '#c96a3b', copper: '#b9653f', rust: '#a84c32', orange: '#d4763b',
  auburn: '#8f3d32', chestnut: '#7a4434', brown: '#6f4e3b', walnut: '#593d2e', tan: '#b5926e', khaki: '#a39674', leather: '#78523a',
  hazel: '#8e7645', olive: '#6f7d48', moss: '#587246', sage: '#7aa089', green: '#4d9b6e', forest: '#2f6849',jade: '#449e84',
  teal: '#3d8f96', cyan: '#4ba8bd', turquoise: '#47a8a3',
  blue: '#4b7ec4', navy: '#2c4675', slate: '#5d6f8a', indigo: '#4f52a8', cobalt: '#3863b8', sky: '#73a4d9',
  violet: '#936ee0', purple: '#7e57c2', plum: '#6e3d6b', lilac: '#b695e8', lavender: '#a68ee0',
  red: '#c94a4a', crimson: '#b53542', scarlet: '#d4423f', burgundy: '#782838', maroon: '#6b2934', wine: '#732b3d',
  pink: '#d47ca6', rose: '#c46684', coral: '#d9756c', peach: '#e09f87',
};

const COLOR_KEYS = Object.keys(COLOR_MAP).sort((a, b) => b.length - a.length);
const COLOR_RE = new RegExp(`\\b(${COLOR_KEYS.join('|')})\\b`, 'gi');

/** Pulls plain colour swatches out of Hair, Eyes, and Usual outfit lines. */
export function extractSwatches(body: string): Swatch[] {
  const all = sections(body);
  const app = all.get('appearance & vibe') ?? all.get('appearance') ?? all.get('look') ?? '';
  if (!app) return [];
  const targets: [string, RegExp][] = [
    ['Hair', /^[ \t]*[*_]*Hair[*_]*[ \t]*:[ \t]*(.+)$/im],
    ['Eyes', /^[ \t]*[*_]*Eyes[*_]*[ \t]*:[ \t]*(.+)$/im],
    ['Outfit', /^[ \t]*[*_]*(?:Usual (?:outfit|clothes)|Outfit|Clothes)[*_]*[ \t]*:[ \t]*(.+)$/im],
  ];
  const found: Swatch[] = [];
  for (const [part, re] of targets) {
    const line = re.exec(app)?.[1] ?? (part !== 'Outfit' ? app : '');
    if (!line) continue;
    COLOR_RE.lastIndex = 0;
    const m = COLOR_RE.exec(line);
    if (m) {
      const key = m[1].toLowerCase();
      found.push({ part, name: key, hex: COLOR_MAP[key] });
    }
  }
  return found;
}

/** Pulls a short signature mark/accessory out of Skin & marks, Mouth & extras, or Look. */
export function extractSignature(body: string): string {
  for (const label of ['Skin & marks', 'Mouth & extras']) {
    const v = fieldOf(body, label);
    if (!v) continue;
    const parts = v.split(/[;,]/).map(s => s.trim()).filter(Boolean);
    const mark = parts.find(p => /scar|tattoo|freckle|mole|burn|patch|brand|pierc|glasses|spectacles|eyepatch|ring|fang|gold/i.test(p));
    if (mark) return mark.replace(/\.$/, '').slice(0, 60);
  }
  const look = sections(body).get('look') ?? '';
  const m = /\b((?:burn |jaw |lip |brow )?scar[^.,;]{0,30}|wire-rimmed glasses|glasses|eyepatch|tattoo[^.,;]{0,25}|prosthetic[^.,;]{0,25})/i.exec(look);
  return m ? m[1].trim() : '';
}

/** Structured Drive fields for a lead or persona, when present. */
export function parseDrive(body: string): DriveSpec | null {
  const sec = sections(body).get('drive');
  if (!sec) return null;
  const pick = (re: RegExp) => {
    const m = re.exec(sec);
    return m ? m[1].replace(/^[*_\s]+|[*_\s]+$/g, '').trim() : '';
  };
  const wants = pick(/^[ \t]*(?:[-*•][ \t]*)?[*_]*Wants?[*_]*[ \t]*:[ \t]*(.+)$/im);
  const because = pick(/^[ \t]*(?:[-*•][ \t]*)?[*_]*Because[*_]*[ \t]*:[ \t]*(.+)$/im);
  const but = pick(/^[ \t]*(?:[-*•][ \t]*)?[*_]*But[*_]*[ \t]*:[ \t]*(.+)$/im);
  const moves = pick(/^[ \t]*(?:[-*•][ \t]*)?[*_]*Moves?[*_]*[ \t]*:[ \t]*(.+)$/im);
  const wontGiveUp = pick(/^[ \t]*(?:[-*•][ \t]*)?[*_]*Won['’]t give up[^:\n]*[*_]*[ \t]*:[ \t]*(.+)$/im);
  if (!wants && !but && !wontGiveUp) return null;
  return { wants, because, but, moves, wontGiveUp };
}

/** Parses Scenario's "## Threads in motion" (or The plan's Threads) into visual step tracks. */
export function parseThreads(blocks: Block[]): StoryThread[] {
  const scenario = blocks.find(b => b.type === 'Scenario');
  const plan = blocks.find(b => b.type === 'Notes' && /^the plan$/i.test(b.name.trim()));
  const raw = (scenario ? sections(scenario.body).get('threads in motion') : undefined)
    ?? (plan ? sections(plan.body).get('threads in motion') ?? sections(plan.body).get('threads') : undefined)
    ?? '';
  if (!raw.trim()) return [];

  const chunks: string[] = [];
  for (const line of raw.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    if (/^(?:[-*•]|\d+[.)])\s+/.test(trimmed) || /^#{3,4}\s+/.test(trimmed)) {
      chunks.push(trimmed.replace(/^(?:[-*•]|\d+[.)]|#{3,4})\s+/, ''));
    } else if (chunks.length) {
      chunks[chunks.length - 1] += ' ' + trimmed;
    } else {
      chunks.push(trimmed);
    }
  }

  return chunks.slice(0, 4).map((chunk, idx) => {
    let title = `Thread ${idx + 1}`;
    let rest = chunk;
    const boldLead = /^\*\*([^*]{2,55})\*\*[ \t]*[:\-–—.]?[ \t]*(.+)$/.exec(chunk);
    const colonLead = !boldLead ? /^([^:.!?]{2,45}):[ \t]+(.+)$/.exec(chunk) : null;
    if (boldLead) { title = boldLead[1].trim(); rest = boldLead[2].trim(); }
    else if (colonLead) { title = colonLead[1].replace(/[*_]+/g, '').trim(); rest = colonLead[2].trim(); }

    let steps: string[] = [];
    if (/\s*(?:->|→|⇒)\s*/.test(rest)) {
      steps = rest.split(/\s*(?:->|→|⇒)\s*/).map(s => s.replace(/[*_]+/g, '').trim()).filter(Boolean);
    } else {
      steps = rest
        .split(/(?<=[.!?])\s+|\s*;\s*|\s+then\s+(?=[A-Z])/g)
        .map(s => s.replace(/[*_]+/g, '').replace(/[.]+$/, '').trim())
        .filter(s => s.length > 3);
    }
    if (!steps.length && rest) steps = [rest.replace(/[*_]+/g, '').trim()];
    return { title, steps: steps.slice(0, 4) };
  });
}

const cleanName = (raw: string) => raw.replace(/[*_`"'“”]+/g, '').replace(/\s+/g, ' ').trim();
const isYou = (raw: string) => /^(?:\{\{\s*user\s*\}\}|you|player|the player|your character|protagonist)$/i.test(cleanName(raw));
const slug = (raw: string) => isYou(raw) ? 'you' : cleanName(raw).toLowerCase();

function inferEdgeKind(arrow: string, tag: string, label: string): EdgeKind {
  const t = tag.toLowerCase().trim();
  if (t === 'clash' || t === 'conflict' || t === 'rival' || t === 'against' || t === 'blocks') return 'clash';
  if (t === 'want' || t === 'wants' || t === 'need' || t === 'needs' || t === 'pull') return 'want';
  if (t === 'ally' || t === 'allies' || t === 'tie' || t === 'friend' || t === 'trust') return 'ally';
  if (t === 'secret' || t === 'hidden') return 'secret';
  if (arrow === '?->' || arrow === '~>') return 'secret';
  if (arrow === '<->' || arrow === '><' || arrow === '↔') return 'clash';
  if (arrow === '--' || arrow === '—') return 'ally';
  if (/\b(secret|hides?|doesn['’]t know|unaware|secretly)\b/i.test(label)) return 'secret';
  if (/\b(rival|hunts?|blocks?|against|stands? in|feud|hat(?:e|es)|distrust|betray|debt|blackmail|threat|fight|clash|suspect)\b/i.test(label)) return 'clash';
  if (/\b(ally|allies|friend|partner|loyal|protects?|sides? with|trusts?|owes)\b/i.test(label) && !/\b(wants?|needs?)\b/i.test(label)) return 'ally';
  return 'want';
}

interface RawMapEdge { from: string; to: string; kind: EdgeKind; label: string; bidirectional: boolean }
interface RawMapWant { who: string; want: string }

/**
 * Reads arrow lines and want bullets out of "How they fit", "Cast map", or "The plan":
 *   Mara Venn -> You : needs your signature before the thaw [want]
 *   Jory Kett <-> Mara Venn : fighting over Pier Nine [clash]
 */
export function parseNoteMap(text: string): { edges: RawMapEdge[]; wants: RawMapWant[] } {
  const edges: RawMapEdge[] = [];
  const wants: RawMapWant[] = [];
  const arrowRe = /^[ \t]*(?:[-*•][ \t]*)?(?:\[([a-z]+)\][ \t]*)?([^:\n<>\-?~→↔]{1,50}?)[ \t]*(\?->|~>|<->|><|↔|->|→|--)[ \t]*([^:\n\[|]{1,50}?)(?:[ \t]*(?::|—|–|\|)[ \t]*(.+?))?(?:[ \t]*\[([a-z]+)\])?[ \t]*$/i;

  for (const raw of text.replace(/\r/g, '').split('\n')) {
    const line = raw.trim();
    if (!line || /^#{1,4}\s/.test(line)) continue;
    const m = arrowRe.exec(line);
    if (m) {
      const [, preTag = '', left, arrow, right, desc = '', postTag = ''] = m;
      const from = cleanName(left), to = cleanName(right);
      if (from && to && from.toLowerCase() !== to.toLowerCase()) {
        const cleanDesc = desc.replace(/\[[a-z]+\]\s*$/i, '').replace(/[*_]+/g, '').trim();
        const kind = inferEdgeKind(arrow, postTag || preTag, cleanDesc);
        const bi = arrow === '<->' || arrow === '><' || arrow === '↔' || arrow === '--';
        edges.push({ from, to, kind, label: cleanDesc || kind, bidirectional: bi });
        continue;
      }
    }
    // Bullet want line: "- **Jory Kett**: wants to pay off the Tide Debt because..."
    const wantBullet = /^[ \t]*[-*•][ \t]*\*\*([^*:]{2,45})\*\*[ \t]*[:\-–—][ \t]*(.+)$/.exec(line)
      ?? /^[ \t]*[-*•][ \t]*([A-Z][A-Za-z'’ -]{1,40}):[ \t]*(wants?\b.+|needs?\b.+)$/i.exec(line);
    if (wantBullet) {
      const who = cleanName(wantBullet[1]);
      const want = wantBullet[2].replace(/[*_]+/g, '').trim();
      if (who && !/^(threads?|where they collide|collisions?|pitch|shape|cast|notes?|mysteries|setting)$/i.test(who)) {
        wants.push({ who, want });
      }
    }
  }
  return { edges, wants };
}

function firstSentence(text: string, max = 110, userLabel = 'you'): string {
  const clean = text.replace(/\{\{\s*user\s*\}\}/gi, userLabel).replace(/[*_`]+/g, '').replace(/\s+/g, ' ').trim();
  if (!clean) return '';
  const m = /^.+?[.!?](?=\s|$)/.exec(clean);
  const s = (m ? m[0] : clean).trim();
  return s.length > max ? `${s.slice(0, max - 1).replace(/[,;:\s]+$/, '')}…` : s;
}

/** Builds the complete cast & world relationship graph from the notebook's blocks. */
export function buildBoardGraph(blocks: Block[]): BoardGraph {
  const nodes = new Map<string, BoardNode>();
  const aliasToId = new Map<string, string>();

  const persona = blocks.find(b => b.type === 'Persona');
  const pName = persona ? personaName(persona) : '';
  nodes.set('you', {
    id: 'you',
    label: pName ? `${pName} (You)` : 'You',
    kind: 'you',
    role: (persona ? fieldOf(persona.body, 'Role') : '') || 'Player character',
    want: '',
    look: persona ? firstSentence(sections(persona.body).get('look') ?? '', 140) : '',
    signature: persona ? extractSignature(persona.body) : '',
    swatches: persona ? extractSwatches(persona.body) : [],
    aliases: pName ? [pName, pName.split(/\s+/)[0]] : [],
    blockId: persona?.id,
  });
  aliasToId.set('you', 'you');
  if (pName) {
    aliasToId.set(pName.toLowerCase(), 'you');
    aliasToId.set(pName.split(/\s+/)[0].toLowerCase(), 'you');
  }

  const register = (node: BoardNode) => {
    nodes.set(node.id, node);
    aliasToId.set(node.id, node.id);
    aliasToId.set(node.label.toLowerCase(), node.id);
    const first = node.label.split(/\s+/)[0]?.toLowerCase();
    if (first && first.length > 2 && !aliasToId.has(first)) aliasToId.set(first, node.id);
    for (const a of node.aliases) {
      const k = a.toLowerCase().trim();
      if (k.length > 1 && !aliasToId.has(k)) aliasToId.set(k, node.id);
    }
  };

  for (const b of blocks) {
    if (b.type === 'Main character' || b.type === 'Side character') {
      const drive = parseDrive(b.body);
      const sideWant = fieldOf(b.body, 'What they want from {{user}}') || fieldOf(b.body, 'What they want') || (sections(b.body).get('what they want from {{user}}') ?? sections(b.body).get('what they want') ?? '');
      const goal = fieldOf(b.body, 'Goal');
      const role = fieldOf(b.body, 'Occupation') || fieldOf(b.body, 'Role') || (b.type === 'Main character' ? 'Lead' : 'Side character');
      const id = slug(b.name);
      if (!id || id === 'you') continue;
      register({
        id,
        label: b.name,
        kind: b.type === 'Main character' ? 'lead' : 'side',
        role: firstSentence(role, 52).replace(/\.$/, ''),
        want: firstSentence(drive?.wants || sideWant || goal, 100),
        look: firstSentence(sections(b.body).get('look') ?? '', 150),
        signature: extractSignature(b.body),
        swatches: extractSwatches(b.body),
        aliases: listOf(fieldOf(b.body, 'Aliases')),
        blockId: b.id,
      });
    } else if (b.type === 'Faction' || b.type === 'Location') {
      const id = slug(b.name);
      if (!id) continue;
      register({
        id,
        label: b.name,
        kind: b.type === 'Faction' ? 'faction' : 'location',
        role: firstSentence(fieldOf(b.body, 'Type') || b.type, 44).replace(/\.$/, ''),
        want: firstSentence(fieldOf(b.body, 'Goal') || fieldOf(b.body, 'Public goal') || (sections(b.body).get('overall vibe & senses') ?? sections(b.body).get('overall vibe') ?? ''), 90),
        look: '',
        signature: '',
        swatches: [],
        aliases: listOf(fieldOf(b.body, 'Trigger words')),
        blockId: b.id,
      });
    }
  }

  const resolveId = (raw: string, createPlanned = false): string | null => {
    if (isYou(raw)) return 'you';
    const cleaned = cleanName(raw);
    if (!cleaned) return null;
    const direct = aliasToId.get(cleaned.toLowerCase());
    if (direct) return direct;
    // Match "Inquisitor Valeria" against "Inquisitor Valeria Helveta"
    for (const [alias, id] of aliasToId) {
      if (alias.length > 3 && (cleaned.toLowerCase().includes(alias) || alias.includes(cleaned.toLowerCase()))) return id;
    }
    if (!createPlanned) return null;
    const id = slug(cleaned);
    if (!id) return null;
    register({
      id, label: cleaned, kind: 'side', role: 'Sketched', want: '', look: '', signature: '', swatches: [], aliases: [], planned: true,
    });
    return id;
  };

  const edges: BoardEdge[] = [];
  const edgeKeys = new Set<string>();
  const addEdge = (from: string, to: string, kind: EdgeKind, label: string, bidirectional = false) => {
    if (!from || !to || from === to) return;
    const pairKey = [from, to].sort().join('::') + '::' + kind;
    if (edgeKeys.has(pairKey)) return;
    edgeKeys.add(pairKey);
    edges.push({
      id: `${from}-${to}-${edges.length}`,
      from, to, kind,
      label: firstSentence(label, 72).replace(/\.$/, ''),
      ...(bidirectional ? { bidirectional: true } : {}),
    });
  };

  // 1. Explicit notes ("Cast map", "How they fit", "The plan") come first so Paige's own framing wins.
  const mapNotes = blocks.filter(b => b.type === 'Notes' && /^(?:cast map|how they fit|the plan)$/i.test(b.name.trim()));
  let hasExplicitMap = false;
  for (const note of mapNotes) {
    const parsed = parseNoteMap(note.body);
    for (const w of parsed.wants) {
      const id = resolveId(w.who, true);
      if (id && id !== 'you') {
        const node = nodes.get(id)!;
        if (!node.want) node.want = firstSentence(w.want, 100);
        if (/\{\{\s*user\s*\}\}|\byou\b/i.test(w.want) && !parsed.edges.length) {
          addEdge(id, 'you', inferEdgeKind('->', '', w.want), w.want);
        }
      }
    }
    for (const e of parsed.edges) {
      const from = resolveId(e.from, true), to = resolveId(e.to, true);
      if (from && to) {
        hasExplicitMap = true;
        addEdge(from, to, e.kind, e.label, e.bidirectional);
      }
    }
  }

  // 2. Fill in missing ties from character, persona, location and faction sheets so brought-back cards also light up.
  const hasAnyPair = (a: string, b: string) => edges.some(e => (e.from === a && e.to === b) || (e.from === b && e.to === a));

  for (const b of blocks) {
    if (b.type !== 'Main character' && b.type !== 'Side character' && b.type !== 'Persona') continue;
    const fromId = b.type === 'Persona' ? 'you' : resolveId(b.name);
    if (!fromId) continue;

    if (fromId !== 'you' && !hasAnyPair(fromId, 'you')) {
      const drive = parseDrive(b.body);
      const secWant = sections(b.body).get('what they want from {{user}}') ?? sections(b.body).get('what they want') ?? '';
      const wantFromUser = fieldOf(b.body, 'What they want from {{user}}') || fieldOf(b.body, 'What they want') || secWant || (drive?.wants && /\{\{\s*user\s*\}\}|\byou\b/i.test(drive.wants) ? drive.wants : '');
      const withUser = fieldOf(b.body, 'With {{user}}');
      if (wantFromUser) addEdge(fromId, 'you', inferEdgeKind('->', 'want', wantFromUser), wantFromUser);
      else if (withUser) addEdge(fromId, 'you', inferEdgeKind('--', '', withUser), withUser, true);
      else if (b.type === 'Main character' && (drive?.wants || fieldOf(b.body, 'Goal'))) {
        addEdge(fromId, 'you', 'want', drive?.wants || fieldOf(b.body, 'Goal'));
      }
    }

    const relSec = sections(b.body).get('relationships') ?? '';
    for (const line of relSec.split('\n')) {
      const m = /^[ \t]*[-*•]?[ \t]*[*_]*([^:\n]{2,45})[*_]*[ \t]*:[ \t]*(.+)$/.exec(line.trim());
      if (!m) continue;
      const targetId = resolveId(m[1], false);
      if (targetId && targetId !== fromId && !hasAnyPair(fromId, targetId)) {
        const desc = m[2].trim();
        const kind = inferEdgeKind('->', '', desc);
        addEdge(fromId, targetId, kind, desc, kind === 'ally' || kind === 'clash');
      }
    }

    // Mentioned cast members in Connection to the main cast or Drive.But
    const conn = [fieldOf(b.body, 'Connection to the main cast'), parseDrive(b.body)?.but ?? ''].filter(Boolean).join('. ');
    if (conn) {
      for (const other of nodes.values()) {
        if (other.id === fromId || other.id === 'you' || hasAnyPair(fromId, other.id)) continue;
        const first = other.label.split(/\s+/)[0];
        const re = new RegExp(`\\b(${other.label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}${first.length > 3 ? `|${first.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}` : ''})\\b`, 'i');
        if (re.test(conn)) addEdge(fromId, other.id, inferEdgeKind('->', '', conn), conn);
      }
    }
  }

  // Locations & Factions -> Notable people / Part of
  for (const b of blocks) {
    if (b.type !== 'Location' && b.type !== 'Faction') continue;
    const placeId = resolveId(b.name);
    if (!placeId) continue;
    const partOf = fieldOf(b.body, 'Part of');
    if (partOf) {
      const parentId = resolveId(partOf, false);
      if (parentId && !hasAnyPair(placeId, parentId)) addEdge(placeId, parentId, 'tie', `part of ${partOf}`);
    }
    const notable = sections(b.body).get('notable people') ?? sections(b.body).get('key members') ?? '';
    for (const other of nodes.values()) {
      if (other.id === placeId || other.id === 'you' || (other.kind !== 'lead' && other.kind !== 'side')) continue;
      if (notable && new RegExp(`\\b${other.label.split(/\s+/)[0].replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(notable) && !hasAnyPair(other.id, placeId)) {
        addEdge(other.id, placeId, 'tie', b.type === 'Faction' ? 'member' : 'found here');
      }
    }
  }

  // One-line engine summary if we have a lead with a Drive
  const mainBlock = blocks.find(b => b.type === 'Main character');
  const mainDrive = mainBlock ? parseDrive(mainBlock.body) : null;
  const whoUser = pName ? pName.split(/\s+/)[0] : 'the player';
  let engine = '';
  if (mainBlock && mainDrive?.wants) {
    let w = firstSentence(mainDrive.wants, 85, whoUser).replace(/\.$/, '');
    if (/^(?:wants?|needs?)\b/i.test(w)) w = w[0].toLowerCase() + w.slice(1);
    else if (/^to\b/i.test(w)) w = `wants ${w[0].toLowerCase()}${w.slice(1)}`;
    else w = `wants to ${w[0].toLowerCase()}${w.slice(1)}`;
    const b = mainDrive.but ? firstSentence(mainDrive.but, 130, whoUser).replace(/\.$/, '') : '';
    const bLow = b ? (/^(?:the |a |an |his |her |their )/i.test(b) || b.startsWith(whoUser) ? b : b[0].toLowerCase() + b.slice(1)) : '';
    const joined = `${mainBlock.name} ${w}${bLow ? ` — but ${bLow}` : ''}`;
    engine = joined.endsWith('…') ? joined : `${joined}.`;
  }

  return {
    nodes: [...nodes.values()],
    edges,
    threads: parseThreads(blocks),
    engine,
    hasExplicitMap,
  };
}

/**
 * Plain-words snapshot of what is visually on the Story Board right now,
 * injected with the notebook so Paige knows where everything sits and how it looks.
 */
export function boardSummaryText(blocks: Block[]): string {
  if (!blocks.length) return '### On your Story Board right now\nJust {{user}}\'s gold center pin on an empty board. Nothing else pinned yet.';
  const g = buildBoardGraph(blocks);
  const lines: string[] = ['### On your Story Board right now (what {{user}} sees on the Board)'];
  const you = g.nodes.find(n => n.id === 'you')!;
  const swatchText = (n: BoardNode) => {
    const parts = n.swatches.map(s => `${s.part} ${s.name}`);
    if (n.signature) parts.push(`signature: ${n.signature}`);
    return parts.length ? ` [${parts.join(', ')}]` : '';
  };
  lines.push(`- Center pin [YOU, gold]: ${you.label} (${you.role})${swatchText(you)}`);

  const outer = g.nodes.filter(n => n.id !== 'you');
  if (!outer.length) {
    lines.push('- Outer pins: none yet.');
  } else {
    const badgeOf: Record<BoardNode['kind'], string> = {
      you: 'YOU, gold', lead: 'LEAD, violet', side: 'CAST, cyan', faction: 'FACTION, coral', location: 'PLACE, green', other: 'NOTE',
    };
    lines.push('- Pinned around {{user}}:');
    for (const n of outer) {
      const tag = n.planned ? 'SKETCH, dashed — in How they fit only, no dossier built yet' : badgeOf[n.kind];
      lines.push(`  - [${tag}] ${n.label}${n.role && !n.planned ? ` — ${n.role}` : ''}${swatchText(n)}${n.want ? ` | wants: ${n.want}` : ''}`);
    }
  }

  if (!g.edges.length) {
    lines.push('- Lines drawn: none yet.');
  } else {
    const kindDesc: Record<EdgeKind, string> = {
      want: 'violet want →', clash: 'red clash ✕', ally: 'green ally ―', secret: 'amber dashed secret ?', tie: 'slate link ·',
    };
    const byId = new Map(g.nodes.map(n => [n.id, n.label]));
    lines.push('- Lines drawn on the wall:');
    for (const e of g.edges) {
      const a = byId.get(e.from) ?? e.from, b = byId.get(e.to) ?? e.to;
      lines.push(`  - ${a} ${e.bidirectional ? '↔' : '→'} ${b} (${kindDesc[e.kind]}): ${e.label}`);
    }
  }

  const connectedIds = new Set(g.edges.flatMap(e => [e.from, e.to]));
  const floating = outer.filter(n => !connectedIds.has(n.id)).map(n => n.label);
  if (floating.length) lines.push(`- Unconnected pins (sitting on the board with no line yet): ${floating.join(', ')}.`);
  else if (outer.length >= 2) {
    const crossCast = g.edges.some(e => e.from !== 'you' && e.to !== 'you');
    if (!crossCast) lines.push('- Board shape note: every line points to {{user}} like spokes on a wheel — nobody in the cast has a clash, alliance or secret with anyone else yet.');
  }

  if (g.threads.length) {
    lines.push(`- Threads in motion tracks under the web: ${g.threads.map((t, i) => `0${i + 1} "${t.title}" (${t.steps.length} steps)`).join('; ')}.`);
  } else {
    lines.push('- Threads in motion tracks: none up yet (waiting on Scenario).');
  }
  return lines.join('\n');
}
