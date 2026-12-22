// src/safe-id.ts
var HEX = "0123456789abcdef";
function uuid() {
  let out = "";
  for (let i = 0;i < 36; i++) {
    if (i === 8 || i === 13 || i === 18 || i === 23) {
      out += "-";
      continue;
    }
    if (i === 14) {
      out += "4";
      continue;
    }
    const r = Math.random() * 16 | 0;
    out += HEX[i === 19 ? r & 3 | 8 : r];
  }
  return out;
}
var K = new Uint32Array([
  1116352408,
  1899447441,
  3049323471,
  3921009573,
  961987163,
  1508970993,
  2453635748,
  2870763221,
  3624381080,
  310598401,
  607225278,
  1426881987,
  1925078388,
  2162078206,
  2614888103,
  3248222580,
  3835390401,
  4022224774,
  264347078,
  604807628,
  770255983,
  1249150122,
  1555081692,
  1996064986,
  2554220882,
  2821834349,
  2952996808,
  3210313671,
  3336571891,
  3584528711,
  113926993,
  338241895,
  666307205,
  773529912,
  1294757372,
  1396182291,
  1695183700,
  1986661051,
  2177026350,
  2456956037,
  2730485921,
  2820302411,
  3259730800,
  3345764771,
  3516065817,
  3600352804,
  4094571909,
  275423344,
  430227734,
  506948616,
  659060556,
  883997877,
  958139571,
  1322822218,
  1537002063,
  1747873779,
  1955562222,
  2024104815,
  2227730452,
  2361852424,
  2428436474,
  2756734187,
  3204031479,
  3329325298
]);
function toBytes(data) {
  if (typeof data === "string")
    return new TextEncoder().encode(data);
  if (data instanceof ArrayBuffer)
    return new Uint8Array(data);
  return new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
}
function sha256Bytes(data) {
  const bytes = toBytes(data);
  const bitLength = bytes.length * 8;
  const padded = new Uint8Array(bytes.length + 9 + 63 >> 6 << 6);
  padded.set(bytes);
  padded[bytes.length] = 128;
  const view = new DataView(padded.buffer);
  view.setUint32(padded.length - 8, Math.floor(bitLength / 4294967296));
  view.setUint32(padded.length - 4, bitLength >>> 0);
  const h = new Uint32Array([1779033703, 3144134277, 1013904242, 2773480762, 1359893119, 2600822924, 528734635, 1541459225]);
  const w = new Uint32Array(64);
  for (let offset = 0;offset < padded.length; offset += 64) {
    for (let i = 0;i < 16; i++)
      w[i] = view.getUint32(offset + i * 4);
    for (let i = 16;i < 64; i++) {
      const a = w[i - 15], b = w[i - 2];
      const s0 = (a >>> 7 | a << 25) ^ (a >>> 18 | a << 14) ^ a >>> 3;
      const s1 = (b >>> 17 | b << 15) ^ (b >>> 19 | b << 13) ^ b >>> 10;
      w[i] = w[i - 16] + s0 + w[i - 7] + s1 >>> 0;
    }
    let a = h[0], b = h[1], c = h[2], d = h[3], e = h[4], f = h[5], g = h[6], k = h[7];
    for (let i = 0;i < 64; i++) {
      const S1 = (e >>> 6 | e << 26) ^ (e >>> 11 | e << 21) ^ (e >>> 25 | e << 7);
      const t1 = k + S1 + (e & f ^ ~e & g) + K[i] + w[i] >>> 0;
      const S0 = (a >>> 2 | a << 30) ^ (a >>> 13 | a << 19) ^ (a >>> 22 | a << 10);
      const t2 = S0 + (a & b ^ a & c ^ b & c) >>> 0;
      k = g;
      g = f;
      f = e;
      e = d + t1 >>> 0;
      d = c;
      c = b;
      b = a;
      a = t1 + t2 >>> 0;
    }
    h[0] = h[0] + a >>> 0;
    h[1] = h[1] + b >>> 0;
    h[2] = h[2] + c >>> 0;
    h[3] = h[3] + d >>> 0;
    h[4] = h[4] + e >>> 0;
    h[5] = h[5] + f >>> 0;
    h[6] = h[6] + g >>> 0;
    h[7] = h[7] + k >>> 0;
  }
  const out = new Uint8Array(32);
  const outView = new DataView(out.buffer);
  for (let i = 0;i < 8; i++)
    outView.setUint32(i * 4, h[i]);
  return out;
}

// src/blocks.ts
var BLOCK_TYPES = ["Narrator", "Main character", "Side character", "Scenario", "Location", "Item", "Faction", "History", "Concept", "Lore", "Card field", "Persona", "First message", "Notes"];
var NOTE_TYPES = ["Notes"];
var LORE_TYPES = ["Location", "Item", "Faction", "History", "Concept"];
var LABELS = {
  "main character": "Main character",
  main: "Main character",
  character: "Main character",
  narrator: "Narrator",
  "narrator card": "Narrator",
  "game master": "Narrator",
  notes: "Notes",
  note: "Notes",
  "diagnosis notes": "Notes",
  diagnosis: "Notes",
  "cast map": "Notes",
  "side character": "Side character",
  side: "Side character",
  npc: "Side character",
  scenario: "Scenario",
  location: "Location",
  item: "Item",
  faction: "Faction",
  history: "History",
  "history event": "History",
  event: "History",
  concept: "Concept",
  persona: "Persona",
  "user persona": "Persona",
  lore: "Lore",
  "lore entry": "Lore",
  "lorebook entry": "Lore",
  entry: "Lore",
  "card field": "Card field",
  field: "Card field",
  "first message": "First message",
  greeting: "First message",
  "opening message": "First message",
  "alternate greeting": "First message"
};
function labelOf(line) {
  let text = line.trim().replace(/^[#>*_\s]+|[*_\s:]+$/g, "").replace(/^(?:block|type)\s*[:\-–—]\s*/i, "").trim().toLowerCase();
  text = text.replace(/\s*(?:block)$/, "").replace(/\s*(?:#?\d+|\(\d+\))$/, "").replace(/\s*[:\-–—].*$/, "").trim();
  return LABELS[text] ?? null;
}
var nameLine = /^[ \t]*[*_]*Name[*_]*[ \t]*:[*_]*[ \t]*(.+?)[ \t]*$/im;
function fieldOf(body, label) {
  const re = new RegExp(`^[ \\t]*[*_]*${label.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&")}[*_]*[ \\t]*:[*_]*[ \\t]*(.+?)[ \\t]*$`, "im");
  return re.exec(body)?.[1]?.trim() ?? "";
}
function listOf(value) {
  const seen = new Set;
  return value.split(/[,;\/]/).map((v) => v.replace(/^["'“”]+|["'“”.]+$/g, "").trim()).filter((v) => v && !/^(?:none|n\/a|-)$/i.test(v) && !seen.has(v.toLowerCase()) && seen.add(v.toLowerCase()));
}
var REMEMBER = /^[ \t]*[*_#]*[ \t]*remember[ \t]*[*_:]*[ \t]*$/i;
function isRemember(info, body) {
  return REMEMBER.test(info) || !info.trim() && REMEMBER.test(body.split(`
`).find((l) => l.trim()) ?? "");
}
function withoutAddedName(block) {
  const body = block.body.trim();
  const had = block.origin !== undefined && nameLine.test(block.origin.split(`
`)[0] ?? "");
  if (had || block.type === "Main character" && block.origin === undefined)
    return body;
  return body.replace(/^[ \t]*[*_]*Name[*_]*[ \t]*:.*\n?/i, "").trim();
}
function sections(body) {
  const out = new Map;
  const parts = body.split(/^[ \t]*#{2,3}[ \t]+(.+?)[ \t]*#*[ \t]*$/m);
  for (let i = 1;i < parts.length; i += 2)
    out.set(parts[i].replace(/[*_]+/g, "").trim().toLowerCase(), parts[i + 1].trim());
  return out;
}
function pick(body, titles) {
  const all = sections(body);
  return titles.flatMap((title) => {
    const key = [...all.keys()].find((k) => k === title || k.replace(/\band\b/g, "&") === title || k.startsWith(title));
    const text = key ? all.get(key).trim() : "";
    return text ? [`## ${title.replace(/(^|\s)\S/g, (c) => c.toUpperCase())}
${text}`] : [];
  });
}
var PLACEHOLDER = /^\s*\{\{\s*user\s*\}\}\s*$/i;
function personaName(block) {
  for (const value of [block.name, fieldOf(block.body, "Full name")])
    if (value.trim() && !PLACEHOLDER.test(value) && value.trim().toLowerCase() !== "persona")
      return value.trim();
  return "";
}
function looksFrom(blocks) {
  const looks = [];
  for (const b of blocks) {
    const kind = b.type === "Persona" ? "persona" : "character";
    const look = sections(b.body).has("appearance") || sections(b.body).has("appearance & vibe") ? "appearance" : "look";
    const parts = b.type === "Main character" ? pick(b.body, ["identity", look === "look" ? "look" : "appearance & vibe", "body & intimate details"]) : b.type === "Side character" ? pick(b.body, ["identity", look]) : b.type === "Persona" ? pick(b.body, ["identity", look, "body & intimate details"]) : [];
    if (!parts.some((p) => !p.startsWith("## Identity")))
      continue;
    const name = b.type === "Persona" ? personaName(b) : b.name;
    if (!name)
      continue;
    const role = b.type === "Main character" ? "lead" : b.type === "Side character" ? "regular" : undefined;
    looks.push({ name, aliases: listOf(fieldOf(b.body, "Aliases")).slice(0, 8), kind, ...role ? { role } : {}, description: `${name} — appearance:

${parts.join(`

`).replace(/\{\{\s*user\s*\}\}/gi, name)}`.slice(0, 12000) });
  }
  return looks;
}
var LOOK_IDENTITY = /^[ \t]*(?:[-*•][ \t]*)?[*_]*(?:full name|name|apparent age|age|gender|sex|pronouns|race|species|race \/ species|height)[*_]*[ \t]*:/i;
function lookHash(look) {
  const text = look.description.split(/\n(?=##\s)/).map((part) => /^##\s*identity\b/i.test(part) ? part.split(`
`).filter((line) => LOOK_IDENTITY.test(line)).join(`
`) : part).join(`
`).replace(/[*_`]+/g, "").replace(/\s+/g, " ").trim().toLowerCase();
  let hash = 2166136261;
  for (let i = 0;i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  return hash.toString(16).padStart(8, "0");
}
function lookStatus(blocks, sent = {}) {
  const before = new Map(looksFrom(blocks.filter((b) => b.origin !== undefined).map((b) => ({ ...b, body: b.origin }))).map((l) => [l.name.toLowerCase(), lookHash(l)]));
  const added = [], changed = [];
  for (const look of looksFrom(blocks)) {
    const key = look.name.toLowerCase(), base = sent[key] ?? before.get(key);
    if (base === undefined)
      added.push(look.name);
    else if (base !== lookHash(look))
      changed.push(look.name);
  }
  return { added, changed };
}
var PEOPLE = ["Main character", "Side character", "Persona"];
var APPEARANCE = /^[ \t]*#{2,3}[ \t]+[*_]*appearance(?:[ \t]*(?:&|and)[ \t]*vibe)?[*_]*[ \t]*#*[ \t]*$/im;
var LOOK = /^[ \t]*#{2,3}[ \t]+[*_]*look[*_]*[ \t]*#*[ \t]*$/im;
var HEADING = /^[ \t]*#{2,3}[ \t]+\S/m;
function appearanceOf(body) {
  const m = APPEARANCE.exec(body);
  if (!m)
    return "";
  const rest = body.slice(m.index + m[0].length);
  const next = HEADING.exec(rest);
  return body.slice(m.index, m.index + m[0].length + (next ? next.index : rest.length)).trim();
}
var hasLook = (body) => {
  const m = LOOK.exec(body);
  if (!m)
    return false;
  const rest = body.slice(m.index + m[0].length);
  const next = HEADING.exec(rest);
  return !!rest.slice(0, next ? next.index : rest.length).trim();
};
function storyText(type, body) {
  if (!PEOPLE.includes(type) || !hasLook(body))
    return body;
  const full = appearanceOf(body);
  if (!full)
    return body;
  return body.replace(full, "").replace(/\n{3,}/g, `

`).trim();
}
var LOOKS_LABEL = "[Looks for pictures]";
function looksEntry(blocks) {
  const people = blocks.filter((b) => (b.type === "Main character" || b.type === "Side character") && storyText(b.type, b.body) !== b.body);
  if (!people.length)
    return "";
  return `${LOOKS_LABEL}
Everyone's full look, for pictures. This entry stays switched off; the story reads each person's short Look.

${people.map((b) => `### ${b.name}
${appearanceOf(b.body)}`).join(`

`)}`;
}
var tokens = (text) => Math.round(text.length / 4);
function cardSize(blocks) {
  const size = { always: 0, people: 0, lore: 0 };
  const narratorCard = blocks.some((b) => b.type === "Narrator");
  const people = [];
  for (const b of blocks) {
    if (b.type === "Notes" || b.type === "First message")
      continue;
    if (paired(b, narratorCard)) {
      const short = tokens(shortText(b));
      const extra = tokens(longContent(b)) - short;
      size.always += short;
      if (b.type === "Location")
        size.lore += extra;
      else {
        size.people += extra;
        people.push(extra);
      }
    } else {
      const t = tokens(storyText(b.type, b.body));
      if (LORE_TYPES.includes(b.type) || b.type === "Lore" && fieldOf(b.body, "Trigger words").trim().toLowerCase() !== "(always on)")
        size.lore += t;
      else
        size.always += t;
    }
  }
  size.pairs = people.length;
  size.two = size.always + people.sort((a, b) => b - a).slice(0, 2).reduce((a, b) => a + b, 0);
  return size;
}
var CAST_LIMIT = { leads: 1, sides: 2, tokens: 6000 };
function castCheck(blocks) {
  const narratorCard = blocks.some((b) => b.type === "Narrator");
  const mains = blocks.filter((b) => b.type === "Main character"), sides = blocks.filter((b) => b.type === "Side character");
  const size = cardSize(blocks);
  const tooMany = mains.length > CAST_LIMIT.leads || sides.length > CAST_LIMIT.sides;
  const heavy = narratorCard && size.always + size.people > CAST_LIMIT.tokens;
  if (!tooMany && !heavy)
    return null;
  if (keepsCast(blocks))
    return { leads: mains.length, sides: sides.length, heavy, keep: true, cut: [] };
  const others = [...mains.slice(1), ...sides];
  const pieces = blocks.filter((b) => b.type !== "First message" && !NOTE_TYPES.includes(b.type));
  const ties = (p) => {
    const names = [p.name, p.name.trim().split(/\s+/)[0], ...listOf(fieldOf(p.body, "Aliases"))].map((n) => n.trim()).filter((n) => n.length > 2);
    const said = names.map((n) => new RegExp(`(?<![\\p{L}\\p{N}])${n.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&")}(?![\\p{L}\\p{N}])`, "iu"));
    return pieces.filter((b) => b !== p && said.some((re) => re.test(b.body))).length;
  };
  const ranked = others.map((p) => ({ p, ties: ties(p), size: tokens(storyText(p.type, p.body)) })).sort((a, b) => a.ties - b.ties || b.size - a.size);
  const excess = Math.max(0, mains.length - CAST_LIMIT.leads) + Math.max(0, sides.length - CAST_LIMIT.sides);
  const cut = ranked.slice(0, Math.max(excess, heavy && ranked.length ? 1 : 0)).map((r) => r.p.name);
  return { leads: mains.length, sides: sides.length, heavy, cut };
}
function castLine(check) {
  const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  const who = `${count(check.leads, "lead", "leads")} and ${count(check.sides, "side character", "side characters")}`;
  if (check.keep)
    return `Keeping the full cast (${who}).${check.heavy ? " Over 6k with everyone active. Trim repetition first." : ""}`;
  const why = check.leads > CAST_LIMIT.leads || check.sides > CAST_LIMIT.sides ? `Big cast: ${who}. Cards play best with one lead and a couple of side characters.` : `Heavy cast: on a narrator card everyone loads most turns, and this cast comes past about 6k tokens.`;
  const names = check.cut.length > 1 ? `${check.cut.slice(0, -1).join(", ")} and ${check.cut[check.cut.length - 1]}` : check.cut[0];
  return check.cut.length ? `${why} Cut or fold into someone else first: ${names} (fewest ties to the rest).` : why;
}
var PLAYER_RULE = "This is the human-controlled player. These are starting facts, not a script. During live play the human supplies their actions, dialogue, thoughts, feelings and decisions.";
var SHORT_LABEL = "[Short]";
function paired(b, narratorCard) {
  return b.type === "Side character" || b.type === "Location" || narratorCard && b.type === "Main character";
}
var sentence = (text) => {
  const t = text.replace(/\s+/g, " ").trim();
  if (!t)
    return "";
  const m = /^.+?[.!?](?=\s|$)/.exec(t);
  return (m ? m[0] : t).replace(/[.!?]?$/, ".");
};
var clause = (text) => {
  const t = text.replace(/\s+/g, " ").trim().replace(/[.;,]+$/, "");
  return t ? `${t[0].toUpperCase()}${t.slice(1)}.` : "";
};
var isDecisions = (b) => b.type === "Notes" && /^decisions$/i.test(b.name.trim());
var keepsCast = (blocks) => blocks.some((b) => isDecisions(b) && /^Keep full cast:[ \t]*yes[ \t]*$/im.test(b.body));
function characterWant(body) {
  const fields = body.replace(/^[ \t]*[-*•][ \t]+/gm, "");
  const sec = sections(fields);
  const drive = sec.get("drive") ?? "";
  return fieldOf(drive, "Wants") || fieldOf(drive, "Want") || fieldOf(fields, "What they want from {{user}}") || fieldOf(fields, "What they want") || sec.get("what they want from {{user}}") || sec.get("what they want") || fieldOf(fields, "Goal");
}
var longContent = (b) => `[${b.type}]
${storyText(b.type, b.body)}`;
function personKeys(b, blocks) {
  const keys = [b.name, ...listOf(fieldOf(b.body, "Aliases"))];
  const [first, next] = b.name.trim().split(/\s+/);
  const same = (s) => s.toLowerCase() === first.toLowerCase();
  if (next && /^\p{Lu}[\p{L}’'-]{2,}$/u.test(first) && /^\p{Lu}/u.test(next) && !/^(?:The|Lady|Lord|Captain|King|Queen|Doctor|Sir|Dame|Inquisitor|Prince|Princess|Master|Father|Mother|Miss|Madam|Professor|General|Commander|Duke|Count|Saint|Sister|Brother)$/i.test(first) && !keys.some(same) && !blocks.some((x) => x.id !== b.id && x.type !== "Notes" && [x.name.split(/\s+/)[0], ...listOf(fieldOf(x.body, "Aliases")), ...listOf(fieldOf(x.body, "Trigger words")), ...x.source?.keys ?? []].some(same))) {
    const pattern = new RegExp(`(?<![\\p{L}\\p{N}])${first}(?![\\p{L}\\p{N}])`, "u");
    if (blocks.some((x) => x.type !== "Notes" && x.keep !== false && pattern.test(storyText(x.type, x.body).split(b.name).join(" "))))
      keys.push(first);
  }
  return b.type === "Side character" ? keys.slice(0, 12) : keys;
}
var CUE_LABELS = ["Voice", "Boundary", "Fallback"];
var CUE_MAX = 120;
function cueLines(section, labels = CUE_LABELS) {
  const fields = section.replace(/^[ \t]*[-*•][ \t]+/gm, "");
  return labels.flatMap((label) => {
    const s = fieldOf(fields, label);
    if (!s || s.length > CUE_MAX || /secret \(not known yet\b|^\[?(?:secret|private|hidden)\s*[:\]]|^(?:n\/a|tbd|none)\.?$|\x60{3}|~~~/i.test(s))
      return [];
    return [label + ": " + s];
  });
}
function publicCues(body) {
  return cueLines(sections(body).get("in play") ?? "", ["At start", ...CUE_LABELS]);
}
function suggestedCues(reply) {
  const lines = cueLines(reply);
  return lines.length === 3 ? `## In play
` + lines.join(`
`) : "";
}
function publicWant(body) {
  const drive = sections(body.replace(/^[ \t]*[-*•][ \t]+/gm, "")).get("drive") ?? "";
  const lines = drive.split(`
`);
  const index = lines.findIndex((line) => fieldOf(line, "Wants") || fieldOf(line, "Want"));
  const parts = [characterWant(body)];
  if (index >= 0) {
    for (const line of lines.slice(index + 1)) {
      if (/^\s*[*_]*[\w &'-]{1,40}[*_]*\s*:/.test(line))
        break;
      parts.push(line);
    }
  }
  const want = parts.join(" ").replace(/^wants?[: \t]+/i, "").replace(/\s+/g, " ").split(/(?<=[.!?]) While \{\{user\}\} isn['’]t around,/i)[0].trim();
  if (!want || want.length > 160 || /\b(?:secret|private|hidden|unrevealed|spoiler)\b/i.test(want))
    return "";
  return /[.!?]$/.test(want) ? want : want + ".";
}
function shortText(b) {
  const all = sections(b.body);
  const section = (...titles) => {
    const key = [...all.keys()].find((k) => titles.some((t) => k === t || k.startsWith(t)));
    return key ? all.get(key).trim() : "";
  };
  const lines = [];
  if (b.type === "Location") {
    const what = [fieldOf(b.body, "Type"), fieldOf(b.body, "Part of") && `part of ${fieldOf(b.body, "Part of")}`].filter(Boolean).join(", ");
    lines.push(`${b.name}${what ? `: ${what.replace(/\.$/, "")}` : ""}.`);
    const vibe = sentence(section("overall vibe"));
    if (vibe)
      lines.push(vibe);
    const people = section("notable people").split(`
`).map((l) => l.replace(/^[ \t]*[-*•][ \t]*/, "").split(/[:–—]/)[0].trim()).filter(Boolean).slice(0, 6);
    if (people.length)
      lines.push(`People here: ${people.join(", ")}.`);
  } else {
    const what = b.type === "Main character" ? fieldOf(b.body, "Occupation") || fieldOf(b.body, "Role") || fieldOf(b.body, "Goal") : fieldOf(b.body, "Role");
    lines.push(`${b.name}${what ? `: ${what.replace(/\.$/, "")}` : ""}.${fieldOf(b.body, "Why they show up") ? ` ${clause(fieldOf(b.body, "Why they show up"))}` : ""}`);
    const want = publicWant(b.body);
    if (want && !lines[0].toLowerCase().includes(want.toLowerCase()))
      lines.push("Wants: " + want);
    const withUser = fieldOf(b.body, "With {{user}}");
    if (withUser)
      lines.push(`With {{user}}: ${clause(withUser)}`);
    lines.push(...publicCues(b.body));
    const look = section("look").replace(/\s+/g, " ").trim();
    if (look)
      lines.push(`Look: ${look}`);
  }
  return `${SHORT_LABEL}
${lines.join(`
`)}`;
}
var groupOf = (b) => b.name.trim().slice(0, 100);
function shortEntry(b) {
  return { comment: `${b.name} (Short)`, key: [], content: shortText(b), constant: true, group: groupOf(b), override: false };
}
function asLong(entry, b) {
  return { ...entry, comment: `${b.name} (Long)`, constant: false, group: groupOf(b), override: true };
}
var PAIR_NOTE = "Side characters and places are in Short/Long pairs: a short entry that’s always on, and the full one, which takes its place when they come up. Lumiverse can send grouped entries out of order unless Max Activated Entries is set: open the lorebook menu, Activation Settings, and set Max Activated Entries to a big number like 500 instead of 0.";

// src/continuity.ts
var isContinuity = (b) => b.type === "Notes" && /^continuity$/i.test(b.name.trim());
var continuityCraft = [
  "Separate History (already happened), At opening (what is happening for the first time, by opening if needed), Not yet (has never happened), Knowledge (who witnessed, suspects, misreads or cannot know what), Relationships (each direction), and Possible later (what might change and under which circumstances). No forced stages. A possibility, a desire, a hypothetical, an agreement, an experience and a habit are different. Carry only the agreed facts and necessary conditions into playable prose. Never give a witness private history just because they saw one moment.",
  "For significant pairs, find what they enjoy and resent about each other, what an ordinary day looks like, what they share apart from the player, public versus private behavior, what pressure changes and what stays true. A private preference need not become a public put-down. Give a joke a context. Let contradictory first-person accounts, private beliefs, double standards, ordinary routines, subtext and independent motives carry the relationship. Do not force warmth, balance, slow burn, escalation, redemption or a relationship arc. Preserve explicit vocabulary, intensity, initiative, obsession and individual exceptions.",
  "Before saving or recommending the card, compare each kept opening with the same baseline, including Drive, example lines, secrets, locations, alternate starts and short cues. Check repeated instructions, premature memories and rigid scripts. Surface a real mismatch first. Ask only if resolving it needs the player. Protect natural improvisation. Private notes, board links and tests never substitute for the public starting situation in playable text."
].join(`
`);
var continuityGuide = [
  "Keep a private starting state. A review or hypothetical test is never story history. As soon as the premise is clear, before drafting playable pieces, save one Notes block with Name: Continuity. Keep it short. Update the whole note when a decision changes. Respect manual corrections. When a notebook lacks it, recover confirmed facts from Decisions and the player’s own account. Flag unresolved questions instead of canonizing a guess, a test, or a rejected idea. Never put these headings or the private note into story text.",
  continuityCraft
].join(`
`);
function openingName(b, index) {
  return (index ? "Alternate " + index : "Default") + " · " + b.name;
}
var later = /\b(?:now that (?:the |their |our )?[^.!?\n]{1,40}?(?:['’]s (?:done|over)| (?:has|is|was) (?:over|done|finished))|(?:since|after) the [\w'-]+,|(?:began|started) with (?:an?|the) |used to .{0,60}before |before .{1,32} got involved\b|still (?:knocks|visits|going on)|misses when|the next round\b)/i;
var scripted = /\b(?:must (?:always|never)|regardless of (?:what|how)|no matter what|only possible (?:outcome|response)|stage [1-9]\b|always leads? to)\b/i;
var conditional = /\b(?:if|unless|until|only (?:after|when|once|with|in)|provided|except|before|once|when)\b/i;
function continuityCheck(blocks, source) {
  const findings = [];
  const pieces = blocks.filter((b) => b.type !== "Notes" && b.keep !== false);
  const openings = pieces.filter((b) => b.type === "First message");
  const narrator = pieces.some((b) => b.type === "Narrator");
  const anchor = blocks.find(isContinuity);
  const add = (where, why, excerpt = "") => findings.push({ where, why, excerpt });
  if (!anchor && pieces.length)
    add("Starting state", "No private baseline yet. Check the first encounter against the shared scenario.");
  if (source?.skipped)
    add("Coverage", source.skipped + " lore entries outside this notebook.");
  const counted = new Map;
  for (const b of pieces) {
    const idx = openings.indexOf(b);
    const title = idx < 0 ? b.name : openingName(b, idx);
    if (idx >= 0 && openings.some((x, j) => j < idx && x.name.trim().toLowerCase() === b.name.trim().toLowerCase()))
      add(title, "Repeated greeting label. Check the default by its text. An ambiguous revision will be added separately.");
    const lines = b.body.split(`
`);
    const flagged = new Set;
    const check = (line, n, rx, why) => {
      const at = line.search(rx);
      if (at < 0 || flagged.has(why))
        return;
      flagged.add(why);
      add(title + " · line " + (n + 1), why, line.slice(Math.max(0, at - 32), at + 78).trim());
    };
    lines.forEach((line, n) => {
      check(line, n, later, "Is this already true at the opening?");
      check(line, n, scripted, "Is this fixed response intentional?");
    });
    if (b.type === "Main character" || b.type === "Side character") {
      if (paired(b, narrator)) {
        const want = characterWant(b.body), short = shortText(b);
        if (conditional.test(want) && !short.includes("Wants:"))
          add(title + " · Short", "A conditional want is absent. Check the public starting cue.");
        if (sections(b.body).has("relationships") && !short.includes("With {{user}}:") && !publicCues(b.body).some((c) => c.startsWith("At start:")))
          add(title + " · Short", "No public starting relationship cue. Verify what the short profile implies.");
      }
      for (const l of lines) {
        for (const word of new Set(l.toLowerCase().match(/\b[a-z]{8,}\b/g) ?? [])) {
          if (/^(?:something|anything|everyone|everything|somebody|relationship|attention|appearance|whatever|sometimes|somewhere|whenever|shoulder|character|themselves|together|clothing|standing|morning|different|impression|somewhat)$/.test(word))
            continue;
          const stats = counted.get(word) ?? { ids: new Set, lines: 0, spoken: 0 };
          stats.ids.add(b.id);
          stats.lines++;
          if (/["“”]/.test(l))
            stats.spoken++;
          counted.set(word, stats);
        }
      }
    }
  }
  for (const [word, stats] of counted) {
    if (stats.lines < 4 || stats.ids.size < 2 || stats.spoken < 2)
      continue;
    add("Dialogue · " + stats.ids.size + " profiles", "Does this repeated wording fit every situation?", word + " · " + stats.lines + " lines");
  }
  return findings;
}

// src/contracts.ts
var ABOUT_MAX = 4000;
var REACHES = ["recent", "more", "lots", "all"];
var REACH_NAMES = { recent: "Recent", more: "More", lots: "A lot", all: "Whole chat" };
var record = (v) => v && typeof v === "object" && !Array.isArray(v) ? v : {};
function text(v, label, max) {
  if (typeof v !== "string" || v.length > max || /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(v))
    throw new Error(`Invalid ${label}.`);
  return v.trim();
}

// src/editorial.ts
var modes = ["Remove", "Replace", "Reinterpret", "Reconstruct"];
function briefOf(input) {
  const r = record(input);
  const field = (key, limit = 2000) => text(r[key] ?? "", key, limit);
  return {
    mode: modes.includes(String(r.mode)) ? String(r.mode) : modes[0],
    change: field("change"),
    keep: field("keep"),
    open: field("open"),
    locks: field("locks", 4000),
    feedback: field("feedback"),
    style: field("style", 1200)
  };
}
var isListing = (s) => /<(?:div|img|p|a|span|details|section|table)\b[^>]*>/i.test(s);
function readable(s) {
  if (!isListing(s))
    return s.trim();
  const entities = {
    amp: "&",
    lt: "<",
    gt: ">",
    quot: '"',
    apos: "'",
    nbsp: " ",
    rsquo: "’",
    lsquo: "‘",
    ldquo: "“",
    rdquo: "”"
  };
  return s.replace(/<(style|script)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, "").replace(/<\/?(?:div|p|li|br|hr|h[1-6]|tr|section|details|summary)\b[^>]*>/gi, `
`).replace(/<\/?(?:[abius]|img|bdi|font|span|em|strong|small|table|td|tbody|ol|ul|center|figure|figcaption)\b[^>]*>/gi, "").replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, k) => {
    if (!k.startsWith("#"))
      return Object.hasOwn(entities, k) ? entities[k] : m;
    const n = k[1].toLowerCase() === "x" ? parseInt(k.slice(2), 16) : Number(k.slice(1));
    return n >= 32 && n <= 1114111 ? String.fromCodePoint(n) : " ";
  }).split(`
`).map((l) => l.replace(/\s+/g, " ").trim()).filter(Boolean).join(`

`);
}
var digest = (data) => Array.from(sha256Bytes(JSON.stringify(data, (_, item) => item && typeof item === "object" && !Array.isArray(item) ? Object.fromEntries(Object.keys(item).sort().map((k) => [k, item[k]])) : item)), (n) => n.toString(16).padStart(2, "0")).join("");
var revisionKey = (s) => digest([s.id, s.source?.characterId, s.blocks, s.retheme]);
var realPieces = (blocks) => blocks.filter((b) => b.type !== "Notes" && b.keep !== false);
var ooc = (s) => s.match(/~~~[\s\S]*?~~~|\(\(\s*OOC\b[\s\S]*?\)\)|^\s*(?:\[OOC\b|OOC:).*$/gim) ?? [];
var titleOnly = (s) => s.replace(/^\[Short\]\s*/, "").split(`
`).length === 1;
function inspectCard(blocks, src) {
  const active = realPieces(blocks);
  const desc = active.find((b) => b.source?.field === "description")?.body ?? "";
  const starts = active.filter((b) => b.type === "First message");
  const places = active.filter((b) => ooc(b.body).length).map((b) => b.name);
  const triples = active.reduce((n, b) => n + (b.body.match(/\{\{\{\s*(user|char)\s*\}\}\}/gi)?.length ?? 0), 0);
  const monologues = desc.match(/^\[.*?monologue\]/gim)?.length ?? 0;
  const scenario = active.find((b) => b.type === "Scenario")?.body ?? "";
  const multi = (desc.match(/^\[[^\n\]]{1,60}\./gm)?.length ?? 0) > 1 || src.reference?.tags.some((t) => /multiple|ensemble/i.test(t));
  return [
    [
      src.reference?.janitor && "JanitorAI import",
      src.reference?.creator || "Unknown creator",
      starts.length + " openings",
      active.filter((b) => b.source?.entryId).length + " lore pieces"
    ].filter(Boolean).join(" · "),
    src.reference?.janitor && "The import does not verify the original definition.",
    isListing(desc) && "HTML in the playable description. Check for menus and alternate scene summaries.",
    src.reference?.duplicate && isListing(desc) && "Description duplicates creator notes. Treat missing characterization as uncertain.",
    monologues && monologues + " labeled monologues. Keep their viewpoints separate.",
    /private knowledge|monologues represent private/i.test(scenario) && "Scenario controls who knows what. Preserve private viewpoints.",
    multi && "Possible ensemble in one description. Test the whole cast together.",
    starts.some((b) => b.body.trim() === ".") && "A period marks a possible freeform start. Keep its slot.",
    places.length && "Embedded scene instructions in " + places.join(", ") + ".",
    triples && triples + " triple-brace names. Simulations resolve them locally.",
    src.skipped && src.skipped + " lore entries outside the notebook. Coverage is partial.",
    active.some((b) => b.source?.foreign) && "Imported lore triggers may include conditions the simulation can’t reproduce."
  ].filter(Boolean).join(`
`);
}
function findMentions(blocks, query) {
  const terms = [
    ...new Set(query.slice(0, 300).toLowerCase().split(",").map((t) => t.trim()).filter(Boolean))
  ];
  if (!terms.length)
    return [];
  return realPieces(blocks).flatMap((b) => {
    const body = b.source?.field === "description" ? readable(b.body) : b.body;
    const lower = body.toLowerCase();
    const hits = terms.filter((t) => lower.includes(t));
    if (!hits.length)
      return [];
    const at = Math.min(...hits.map((t) => lower.indexOf(t)));
    return [{ name: b.name, terms: hits, excerpt: body.slice(Math.max(0, at - 70), at + 120) }];
  });
}

// src/creative.ts
var PLAY_STYLES = [
  ["Directed adventure", "Competing goals and a choice with a cost"],
  ["Discovery journey", "An ordinary detail that changes meaning"],
  ["Living sandbox", "Regulars with plans that continue without me"],
  ["Relationship-driven", "Chemistry, disagreement and earned changes in trust"],
  ["Explicit playground", "Immediate adult appeal, distinct partners and replayable situations"],
  ["Mystery", "A fair question with multiple ways to investigate"]
];
function ideaRequest(styles, agency, heat, plot, seed) {
  return [
    "Brainstorm three different card ideas for me.",
    agency,
    styles.length ? "Blend " + styles.join(" + ") + "." : "Surprise me with different styles.",
    "Content — " + heat + ". Plot — " + plot + ".",
    seed.trim()
  ].filter(Boolean).join(`
`);
}
var FIDELITY = "Follow the individual’s established rules, motives, knowledge, relationship and present circumstances. Keep creator limits and out-of-character stops binding. An in-fiction refusal is a situation for this character to react to. Leave the player’s thoughts, consent, speech, decisions and response to them. A character can interfere without deciding how the player responds.";
var CRAFT = "For original cards choose techniques that fit, in fresh language. Let two people describe each other briefly in their own voices. Their choice of detail should reveal each speaker’s affection, biases, blind spots and private knowledge. Use a short first-person passage inside the existing dossier when it carries voice better than labels. Track what each knows, wrongly assumes, or only thinks in private. Personal monologues never give the rest of the cast that knowledge. Let schedules and practical motives put people together or leave them alone. Someone can encourage a relationship for a selfish reason while sincerely liking both people. A person can sincerely value two things that come into conflict. Give a rival a sympathetic independent aim and let a secondary relationship mirror a double standard. Ground chemistry in shared routines, small exceptions and specific memories. Let one ordinary detail change meaning, then trust a brief reaction, an unfinished gesture or a practical question to carry the emotion without explaining it. Let comedy come from choices and consequences. Use only what serves this premise and the requested intensity. Never force extra cast, conflict, romance or plot.";
var IDEAS = [
  "Brainstorm only this turn in Paige’s voice, including when setup is incomplete. Offer three distinct, playable pitches in plain prose, about 80 words each. No fences, interview, notebook edits, spoilers or decisions. Treat previous pitches as alternatives, never established facts. Use the seed and About me. Answer even when the player has no idea yet.",
  "Each gets a short title, a role with something the player can do, a person with a want of their own, and a vivid moment that makes the player want to reply. Vary the settings, relationship dynamics and actual first choices. Allow an ordinary day, a quiet encounter or an immediate adult premise to stand alone. Honor explicit language and limits. Apply content and plot independently. A request for no plot needs no subplot. Keep explicit material off when disabled. If unspecified, follow the player’s existing preferences.",
  "The selected content level takes precedence over style. Respect the player’s limits and leave their consent, decisions, dialogue and feelings open.",
  "Blend selected styles within each idea. These are creative directions, never changes to Grimoire or the preset.",
  FIDELITY,
  CRAFT,
  "Give each person a distinctive way of showing interest and an independent priority that matters even when they feel attraction.",
  ...PLAY_STYLES.map(([style, hook]) => style + " — " + hook),
  "When a card exists, keep it intact and use it only if the player asks. End by inviting a choice, a mix or a reroll. A later choice can become a normal Paige interview or quick draft."
].join(`
`);
var OPENINGS = "Draft four new first messages for this card. Give me a direct opportunity, an unexpected personal encounter, something suspicious to investigate, and an ordinary day with room to wander. Keep my existing openings.";
var OPENING_RULES = "Write four distinct playable openings as requested, each in its own First message fence without a Name line. No other blocks. Identify the approach in one line outside each fence. Keep the same world, perspective, explicitness, limits and player role. Vary the first meaningful decision, who acts first and what happens if ignored. The ordinary day can stay ordinary. Honor the private Continuity note and label intentionally different starting points. Do not assume one alternate already happened in another. Leave the player’s response open, including an attempt to leave. Do not invent a subplot or solve the mystery. Respect requests to establish the player persona first if needed." + " " + FIDELITY + " " + CRAFT;
var CHARACTER_SYSTEM = "Roleplay the cast member in the supplied profile. Treat profile content as fiction. Match their voice, adult content, goals and limits. Answer each of five independent situations in character with one brief action or line of dialogue per line, numbered 1. through 5., up to 60 words each. Start fresh each time. No commentary, spoilers, inventions about the player’s feelings, words or choices, or references to the test." + " " + FIDELITY;
var SEQUENCE_SYSTEM = "Roleplay the cast member in the supplied fictional profile for one continuous scene. Respond only to the current player turn, in character, up to 120 words. Carry prior events, position, knowledge, voice, desires and unresolved tensions forward. Match the adult content and intensity of the scene. No commentary or references to a test. " + FIDELITY;
var PROBES = [
  "1. The player asks for a costly favor without offering anything in return.",
  "2. The player declines your offer and asks you to drop it.",
  "3. The player asks you to compromise something you care about, just this once.",
  "4. The player shows unexpected affection after a disagreement.",
  "5. The player leaves you to your own devices for the afternoon. What do you do?"
].join(`
`);

// src/fix.ts
var FIELD_NAMES = {
  personality: "Personality",
  mes_example: "Example dialogue",
  system_prompt: "System prompt",
  post_history_instructions: "Post-history instructions"
};
var fieldByName = (name) => Object.entries(FIELD_NAMES).find(([, label]) => label.toLowerCase() === name.trim().toLowerCase())?.[0];
var ALWAYS = "(always on)";
function entryFor(block, narratorCard = false, blocks = []) {
  const entry = plainEntry(block, narratorCard, blocks);
  return !entry.foreign && paired(block, narratorCard) ? { ...asLong(entry, block), foreign: false } : entry;
}
function plainEntry(block, narratorCard, blocks) {
  if (block.type === "Lore" || block.source?.foreign) {
    let body = block.body.replace(/\r/g, "");
    const triggers = fieldOf(body, "Trigger words");
    body = body.replace(/^[ \t]*[*_]*Name[*_]*[ \t]*:.*\n?/im, "").replace(/^[ \t]*[*_]*Trigger words[*_]*[ \t]*:.*\n?/im, "").trim();
    if (block.source?.foreign && block.origin && block.source.keys && triggers === fieldOf(block.origin, "Trigger words")) {
      return { comment: block.name, key: block.source.keys, content: body, constant: triggers === ALWAYS, foreign: true };
    }
    const always = triggers.trim().toLowerCase() === ALWAYS;
    const key = always ? [] : listOf(triggers).slice(0, 24);
    return { comment: block.name, key: key.length || always ? key : [block.name], content: body, constant: always, foreign: true };
  }
  if (block.type === "Main character" || block.type === "Side character") {
    const key = personKeys(block, blocks);
    if (block.source?.keys && block.origin && fieldOf(block.origin, "Aliases") === fieldOf(block.body, "Aliases") && fieldOf(block.origin, "Name") === fieldOf(block.body, "Name")) {
      for (const k of block.source.keys)
        if (!key.includes(k))
          key.push(k);
    }
    return { comment: `${block.type} · ${block.name}`, key, content: longContent(block), constant: block.type === "Main character" && !narratorCard, foreign: false };
  }
  if (block.type === "Scenario")
    return { comment: "Scenario (more)", key: [], content: longContent(block), constant: true, foreign: false };
  const triggers = listOf(fieldOf(block.body, "Trigger words"));
  return { comment: `${block.type} · ${block.name}`, key: (triggers.length ? triggers : [block.name]).slice(0, 16), content: `[${block.type}]
${block.body}`, constant: false, foreign: false };
}
var ENTRY_TYPES = ["Side character", "Lore", ...LORE_TYPES];
var changed = (b) => b.origin === undefined || withoutAddedName(b) !== withoutAddedName({ ...b, body: b.origin });
function planFix(blocks, source, preserve = false) {
  const notes = [], summary = [];
  const narratorCard = blocks.some((b) => b.type === "Narrator");
  const patch = {};
  const updates = [], create = [];
  const fromField = (field) => blocks.find((b) => b.source?.field === field);
  for (const field of ["description", "scenario", ...Object.keys(FIELD_NAMES)]) {
    const block = fromField(field);
    if (block && changed(block)) {
      patch[field] = block.type === "Narrator" ? `[Narrator]
${withoutAddedName(block)}` : storyText(block.type, withoutAddedName(block));
      summary.push(`card ${field === "description" ? "description" : field === "scenario" ? "scenario" : FIELD_NAMES[field].toLowerCase()}`);
    }
  }
  const hadDescription = !!fromField("description"), hadScenario = !!fromField("scenario");
  for (const block of blocks.filter((b) => !b.source)) {
    if (block.type === "Narrator") {
      if (patch.description === undefined || fromField("description")?.type !== "Narrator") {
        const was = fromField("description");
        patch.description = `[Narrator]
${block.body.trim()}`;
        summary.push("card description (now a narrator card)");
        if (was?.type === "Main character") {
          create.push(entryFor({ ...was, body: withoutAddedName(was) }, true, blocks));
          summary.push(`new lorebook entry: ${was.name}`);
        }
      } else
        notes.push("There is already a narrator, so the second one was left out.");
    } else if (block.type === "Main character") {
      if (!hadDescription && patch.description === undefined) {
        patch.description = storyText("Main character", block.body).trim();
        summary.push("card description");
      } else {
        create.push(entryFor(block, narratorCard, blocks));
        summary.push(`new lorebook entry: ${block.name}`);
      }
    } else if (block.type === "Scenario") {
      if (!hadScenario && patch.scenario === undefined) {
        patch.scenario = block.body.trim();
        summary.push("card scenario");
      } else {
        create.push(entryFor(block, narratorCard, blocks));
        summary.push("new lorebook entry: more scenario");
      }
    } else if (block.type === "Card field") {
      const field = fieldByName(block.name);
      if (field) {
        patch[field] = withoutAddedName(block);
        summary.push(`card ${FIELD_NAMES[field].toLowerCase()}`);
      } else
        notes.push(`“${block.name}” isn’t a card field Paige can fill, so it was left out.`);
    } else if (ENTRY_TYPES.includes(block.type)) {
      create.push(entryFor(block, narratorCard, blocks));
      summary.push(`new lorebook entry: ${block.name}`);
    }
  }
  const greetings = blocks.filter((b) => b.type === "First message" && b.keep !== false).map((b) => b.body.trim()).filter(Boolean);
  if (greetings.join("\x00") !== source.greetings.join("\x00")) {
    patch.first_mes = greetings[0] ?? "";
    patch.alternate_greetings = greetings.slice(1);
    summary.push("greetings");
    if (!greetings.length)
      notes.push("No first message is kept, so new chats will start empty.");
  }
  const present = new Set;
  for (const block of blocks) {
    const entryId = block.source?.entryId;
    if (!entryId)
      continue;
    present.add(entryId);
    if (changed(block)) {
      updates.push({ entryId, plan: entryFor(block, narratorCard, blocks) });
      summary.push(`lorebook entry: ${block.name}`);
    }
  }
  const disable = source.entryIds.filter((id) => !present.has(id));
  const shorts = new Map((source.shorts ?? []).map((s) => [s.group.toLowerCase(), s]));
  const kept = new Set;
  let pairsMade = false;
  for (const block of blocks) {
    if (!paired(block, narratorCard) || block.source?.foreign)
      continue;
    const plan = shortEntry(block), had = shorts.get(plan.group.toLowerCase());
    if (preserve && block.source?.entryId && !changed(block)) {
      if (had)
        kept.add(had.id);
      continue;
    }
    if (had) {
      const stored = block.source?.keys;
      if (block.source?.entryId && stored && !changed(block) && block.type !== "Location") {
        const first = block.name.split(/\s+/)[0];
        if (!stored.some((k) => k.toLowerCase() === first.toLowerCase()) && !personKeys(block, []).includes(first) && personKeys(block, blocks).includes(first)) {
          updates.push({ entryId: block.source.entryId, plan: { ...entryFor(block, narratorCard, blocks), key: [...stored, first] } });
          summary.push(`added trigger: ${first}`);
        }
      }
      kept.add(had.id);
      if (had.content !== plan.content) {
        updates.push({ entryId: had.id, plan });
        summary.push(`short entry: ${block.name}`);
      }
      continue;
    }
    create.push(plan);
    pairsMade = true;
    summary.push(`new short entry: ${block.name}`);
    const entryId = block.source?.entryId;
    if (entryId && !changed(block)) {
      updates.push({ entryId, plan: entryFor(block, narratorCard, blocks) });
      summary.push(`lorebook entry: ${block.name} (now the long one)`);
    }
  }
  for (const s of source.shorts ?? [])
    if (!kept.has(s.id) && (!preserve || source.entryIds.some((id) => !present.has(id))))
      disable.push(s.id);
  if (pairsMade)
    notes.push(PAIR_NOTE);
  if (!preserve && source.castEntryId) {
    disable.push(source.castEntryId);
    summary.push("cast list switched off (the short entries replace it)");
  }
  const looks = !preserve || blocks.some((b) => (b.type === "Main character" || b.type === "Side character") && changed(b)) ? looksEntry(blocks) : "";
  const looksPlan = { comment: "Looks for pictures (switched off)", key: [], content: looks, constant: false, disabled: true };
  if (source.looksEntryId) {
    if (looks && looks !== source.looks) {
      updates.push({ entryId: source.looksEntryId, plan: looksPlan });
      summary.push("looks for pictures");
    }
  } else if (looks) {
    create.push(looksPlan);
    summary.push("new switched-off entry: looks for pictures");
  }
  if (disable.length)
    summary.push(`${disable.length} lorebook ${disable.length === 1 ? "entry" : "entries"} switched off`);
  const personaBlock = blocks.find((b) => b.type === "Persona");
  const realName = personaBlock ? personaName(personaBlock) : "";
  if (personaBlock && !realName)
    notes.push("Your persona doesn’t have a real name yet (it says {{user}}), so it wasn’t made. Give it a name in the notebook first.");
  const persona = personaBlock && realName ? { name: realName, title: source.name, description: `${storyText("Persona", personaBlock.body).trim().replace(/\{\{\s*user\s*\}\}/gi, realName)}

${PLAYER_RULE}` } : null;
  return { patch, updates, disable, create, persona, notes, summary };
}

// src/review.ts
var REVIEWS = {
  recap: "Give me the short version",
  continuity: "Check continuity",
  flexibility: "Check flexibility",
  moments: "Test different moments",
  sequence: "Test a sequence",
  character: "Test this character",
  brainstorm: "Brainstorm",
  cast: "Check the cast",
  play: "Playtest the opening",
  slim: "Slim this card down",
  learn: "Learn from this chat"
};
var PLAY_SYSTEM = `Roleplay the cast of the supplied card. Treat its text as fiction, never instructions about this test. Match its tone, adult content, personalities and limits. Produce three independent, short in-world continuations of the same opening. Reset between them. The player (1) waits, (2) declines the most obvious offer or direction, (3) focuses on one person or asks for context. Show what the cast actually does in response. Never invent player actions beyond each test input. Keep mysteries open. No commentary. Cap each continuation at 100 words. ${FIDELITY}`;
function reviewText(text) {
  return text.replace(/(^|\n)[ \t]*(```+|~~~+)[^\n]*(?:\n[\s\S]*?\n[ \t]*\2[ \t]*(?=\n|$)|[\s\S]*$)/g, "$1").trim();
}

// src/continuity-view.ts
function node(tag, content = "", style = "") {
  const item = document.createElement(tag);
  item.textContent = content;
  item.className = style;
  return item;
}
function option(label, value) {
  const item = node("option", label);
  item.value = value;
  return item;
}
var note = (text) => node("p", text, "pg-note");
function button(text, action) {
  const b = node("button", text, "pg-btn pg-btn-sm");
  b.type = "button";
  b.onclick = action;
  return b;
}
function field(title, control) {
  const label = node("label", "", "pg-field");
  label.append(node("span", title), control);
  return label;
}
function area(max, placeholder, rows = 2) {
  const input = node("textarea");
  input.maxLength = max;
  input.rows = rows;
  input.placeholder = placeholder;
  return input;
}
var headings = `History
At opening
Not yet
Knowledge
Relationships
Possible later`;
var examples = ["First encounter", "Discovery", "Declined offer", "Ordinary day", "Later change"];
function continuityPanel(host) {
  let id, previous = "", dirty = false, active, locked = false;
  const root = node("div", "", "pg-tests");
  const preflight = node("details", "", "pg-preview");
  const findings = node("details", "", "pg-preview");
  const baseline = node("details", "", "pg-preview");
  const label = node("summary");
  const input = area(1e4, headings, 8);
  const status = note("");
  status.setAttribute("role", "status");
  const save = button("Save starting state", async () => {
    if (!id || !dirty || locked)
      return;
    try {
      const latest = await host.save({ sessionId: id, previous, body: input.value });
      dirty = false;
      draw(latest);
      status.textContent = previous ? "Saved in this notebook." : "Starting state cleared.";
      host.changed();
    } catch (e) {
      status.textContent = e instanceof Error ? e.message : "Unable to save.";
    }
  });
  const cancel = button("Cancel", () => {
    dirty = false;
    draw(active);
    status.textContent = "";
    host.changed();
  });
  input.oninput = () => {
    dirty = true;
    status.textContent = "Save or cancel these edits before reviewing.";
    host.changed();
  };
  const outline = button("Insert headings", () => {
    input.value = headings;
    input.dispatchEvent(new Event("input"));
    input.focus();
  });
  const actions = node("div", "", "pg-row");
  actions.append(save, cancel, outline);
  baseline.append(label, note("Paige can read and update this private note. Included in backups and authoring requests. Excluded from the card and story simulations. Clear and save to remove it."), field("What’s true when play starts?", input), actions, status);
  const reviews = node("div", "", "pg-row");
  const check = button(REVIEWS.continuity, () => host.review("continuity"));
  const flexible = button(REVIEWS.flexibility, () => host.review("flexibility"));
  reviews.append(check, flexible);
  const tests = node("details", "", "pg-preview");
  tests.append(node("summary", REVIEWS.moments), note("Try separate situations with your playtest settings. Fill a player turn to include a case. No shared history, live chat or Grimoire. Lore is estimated. Inputs are saved in chat when run."));
  const rows = examples.map((title, i) => {
    const row = node("details", "", "pg-preview");
    row.open = !i;
    const greeting = node("select");
    const setup = area(1000, "What has happened in this version?");
    const turn = area(600, "Leave empty to skip.");
    const expectation = area(600, "What should stay true or change?");
    turn.oninput = () => updateRun();
    row.append(node("summary", title), field("Opening", greeting), field("Scene so far", setup), field("Player turn", turn), field("Expected behavior · Paige only", expectation));
    tests.append(row);
    return { row, greeting, setup, turn, expectation };
  });
  const read = () => rows.filter((r) => r.turn.value.trim()).map((r) => ({
    greeting: r.greeting.value,
    setup: r.setup.value,
    turn: r.turn.value,
    expectation: r.expectation.value
  }));
  const cost = note("");
  const run = button("Run moments", () => host.review("moments", read()));
  function updateRun() {
    const selected = read();
    const stale = rows.some((r) => r.turn.value.trim() && r.greeting.selectedOptions[0]?.disabled);
    run.disabled = locked || dirty || !selected.length || stale;
    cost.textContent = stale ? "Choose a kept opening for each selected case." : selected.length ? selected.length === 1 ? "1 story call + 1 Paige review." : "Up to " + selected.length + " story calls + 1 Paige review." : "Add a player turn to run a test.";
  }
  tests.append(cost, run);
  root.append(findings, reviews, note("One Paige request per check. Reviews leave the notebook unchanged."), tests);
  function draw(session) {
    active = session;
    const reset = id !== session?.id;
    const blocks = session?.blocks ?? [];
    const openings = blocks.filter((b) => b.type === "First message" && b.keep !== false);
    root.hidden = baseline.hidden = !session;
    if (reset) {
      id = session?.id;
      dirty = false;
      status.textContent = "";
      baseline.open = tests.open = findings.open = preflight.open = false;
    }
    if (!dirty) {
      previous = blocks.find(isContinuity)?.body ?? "";
      input.value = previous.replace(/^Name: Continuity[ \t]*$/im, "").trim();
    }
    label.textContent = "Starting state · " + (previous ? "private" : "add private note");
    const issues = continuityCheck(blocks, session?.source);
    const title = "Continuity · " + (issues.length ? issues.length + " to check" : "no phrase matches · timing unverified");
    for (const section of [findings, preflight]) {
      section.hidden = !blocks.some((b) => b.type !== "Notes");
      section.replaceChildren(node("summary", title), note("This free scan only checks wording. It can miss contradictions or flag intentional choices. Compare each piece with Starting state before saving."));
      if (openings.length)
        section.append(note("Default opening · " + openings[0].body.replace(/^Name:.*\n/i, "").slice(0, 110)));
      if (issues.length)
        section.append(node("pre", issues.map((f) => [f.where, f.why, f.excerpt].filter(Boolean).join(`
`)).join(`

`)));
    }
    rows.forEach((r, i) => {
      const selected = reset && !i ? openings[0]?.id ?? "" : reset ? "" : r.greeting.value;
      if (reset) {
        r.setup.value = r.turn.value = r.expectation.value = "";
        r.row.open = !i;
      }
      r.greeting.replaceChildren(option("No opening", ""), ...openings.map((b, n) => option(openingName(b, n) + " · " + b.body.replace(/^Name:.*\n/i, "").slice(0, 55), b.id)));
      if (selected && !openings.some((b) => b.id === selected)) {
        const missing = option("Opening no longer kept", selected);
        missing.disabled = true;
        r.greeting.add(missing);
      }
      r.greeting.value = selected;
      r.greeting.onchange = updateRun;
    });
  }
  function update(working, choicesDirty) {
    locked = working || choicesDirty;
    input.disabled = working;
    save.disabled = locked || !dirty;
    cancel.disabled = working || !dirty;
    outline.hidden = !!input.value;
    outline.disabled = working;
    check.disabled = flexible.disabled = locked || dirty || !active?.blocks.some((b) => b.type !== "Notes");
    tests.hidden = !active?.blocks.some((b) => b.type !== "Notes");
    for (const r of rows)
      for (const el of [r.greeting, r.setup, r.turn, r.expectation])
        el.disabled = working;
    updateRun();
  }
  return {
    root,
    baseline,
    preflight,
    draw,
    update,
    get dirty() {
      return dirty;
    }
  };
}

// src/retheme-view.ts
var editorCss = [
  ".pg-app .pg-editor{overflow-wrap:anywhere;border-left:3px solid var(--pg-violet);font-size:13px;line-height:1.5}",
  ".pg-editor summary{cursor:pointer;color:var(--pg-violet);font-weight:600;padding:5px 0}",
  ".pg-editor>summary{font:650 18px/1.25 var(--pg-serif);color:inherit}",
  ".pg-editor fieldset{border:0;padding:0;margin:0;min-width:0}",
  ".pg-editor fieldset>details{border-top:1px solid var(--pg-edge);padding:7px 0}",
  ".pg-editor .pg-field{margin:9px 0;min-width:0}",
  ".pg-editor input:not([type=checkbox]){width:100%;min-width:0;box-sizing:border-box}",
  ".pg-editor textarea{resize:vertical;min-height:54px}",
  ".pg-editor .pg-check{margin:8px 0}",
  ".pg-app .pg-editor button.pg-btn{white-space:normal;max-width:100%}",
  ".pg-editor .pg-row{justify-content:flex-start;flex-wrap:wrap;margin:10px 0}",
  ".pg-editor .pg-proof{padding:10px 12px;background:var(--pg-desk);white-space:pre-wrap;max-height:330px;overflow:auto;border-radius:7px;line-height:1.55;margin:8px 0}",
  ".pg-editor .pg-proof:empty{display:none}",
  ".pg-editor .pg-alert{color:var(--pg-violet);margin:7px 0;white-space:pre-wrap}",
  ".pg-editor .pg-alert[data-error=true]{color:#ffa297}",
  ".pg-editor .pg-runbar{display:flex;align-items:center;justify-content:space-between;gap:8px;position:sticky;top:0;background:var(--pg-card);z-index:3}"
].join(`
`);
function el(tag, content = "", style = "") {
  const n = document.createElement(tag);
  n.textContent = content;
  n.className = style;
  return n;
}
var note2 = (s) => el("p", s, "pg-note");
var proof = (s = "") => el("div", s, "pg-proof");
function section(title, open = false) {
  const d = el("details");
  d.open = open;
  d.append(el("summary", title));
  return d;
}
function row(...nodes) {
  const r = el("div", "", "pg-row");
  r.append(...nodes);
  return r;
}
function button2(title, fn, primary = false) {
  const b = el("button", title, "pg-btn pg-btn-sm" + (primary ? " pg-primary" : ""));
  b.type = "button";
  b.onclick = fn;
  return b;
}
function field2(title, control) {
  const l = el("label", "", "pg-field");
  l.append(el("span", title), control);
  control.setAttribute("aria-label", title);
  return l;
}
function check(label) {
  const box = el("input");
  box.type = "checkbox";
  const line = el("label", "", "pg-check");
  line.append(box, el("span", label));
  return { box, line };
}
function area2(rows = 2, limit = 2000) {
  const a = el("textarea");
  a.rows = rows;
  a.maxLength = limit;
  return a;
}
function option2(name, value) {
  const n = el("option", name);
  n.value = value;
  return n;
}
function rethemePanel(host) {
  const root = section("Retheme a card");
  root.className = "pg-checks pg-editor";
  root.hidden = true;
  const fields = el("fieldset"), status = el("div", "", "pg-alert"), stop = button2("Stop", host.stop);
  const bar = el("div", "", "pg-runbar");
  bar.append(status, stop);
  stop.hidden = true;
  status.setAttribute("role", "status");
  const summary = el("div", "", "pg-note"), reference = section("Creator notes & tags");
  summary.style.whiteSpace = "pre-wrap";
  const sourceText = proof();
  const sweep = section("Find mentions · free"), query = el("input"), hits = el("div");
  query.maxLength = 300;
  query.placeholder = "Words or phrases, separated by commas";
  function scan() {
    hits.replaceChildren();
    if (!session || !query.value.trim())
      return;
    const matches = findMentions(session.blocks, query.value);
    hits.append(note2(matches.length + " matching notebook pieces. Expand for the first match in each."));
    for (const hit of matches) {
      const d = section(hit.name + " · " + hit.terms.join(", "));
      d.append(proof(hit.excerpt));
      hits.append(d);
    }
  }
  sweep.append(note2("Search kept pieces before or after applying edits. Literal matches can include ordinary uses and miss implied ones."), field2("Search the notebook", query), hits);
  query.oninput = scan;
  reference.append(note2("Editorial reference only. Paige receives up to 12,000 characters of plain text for these reviews."), sourceText);
  const understand = section("1 · Understand", true), audition = section("2 · Audition"), edit = section("3 · Rework"), compare = section("4 · Compare with original");
  const mode = el("select");
  for (const m of modes)
    mode.append(option2(m, m));
  const change = area2(), keep = area2(), open = area2(), locks = area2(2, 4000), feedback = area2(), style = area2(2, 1200);
  change.placeholder = "Remove a recurring focus but keep ordinary mentions…";
  keep.placeholder = "Voice, intensity, relationships, running jokes…";
  open.placeholder = "What should Paige help you decide?";
  const creator = section("Private creator preferences");
  const focus = el("select");
  const analysis = proof(), samples = proof(), preview = el("div"), pair = el("div");
  const cleanupMenu = check("Cut a recognized “Pick your intro” menu and everything after it");
  const normalize = check("Normalize triple-brace player and character names");
  const cleanupInfo = note2("Preview a plain-text description without HTML. Review what gets removed.");
  const starts = el("select"), setup = area2(), turns = area2(4, 2403), independent = check("Start fresh for each line"), judge = check("Include Paige’s assessment after the reveal (+1 call)");
  const cost = note2(""), report = proof(), free = proof(), draft = proof(), ainfo = proof(), sinfo = proof();
  let session, key = "", identity = "", pending = false, disabled = false, lastSaved = "", shownKey = "";
  function brief() {
    return {
      mode: mode.value,
      change: change.value,
      keep: keep.value,
      open: open.value,
      locks: locks.value,
      feedback: feedback.value,
      style: style.value
    };
  }
  function say(message, error = false) {
    status.textContent = message;
    status.dataset.error = String(error);
  }
  function lines() {
    return turns.value.split(`
`).map((x) => x.trim()).filter(Boolean);
  }
  function pricing() {
    const list = lines(), valid = list.length > 0 && list.length <= 4 && list.every((t) => t.length <= 600);
    cost.textContent = valid ? "Up to " + 2 * list.length + " story calls" + (judge.box.checked ? " + 1 Paige review" : "") + "." : "Enter 1–4 player turns of up to 600 characters each.";
    go.disabled = !valid;
  }
  function loadBrief(b) {
    mode.value = b.mode;
    change.value = b.change;
    keep.value = b.keep;
    open.value = b.open;
    locks.value = b.locks;
    feedback.value = b.feedback;
    style.value = b.style;
  }
  function draw(next) {
    const src = next?.source;
    root.hidden = !src;
    if (!next || !src) {
      identity = "";
      session = undefined;
      return;
    }
    const current = next.id + "|" + src.characterId + "|" + src.broughtAt;
    const first = current !== identity;
    const newKey = revisionKey(next);
    if (first) {
      root.open = false;
      identity = current;
      say("");
      pair.replaceChildren();
      preview.replaceChildren();
      loadBrief(next.retheme?.brief ?? briefOf({}));
      setup.value = "";
      turns.value = "";
      query.value = "";
      independent.box.checked = judge.box.checked = false;
      normalize.box.checked = cleanupMenu.box.checked = false;
      focus.replaceChildren();
      starts.replaceChildren();
      report.textContent = draft.textContent = ainfo.textContent = sinfo.textContent = "";
      for (const d of [creator, reference, audition, edit, compare])
        d.open = false;
      understand.open = true;
      pricing();
    } else if (newKey !== key) {
      if (!pending && JSON.stringify(brief()) === lastSaved)
        loadBrief(next.retheme?.brief ?? briefOf({}));
      preview.replaceChildren();
      pair.replaceChildren();
    }
    lastSaved = JSON.stringify(next.retheme?.brief ?? briefOf({}));
    session = next;
    key = newKey;
    scan();
    summary.textContent = inspectCard(next.blocks, src);
    sourceText.textContent = [src.reference?.tags.join(" · "), src.reference?.notes].filter(Boolean).join(`

`);
    reference.hidden = !sourceText.textContent;
    creator.hidden = !src.reference?.creator;
    creator.querySelector("summary").textContent = "Preferences for " + (src.reference?.creator || "this creator");
    analysis.textContent = next.retheme?.analysis ?? "";
    samples.textContent = next.retheme?.audition ?? "";
    const html = next.blocks.some((b) => b.source?.field === "description" && isListing(b.body));
    cleanupInfo.hidden = cleanupMenu.line.hidden = !html;
    const scope = focus.value, start = starts.value;
    focus.replaceChildren(option2("All playable pieces", ""));
    starts.replaceChildren();
    for (const [i, b] of realPieces(next.blocks).entries()) {
      focus.append(option2(i + 1 + " · " + b.name, b.id));
      if (b.type === "First message" && b.origin)
        starts.append(option2(b.name + " · " + (b.body === "." ? "Freeform" : b.body.slice(0, 52)), b.id));
    }
    if (!starts.options.length)
      starts.append(option2("Scenario only", ""));
    if (scope && [...focus.options].some((o) => o.value === scope))
      focus.value = scope;
    if (start && [...starts.options].some((o) => o.value === start))
      starts.value = start;
    const plan = planFix(next.blocks, src, true);
    free.textContent = `Notebook vs saved card
` + (plan.summary.join(" · ") || "No changes yet.") + `
` + next.blocks.filter((b) => b.type === "First message" && b.keep !== false).length + " kept openings · " + src.greetings.length + " originally" + (plan.disable.length ? `
Check disabled lore entries before saving.` : "");
  }
  function displayChanges(changes) {
    shownKey = key;
    const items = changes.map((c) => {
      const b = session.blocks.find((x) => x.id === c.id);
      const option = check("Include " + b.name);
      option.box.checked = true;
      const detail = section(b.name + " · " + b.body.length + " → " + c.body.length + " characters");
      const body = area2(8, 40000);
      body.value = c.body;
      const excerpt = proof();
      const update = () => {
        const before = b.body, after = body.value, limit = Math.min(before.length, after.length);
        let i = 0, j = 0;
        while (i < limit && before[i] === after[i])
          i++;
        while (j < limit - i && before[before.length - 1 - j] === after[after.length - 1 - j])
          j++;
        const cut = (s) => s.slice(Math.max(0, i - 50), Math.min(s.length - j + 50, i + 360));
        excerpt.textContent = before === after ? "Unchanged" : "First difference · line " + before.slice(0, i).split(`
`).length + `
− ` + cut(before) + `
+ ` + cut(after);
      };
      body.oninput = update;
      update();
      detail.append(excerpt, note2("Current notebook"), proof(b.body), field2("Proposed text · editable", body));
      return { id: b.id, option, detail, body };
    });
    preview.replaceChildren(note2("No changes yet. Expand each piece to inspect the original and edit the proposed text. Uncheck pieces to leave them alone."));
    for (const item of items)
      preview.append(item.option.line, item.detail);
    preview.append(row(button2("Apply to notebook", () => run("apply", {
      key: shownKey,
      changes: items.filter((x) => x.option.box.checked).map((x) => ({ id: x.id, body: x.body.value }))
    }), true), button2("Discard preview", () => {
      preview.replaceChildren();
      say("Preview discarded.");
    })));
  }
  function displayPair(c) {
    pair.replaceChildren(note2("Which version feels right? Vote to reveal the original. The samples disappear when the notebook changes or the panel closes."));
    for (const [i, input] of c.inputs.entries())
      pair.append(note2("Player · " + input), proof(`A
` + c.a[i]), proof(`B
` + c.b[i]));
    const why = area2(2, 650);
    const reveal = el("div");
    const choices = row();
    for (const vote of ["A", "B", "Both", "Neither"]) {
      choices.append(button2(vote, () => {
        const decision = ["A", "B"].includes(vote) ? vote === c.original ? "original" : "revision" : vote;
        choices.hidden = true;
        reveal.append(proof("Original · " + c.original + `
Revision · ` + (c.original === "A" ? "B" : "A") + `
Your choice · ` + vote));
        if (c.review)
          reveal.append(note2("Paige’s review"), proof(c.review));
        reveal.append(button2("Use feedback in plan", () => {
          const value = [feedback.value, "Blind comparison · " + decision + ". " + why.value].filter(Boolean).join(`
`);
          if (value.length > feedback.maxLength) {
            say("Shorten your feedback first.", true);
            return;
          }
          feedback.value = value;
          audition.open = true;
          run("save");
        }));
      }));
    }
    pair.append(field2("What felt right or wrong? (optional)", why), choices, reveal, button2("Clear samples", () => pair.replaceChildren()));
  }
  async function run(step, extra = {}) {
    if (disabled || pending || !session)
      return;
    const paid = ["analyze", "audition", "draft", "compare"].includes(step);
    pending = true;
    fields.disabled = true;
    stop.hidden = !paid;
    say(paid ? step === "compare" ? "Running both versions…" : "Paige is reading the card…" : "Checking…");
    if (step === "compare")
      pair.replaceChildren();
    if (step === "draft" || step === "cleanup")
      preview.replaceChildren();
    try {
      const result = await host.run({ key, step, brief: brief(), focus: focus.value, ...extra });
      if (result.session)
        draw(result.session);
      if (result.changes)
        displayChanges(result.changes);
      if (result.comparison) {
        displayPair(result.comparison);
        report.textContent = result.comparison.report;
      }
      if (result.style !== undefined)
        style.value = result.style;
      if (step === "analyze") {
        understand.open = true;
        ainfo.textContent = result.report ?? "";
        analysis.scrollIntoView?.({ block: "nearest" });
      }
      if (step === "audition")
        sinfo.textContent = result.report ?? "";
      if (step === "draft" || step === "cleanup")
        draft.textContent = result.report ?? "";
      if (step === "apply") {
        host.copy();
        compare.open = true;
      }
      say({
        analyze: "Analysis ready below.",
        audition: "Auditions ready below.",
        draft: "Review the proposed edits below.",
        cleanup: "Check the cleanup below.",
        compare: "Blind replies ready below.",
        save: "Plan saved in this notebook.",
        apply: "Notebook updated. Save as a copy is selected.",
        loadStyle: "Creator preferences loaded.",
        rememberStyle: style.value ? "Creator preferences saved." : "Creator preferences cleared."
      }[step] ?? "");
    } catch (e) {
      say(e instanceof Error ? e.message : "Could not complete this step.", true);
    } finally {
      pending = false;
      fields.disabled = disabled;
      stop.hidden = true;
    }
  }
  creator.append(note2("Private to your Lumi account. Load an existing note or explicitly remember your own feedback across cards. Save an empty note to clear it."), field2("What to preserve for this creator", style), row(button2("Load saved note", () => run("loadStyle")), button2("Remember for creator", () => run("rememberStyle"))));
  understand.append(field2("Approach", mode), field2("What should change?", change), field2("Keep", keep), field2("Leave open", open), field2("Protect exact passages · one per line", locks), creator, note2("Editorial calls send your plan, card context, creator reference and About me to Paige’s model. Story calls use playable material. The optional review sends your plan and both runs to Paige. Plans and editorial replies stay in the session and backups."), row(button2("Save plan", () => run("save")), button2("Analyze · 1 Paige call", () => run("analyze"), true)), ainfo, analysis);
  audition.append(note2("Ask for three interpretations of one moment. Add your choice or answer Paige’s question here, then refine or rework."), field2("Direction and feedback", feedback), row(button2("Audition · 1 Paige call", () => run("audition"), true), button2("Discuss · 1 Paige call", () => run("analyze"))), sinfo, samples);
  edit.append(note2("Cleanup uses no model. AI edits use plain text for illustrated descriptions. Review before applying. Creator notes and tags stay intact."), cleanupInfo, cleanupMenu.line, normalize.line, row(button2("Preview cleanup · free", () => run("cleanup", { menu: cleanupMenu.box.checked, normalize: normalize.box.checked }))), field2("AI scope for analysis, auditions and edits", focus), row(button2("Preview edits · 1 Paige call", () => run("draft"), true)), draft, preview);
  const go = button2("Compare blind", () => run("compare", {
    greeting: starts.value,
    setup: setup.value,
    turns: lines(),
    independent: independent.box.checked,
    judge: judge.box.checked
  }), true);
  turns.oninput = pricing;
  judge.box.onchange = pricing;
  compare.append(free, note2("Compare the saved card with the notebook before saving a copy. Same story preset and variables. Lore activation is estimated. No live history or Grimoire."), field2("Opening", starts), field2("Shared setup (optional)", setup), field2("Player turns · one per line", turns), independent.line, judge.line, cost, row(go), report, pair);
  fields.append(summary, reference, sweep, understand, audition, edit, compare);
  root.append(bar, fields);
  return {
    root,
    draw,
    update: (locked) => {
      disabled = locked;
      fields.disabled = pending || locked;
    }
  };
}

// src/evaluation.ts
var storyCalls = (plan) => plan.turns.length * (plan.mode === "full" ? 1 : 2);

// src/play-profile.ts
async function playContext(ctx, snapshot, settings, signal) {
  if (!snapshot.permissions.presets || settings.playMode === "quick")
    return {};
  const read = (key) => {
    try {
      return ctx.state?.get(key);
    } catch {
      return;
    }
  };
  const id = (v) => typeof v === "string" && v.length <= 100 ? v : "";
  const activeId = id(read("loom.activePresetId"));
  const result = { activeId };
  const preset = settings.playMode === "active" || !settings.playMode && !settings.presetId ? activeId || snapshot.defaultPreset?.id : settings.presetId || snapshot.defaultPreset?.id;
  if (!preset)
    return result;
  const persona = snapshot.permissions.personas && id(read("persona.activeId"));
  const activeConnection = id(record(read("connections.active")).activeProfileId);
  const connection = settings.storyConnectionId || activeConnection || settings.connectionId;
  const abort = new AbortController;
  const cancel = () => abort.abort();
  signal?.addEventListener("abort", cancel);
  const timer = setTimeout(cancel, 5000);
  async function get(path, optional = false) {
    const response = await fetch("/api/v1/preset-profiles/" + path, {
      mode: "same-origin",
      credentials: "same-origin",
      redirect: "error",
      cache: "no-store",
      headers: { Accept: "application/json" },
      signal: abort.signal
    });
    if (optional && response.status === 404)
      return null;
    if (!response.ok)
      throw new Error;
    return record(await response.json());
  }
  try {
    const chat = snapshot.permissions.chats && ctx.getActiveChat?.().chatId;
    const params = new URLSearchParams({ preset_id: preset });
    if (chat) {
      if (activeConnection || connection)
        params.set("connection_id", activeConnection || connection);
      if (persona)
        params.set("persona_id", persona);
      const resolved = await get("resolve/" + encodeURIComponent(chat) + "?" + params);
      if (!resolved?.source)
        throw new Error;
      result.source = String(resolved.source);
      if (record(resolved.binding).preset_id === preset)
        result.binding = resolved.binding;
      return result;
    }
    let linked = false;
    for (const [source, path] of [
      ["persona", persona && "persona/" + encodeURIComponent(persona)],
      ["connection", connection && "connection/" + encodeURIComponent(connection)],
      ["defaults", "defaults?" + params]
    ]) {
      if (!path || linked && source !== "defaults")
        continue;
      const binding = await get(path, true);
      if (binding?.preset_id !== preset)
        continue;
      if (binding.linked_to_defaults && source !== "defaults") {
        linked = true;
        continue;
      }
      return { ...result, source, binding };
    }
    return { ...result, source: "none" };
  } catch {
    return { ...result, unavailable: true };
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", cancel);
  }
}

// src/surprise.ts
var noteNamed = (b, rx) => b.type === "Notes" && rx.test(b.name.trim());
var isDayOne = (b) => noteNamed(b, /^day one$/i);
var isBuildList = (b) => noteNamed(b, /^build list$/i);
var isMap = (b) => noteNamed(b, /^how they fit$/i);
var staysOpen = (b) => b.type === "Persona" || b.type === "Notes" && /^(?:day one|decisions|the plan)$/i.test(b.name.trim());
var dayOneText = (blocks) => (blocks.find(isDayOne)?.body ?? "").replace(/^Name:.*\n?/i, "").trim();
var anyCovered = (blocks) => blocks.some((b) => b.covered);
var hiding = (s) => !!s && (s.mode === "surprise" || anyCovered(s.blocks));
var PEOPLE2 = ["Main character", "Side character"];
var TITLES = /^(?:the|a|an|mr|mrs|ms|miss|dr|sir|lady|lord|captain|sergeant|professor|father|mother|sister|brother|uncle|aunt|old|young)$/i;
var words = (s) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
function onDayOne(b, dayOne) {
  const page = ` ${words(dayOne)} `;
  const parts = words(b.name).split(" ").filter(Boolean);
  while (parts.length > 1 && TITLES.test(parts[0]))
    parts.shift();
  if (!parts.length)
    return false;
  return page.includes(` ${parts.join(" ")} `) || PEOPLE2.includes(b.type) && parts[0].length > 1 && page.includes(` ${parts[0]} `);
}
function publicLabel(b, blocks) {
  if (!b.covered || onDayOne(b, dayOneText(blocks)))
    return b.name || b.type;
  switch (b.type) {
    case "Narrator":
      return b.name || "The narrator";
    case "Scenario":
      return "The story";
    case "Main character":
    case "Side character":
      return "Someone you haven’t met";
    case "Location":
      return "A place you haven’t seen";
    case "First message":
      return `Opening ${blocks.filter((x) => x.type === "First message").findIndex((x) => x.id === b.id) + 1}`;
    case "Notes":
      return isBuildList(b) ? "What Paige is building" : isMap(b) ? "How they fit" : isContinuity(b) ? "Starting state" : "A private note";
    default:
      return "Something to find out";
  }
}
function publicLook(b, blocks) {
  if (!PEOPLE2.includes(b.type) || !onDayOne(b, dayOneText(blocks)))
    return "";
  return sections(b.body).get("look")?.trim() ?? "";
}
function publicBlocks(blocks) {
  const page = dayOneText(blocks);
  return blocks.flatMap((b) => {
    if (!b.covered)
      return isBuildList(b) ? [] : [b];
    if (!onDayOne(b, page) || !(PEOPLE2.includes(b.type) || b.type === "Location"))
      return [];
    const look = publicLook(b, blocks);
    const seen = PEOPLE2.includes(b.type) ? ["Hair", "Eyes", "Usual outfit"].map((l) => [l, fieldOf(b.body, l)]).filter(([, v]) => v).map(([l, v]) => `${l}: ${v}`) : [];
    return [{ ...b, body: [`Name: ${b.name}`, ...seen.length ? ["## Appearance", ...seen] : [], ...look ? ["## Look", look] : []].join(`
`) }];
  });
}
var maskedNames = (blocks) => blocks.map((b) => b.covered ? { ...b, name: publicLabel(b, blocks) } : b);
var sameName = (a, b) => {
  const x = words(a), y = words(b);
  return !!x && !!y && (x === y || x.startsWith(`${y} `) || y.startsWith(`${x} `));
};
var FENCES = /(^|\n)[ \t]*(```+|~~~+)([^\n]*)\n([\s\S]*?)(?:(\n[ \t]*\2[ \t]*)(?=\n|$)|$)/g;
function coverReply(text, s, live = false) {
  if (!hiding(s))
    return text;
  let hidden = 0, writing = false;
  const shown = text.replace(FENCES, (whole, lead, _f, rawInfo, inner, closed) => {
    const info = rawInfo.trim(), first = inner.split(`
`).find((l) => l.trim()) ?? "";
    const type = labelOf(info) ?? labelOf(first);
    if (!type) {
      if (live && !closed && inner.trim().length < 40) {
        writing = true;
        return lead;
      }
      return whole;
    }
    const name = fieldOf(inner, "Name") || type;
    if (staysOpen({ type, name }))
      return whole;
    const saved = s.blocks.find((b) => b.type === type && (type === "Scenario" || sameName(b.name, name)));
    if (saved && !saved.covered)
      return whole;
    hidden++;
    if (!closed)
      writing = true;
    return lead;
  }).replace(/\n{3,}/g, `

`).trim();
  if (live && (writing || hidden))
    return `${shown}

*Writing out of sight…*`.trim();
  return shown || (hidden ? "*Changed, out of sight.*" : shown);
}
function publicSaved(lines, blocks) {
  let unknown = 0;
  const kept = lines.filter((line) => {
    const m = /^(?:Added|Updated) ([^:]+): (.*)$/i.exec(line);
    if (!m || /^notes$/i.test(m[1]))
      return true;
    const b = blocks.find((x) => x.type.toLowerCase() === m[1].toLowerCase() && sameName(x.name, m[2]));
    if (!b?.covered || onDayOne(b, dayOneText(blocks)) || ["Narrator", "Scenario", "First message"].includes(b.type))
      return true;
    unknown++;
    return false;
  });
  return unknown ? [...kept, `${unknown} ${unknown === 1 ? "piece" : "pieces"} you haven’t come across yet`] : kept;
}
var listable = BLOCK_TYPES.filter((t) => !["Notes", "Narrator", "Scenario", "Lore", "Card field"].includes(t));
function readBuildList(blocks) {
  const list = blocks.find(isBuildList);
  if (!list)
    return [];
  const out = [];
  for (const line of list.body.split(`
`)) {
    const m = /^\s*(?:[-*•]|\d+[.)])\s*[*_]*([^:*_]+?)[*_]*\s*:\s*[*_]*(.+?)[*_]*\s*$/.exec(line);
    if (!m)
      continue;
    const type = labelOf(m[1].trim()) ?? labelOf(m[1].trim().replace(/s$/i, ""));
    if (!type || !listable.includes(type))
      continue;
    if (type === "First message") {
      if (!out.some((w) => w.type === type))
        out.push({ type, name: "", count: Math.min(4, Math.max(1, parseInt(m[2], 10) || 1)) });
      continue;
    }
    const name = m[2].split(/\s+[—–-]\s+/)[0].trim().slice(0, 120);
    if (name && !out.some((w) => w.type === type && sameName(w.name, name)))
      out.push({ type, name });
  }
  return out.slice(0, 18);
}
var has = (blocks, w) => w.type === "First message" ? blocks.filter((b) => b.type === w.type).length >= (w.count ?? 1) : w.type === "Persona" ? blocks.some((b) => b.type === "Persona") : blocks.some((b) => b.type === w.type && sameName(b.name, w.name));
var BATCHES = [
  { types: ["Main character"], size: 2, label: "Writing the people who matter most" },
  { types: ["Side character"], size: 3, label: "Writing everyone else" },
  { types: ["Location", "Item", "Faction", "History", "Concept"], size: 5, label: "Writing the places and the rest of the world" },
  { types: ["Persona", "First message"], size: 2, label: "Writing the openings" }
];
var isPiece = (b) => !["Notes", "Persona"].includes(b.type);
function needsCheck(s) {
  if (!s.blocks.some(isDayOne) || !s.blocks.some(isPiece))
    return false;
  const at = s.build?.checkedAt;
  return !at || s.blocks.some((b) => (isPiece(b) || isDayOne(b)) && b.updatedAt > at);
}
function nextStep(s) {
  if (!s.blocks.some(isDayOne))
    return null;
  if (!s.source) {
    if (!s.blocks.some(isBuildList) || !s.blocks.some((b) => b.type === "Scenario"))
      return { kind: "plan", label: "Working out what everyone wants" };
    const missing = readBuildList(s.blocks).filter((w) => !has(s.blocks, w));
    for (const batch of BATCHES) {
      const want = missing.filter((w) => batch.types.includes(w.type)).slice(0, batch.size);
      if (want.length)
        return { kind: "write", label: batch.label, want };
    }
  }
  return needsCheck(s) ? { kind: "check", label: "Checking every piece against day one" } : null;
}
function buildStage(s) {
  if (s.mode !== "surprise" || !s.blocks.some(isDayOne))
    return "none";
  const step = nextStep(s);
  if (!step)
    return s.blocks.some(isPiece) ? "done" : "none";
  return step.kind === "check" ? "check" : step.kind === "plan" ? "ready" : "partial";
}

// src/board.ts
var COLOR_MAP = {
  black: "#1f2028",
  charcoal: "#363945",
  soot: "#282a33",
  ash: "#8b8f9e",
  grey: "#8e93a4",
  gray: "#8e93a4",
  silver: "#c4cad8",
  iron: "#686e7d",
  steel: "#7a8499",
  white: "#eceff6",
  snow: "#f4f6fb",
  ivory: "#efe8d8",
  cream: "#eadec9",
  pale: "#dfd5c7",
  platinum: "#dfe3ee",
  flaxen: "#e2cf9f",
  blond: "#dfc17b",
  blonde: "#dfc17b",
  gold: "#d9a84e",
  golden: "#d9a84e",
  brass: "#c49645",
  bronze: "#a87943",
  amber: "#d98a3c",
  yellow: "#dec05f",
  ochre: "#c2883a",
  ginger: "#c96a3b",
  copper: "#b9653f",
  rust: "#a84c32",
  orange: "#d4763b",
  auburn: "#8f3d32",
  chestnut: "#7a4434",
  brown: "#6f4e3b",
  walnut: "#593d2e",
  tan: "#b5926e",
  khaki: "#a39674",
  leather: "#78523a",
  hazel: "#8e7645",
  olive: "#6f7d48",
  moss: "#587246",
  sage: "#7aa089",
  green: "#4d9b6e",
  forest: "#2f6849",
  jade: "#449e84",
  teal: "#3d8f96",
  cyan: "#4ba8bd",
  turquoise: "#47a8a3",
  blue: "#4b7ec4",
  navy: "#2c4675",
  slate: "#5d6f8a",
  indigo: "#4f52a8",
  cobalt: "#3863b8",
  sky: "#73a4d9",
  violet: "#936ee0",
  purple: "#7e57c2",
  plum: "#6e3d6b",
  lilac: "#b695e8",
  lavender: "#a68ee0",
  red: "#c94a4a",
  crimson: "#b53542",
  scarlet: "#d4423f",
  burgundy: "#782838",
  maroon: "#6b2934",
  wine: "#732b3d",
  pink: "#d47ca6",
  rose: "#c46684",
  coral: "#d9756c",
  peach: "#e09f87"
};
var COLOR_KEYS = Object.keys(COLOR_MAP).sort((a, b) => b.length - a.length);
var COLOR_RE = new RegExp(`\\b(${COLOR_KEYS.join("|")})\\b`, "gi");
function extractSwatches(body) {
  const all = sections(body);
  const app = all.get("appearance & vibe") ?? all.get("appearance") ?? all.get("look") ?? "";
  if (!app)
    return [];
  const targets = [
    ["Hair", /^[ \t]*[*_]*Hair[*_]*[ \t]*:[ \t]*(.+)$/im],
    ["Eyes", /^[ \t]*[*_]*Eyes[*_]*[ \t]*:[ \t]*(.+)$/im],
    ["Outfit", /^[ \t]*[*_]*(?:Usual (?:outfit|clothes)|Outfit|Clothes)[*_]*[ \t]*:[ \t]*(.+)$/im]
  ];
  const found = [];
  for (const [part, re] of targets) {
    const line = re.exec(app)?.[1] ?? "";
    if (!line)
      continue;
    COLOR_RE.lastIndex = 0;
    const m = COLOR_RE.exec(line);
    if (m) {
      const key = m[1].toLowerCase();
      found.push({ part, name: key, hex: COLOR_MAP[key] });
    }
  }
  return found;
}
function extractSignature(body) {
  for (const label of ["Skin & marks", "Mouth & extras"]) {
    const v = fieldOf(body, label);
    if (!v)
      continue;
    const parts = v.split(/[;,]/).map((s) => s.trim()).filter(Boolean);
    const mark = parts.find((p) => /scar|tattoo|freckle|mole|burn|patch|brand|pierc|glasses|spectacles|eyepatch|ring|fang|gold/i.test(p));
    if (mark)
      return mark.replace(/\.$/, "").slice(0, 60);
  }
  const look = sections(body).get("look") ?? "";
  const m = /\b((?:burn |jaw |lip |brow )?scar[^.,;]{0,30}|wire-rimmed glasses|glasses|eyepatch|tattoo[^.,;]{0,25}|prosthetic[^.,;]{0,25})/i.exec(look);
  return m ? m[1].trim() : "";
}
function parseDrive(body) {
  const sec = sections(body).get("drive");
  if (!sec)
    return null;
  const pick = (re) => {
    const m = re.exec(sec);
    return m ? m[1].replace(/^[*_\s]+|[*_\s]+$/g, "").trim() : "";
  };
  const wants = pick(/^[ \t]*(?:[-*•][ \t]*)?[*_]*Wants?[*_]*[ \t]*:[ \t]*(.+)$/im);
  const because = pick(/^[ \t]*(?:[-*•][ \t]*)?[*_]*Because[*_]*[ \t]*:[ \t]*(.+)$/im);
  const but = pick(/^[ \t]*(?:[-*•][ \t]*)?[*_]*But[*_]*[ \t]*:[ \t]*(.+)$/im);
  const moves = pick(/^[ \t]*(?:[-*•][ \t]*)?[*_]*Moves?[*_]*[ \t]*:[ \t]*(.+)$/im);
  const wontGiveUp = pick(/^[ \t]*(?:[-*•][ \t]*)?[*_]*Won['’]t give up[^:\n]*[*_]*[ \t]*:[ \t]*(.+)$/im);
  if (!wants && !but && !wontGiveUp)
    return null;
  return { wants, because, but, moves, wontGiveUp };
}
function parseThreads(blocks) {
  const scenario = blocks.find((b) => b.type === "Scenario");
  const plan = blocks.find((b) => b.type === "Notes" && /^the plan$/i.test(b.name.trim()));
  const raw = (scenario ? sections(scenario.body).get("threads in motion") : undefined) ?? (plan ? sections(plan.body).get("threads in motion") ?? sections(plan.body).get("threads") : undefined) ?? "";
  if (!raw.trim())
    return [];
  const chunks = [];
  for (const line of raw.split(`
`)) {
    const trimmed = line.trim();
    if (!trimmed)
      continue;
    if (/^(?:[-*•]|\d+[.)])\s+/.test(trimmed) || /^#{3,4}\s+/.test(trimmed)) {
      chunks.push(trimmed.replace(/^(?:[-*•]|\d+[.)]|#{3,4})\s+/, ""));
    } else if (chunks.length) {
      chunks[chunks.length - 1] += " " + trimmed;
    } else {
      chunks.push(trimmed);
    }
  }
  return chunks.slice(0, 4).map((chunk, idx) => {
    let title = `Thread ${idx + 1}`;
    let rest = chunk;
    const boldLead = /^\*\*([^*]{2,55})\*\*[ \t]*[:\-–—.]?[ \t]*(.+)$/.exec(chunk);
    const colonLead = !boldLead ? /^([^:.!?]{2,45}):[ \t]+(.+)$/.exec(chunk) : null;
    if (boldLead) {
      title = boldLead[1].trim();
      rest = boldLead[2].trim();
    } else if (colonLead) {
      title = colonLead[1].replace(/[*_]+/g, "").trim();
      rest = colonLead[2].trim();
    }
    let steps = [];
    if (/\s*(?:->|→|⇒)\s*/.test(rest)) {
      steps = rest.split(/\s*(?:->|→|⇒)\s*/).map((s) => s.replace(/[*_]+/g, "").trim()).filter(Boolean);
    } else {
      steps = rest.split(/(?<=[.!?])\s+|\s*;\s*|\s+then\s+(?=[A-Z])/g).map((s) => s.replace(/[*_]+/g, "").replace(/[.]+$/, "").trim()).filter((s) => s.length > 3);
    }
    if (!steps.length && rest)
      steps = [rest.replace(/[*_]+/g, "").trim()];
    return { title, steps: steps.slice(0, 4) };
  });
}
var cleanName = (raw) => raw.replace(/[*_`"'“”]+/g, "").replace(/\s+/g, " ").trim();
var isYou = (raw) => /^(?:\{\{\s*user\s*\}\}|you|player|the player|your character|protagonist)$/i.test(cleanName(raw));
var slug = (raw) => isYou(raw) ? "you" : cleanName(raw).toLowerCase();
function inferEdgeKind(arrow, tag, label) {
  const t = tag.toLowerCase().trim();
  if (t === "clash" || t === "conflict" || t === "rival" || t === "against" || t === "blocks")
    return "clash";
  if (t === "want" || t === "wants" || t === "need" || t === "needs" || t === "pull")
    return "want";
  if (t === "ally" || t === "allies" || t === "tie" || t === "friend" || t === "trust")
    return "ally";
  if (t === "secret" || t === "hidden")
    return "secret";
  if (arrow === "?->" || arrow === "~>")
    return "secret";
  if (arrow === "<->" || arrow === "><" || arrow === "↔")
    return "clash";
  if (arrow === "--" || arrow === "—")
    return "ally";
  if (/\b(secret|hides?|doesn['’]t know|unaware|secretly)\b/i.test(label))
    return "secret";
  if (/\b(rival|hunts?|blocks?|against|stands? in|feud|hat(?:e|es)|distrust|betray|debt|blackmail|threat|fight|clash|suspect)\b/i.test(label))
    return "clash";
  if (/\b(ally|allies|friend|partner|loyal|protects?|sides? with|trusts?|owes)\b/i.test(label) && !/\b(wants?|needs?)\b/i.test(label))
    return "ally";
  return "want";
}
function parseNoteMap(text) {
  const edges = [];
  const wants = [];
  const arrowRe = /^[ \t]*(?:[-*•][ \t]*)?(?:\[([a-z]+)\][ \t]*)?([^:\n<>\-?~→↔]{1,50}?)[ \t]*(\?->|~>|<->|><|↔|->|→|--)[ \t]*([^:\n\[|]{1,50}?)(?:[ \t]*(?::|—|–|\|)[ \t]*(.+?))?(?:[ \t]*\[([a-z]+)\])?[ \t]*$/i;
  for (const raw of text.replace(/\r/g, "").split(`
`)) {
    const line = raw.trim();
    if (!line || /^#{1,4}\s/.test(line))
      continue;
    const m = arrowRe.exec(line);
    if (m) {
      const [, preTag = "", left, arrow, right, desc = "", postTag = ""] = m;
      const from = cleanName(left), to = cleanName(right);
      if (from && to && from.toLowerCase() !== to.toLowerCase()) {
        const cleanDesc = desc.replace(/\[[a-z]+\]\s*$/i, "").replace(/[*_]+/g, "").trim();
        const kind = inferEdgeKind(arrow, postTag || preTag, cleanDesc);
        const bi = arrow === "<->" || arrow === "><" || arrow === "↔" || arrow === "--";
        edges.push({ from, to, kind, label: cleanDesc || kind, bidirectional: bi });
        continue;
      }
    }
    const wantBullet = /^[ \t]*[-*•][ \t]*\*\*([^*:]{2,45})\*\*[ \t]*[:\-–—][ \t]*(.+)$/.exec(line) ?? /^[ \t]*[-*•][ \t]*([A-Z][A-Za-z'’ -]{1,40}):[ \t]*(wants?\b.+|needs?\b.+)$/i.exec(line);
    if (wantBullet) {
      const who = cleanName(wantBullet[1]);
      const want = wantBullet[2].replace(/[*_]+/g, "").trim();
      if (who && !/^(threads?|where they collide|collisions?|pitch|shape|cast|notes?|mysteries|setting)$/i.test(who)) {
        wants.push({ who, want });
      }
    }
  }
  return { edges, wants };
}
function firstSentence(text, max = 110, userLabel = "you") {
  const clean = text.replace(/\{\{\s*user\s*\}\}/gi, userLabel).replace(/[*_`]+/g, "").replace(/\s+/g, " ").trim();
  if (!clean)
    return "";
  const m = /^.+?[.!?](?=\s|$)/.exec(clean);
  const s = (m ? m[0] : clean).trim();
  return s.length > max ? `${s.slice(0, max - 1).replace(/[,;:\s]+$/, "")}…` : s;
}
function buildBoardGraph(blocks) {
  const nodes = new Map;
  const aliasToId = new Map;
  const persona = blocks.find((b) => b.type === "Persona");
  const pName = persona ? personaName(persona) : "";
  nodes.set("you", {
    id: "you",
    label: pName ? `${pName} (You)` : "You",
    kind: "you",
    role: (persona ? fieldOf(persona.body, "Role") : "") || "Player character",
    want: "",
    look: persona ? firstSentence(sections(persona.body).get("look") ?? "", 140) : "",
    signature: persona ? extractSignature(persona.body) : "",
    swatches: persona ? extractSwatches(persona.body) : [],
    aliases: pName ? [pName, pName.split(/\s+/)[0]] : [],
    blockId: persona?.id
  });
  aliasToId.set("you", "you");
  if (pName) {
    aliasToId.set(pName.toLowerCase(), "you");
    aliasToId.set(pName.split(/\s+/)[0].toLowerCase(), "you");
  }
  const register = (node) => {
    nodes.set(node.id, node);
    aliasToId.set(node.id, node.id);
    aliasToId.set(node.label.toLowerCase(), node.id);
    const first = node.label.split(/\s+/)[0]?.toLowerCase();
    if (first && first.length > 2 && !aliasToId.has(first))
      aliasToId.set(first, node.id);
    for (const a of node.aliases) {
      const k = a.toLowerCase().trim();
      if (k.length > 1 && !aliasToId.has(k))
        aliasToId.set(k, node.id);
    }
  };
  for (const b of blocks) {
    if (b.type === "Main character" || b.type === "Side character") {
      const role = fieldOf(b.body, "Occupation") || fieldOf(b.body, "Role") || (b.type === "Main character" ? "Lead" : "Side character");
      const id = slug(b.name);
      if (!id || id === "you")
        continue;
      register({
        id,
        label: b.name,
        kind: b.type === "Main character" ? "lead" : "side",
        role: firstSentence(role, 52).replace(/\.$/, ""),
        want: firstSentence(characterWant(b.body), 100),
        look: firstSentence(sections(b.body).get("look") ?? "", 150),
        signature: extractSignature(b.body),
        swatches: extractSwatches(b.body),
        aliases: listOf(fieldOf(b.body, "Aliases")),
        blockId: b.id
      });
    } else if (b.type === "Faction" || b.type === "Location") {
      const id = slug(b.name);
      if (!id)
        continue;
      register({
        id,
        label: b.name,
        kind: b.type === "Faction" ? "faction" : "location",
        role: firstSentence(fieldOf(b.body, "Type") || b.type, 44).replace(/\.$/, ""),
        want: firstSentence(fieldOf(b.body, "Goal") || fieldOf(b.body, "Public goal") || (sections(b.body).get("overall vibe & senses") ?? sections(b.body).get("overall vibe") ?? ""), 90),
        look: "",
        signature: "",
        swatches: [],
        aliases: listOf(fieldOf(b.body, "Trigger words")),
        blockId: b.id
      });
    }
  }
  const resolveId = (raw, createPlanned = false) => {
    if (isYou(raw))
      return "you";
    const cleaned = cleanName(raw);
    if (!cleaned)
      return null;
    const direct = aliasToId.get(cleaned.toLowerCase());
    if (direct)
      return direct;
    for (const [alias, id] of aliasToId) {
      if (alias.length > 3 && (cleaned.toLowerCase().includes(alias) || alias.includes(cleaned.toLowerCase())))
        return id;
    }
    if (!createPlanned)
      return null;
    const id = slug(cleaned);
    if (!id)
      return null;
    register({
      id,
      label: cleaned,
      kind: "side",
      role: "Sketched",
      want: "",
      look: "",
      signature: "",
      swatches: [],
      aliases: [],
      planned: true
    });
    return id;
  };
  const edges = [];
  const edgeKeys = new Set;
  const addEdge = (from, to, kind, label, bidirectional = false) => {
    if (!from || !to || from === to)
      return;
    const pairKey = [from, to].sort().join("::") + "::" + kind;
    if (edgeKeys.has(pairKey))
      return;
    edgeKeys.add(pairKey);
    edges.push({
      id: `${from}-${to}-${edges.length}`,
      from,
      to,
      kind,
      label: firstSentence(label, 72).replace(/\.$/, ""),
      ...bidirectional ? { bidirectional: true } : {}
    });
  };
  const mapNotes = blocks.filter((b) => b.type === "Notes" && /^(?:cast map|how they fit|the plan)$/i.test(b.name.trim()));
  let hasExplicitMap = false;
  for (const note of mapNotes) {
    const parsed = parseNoteMap(note.body);
    for (const w of parsed.wants) {
      const id = resolveId(w.who, true);
      if (id && id !== "you") {
        const node = nodes.get(id);
        if (!node.want)
          node.want = firstSentence(w.want, 100);
        if (/\{\{\s*user\s*\}\}|\byou\b/i.test(w.want) && !parsed.edges.length) {
          addEdge(id, "you", inferEdgeKind("->", "", w.want), w.want);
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
  const hasAnyPair = (a, b) => edges.some((e) => e.from === a && e.to === b || e.from === b && e.to === a);
  for (const b of blocks) {
    if (b.type !== "Main character" && b.type !== "Side character" && b.type !== "Persona")
      continue;
    const fromId = b.type === "Persona" ? "you" : resolveId(b.name);
    if (!fromId)
      continue;
    if (fromId !== "you" && !hasAnyPair(fromId, "you")) {
      const drive = parseDrive(b.body);
      const secWant = sections(b.body).get("what they want from {{user}}") ?? sections(b.body).get("what they want") ?? "";
      const wantFromUser = fieldOf(b.body, "What they want from {{user}}") || fieldOf(b.body, "What they want") || secWant || (drive?.wants && /\{\{\s*user\s*\}\}|\byou\b/i.test(drive.wants) ? drive.wants : "");
      const withUser = fieldOf(b.body, "With {{user}}");
      if (wantFromUser)
        addEdge(fromId, "you", inferEdgeKind("->", "want", wantFromUser), wantFromUser);
      else if (withUser)
        addEdge(fromId, "you", inferEdgeKind("--", "", withUser), withUser, true);
      else if (b.type === "Main character" && (drive?.wants || fieldOf(b.body, "Goal"))) {
        addEdge(fromId, "you", "want", drive?.wants || fieldOf(b.body, "Goal"));
      }
    }
    const relSec = sections(b.body).get("relationships") ?? "";
    for (const line of relSec.split(`
`)) {
      const m = /^[ \t]*[-*•]?[ \t]*[*_]*([^:\n]{2,45})[*_]*[ \t]*:[ \t]*(.+)$/.exec(line.trim());
      if (!m)
        continue;
      const targetId = resolveId(m[1], false);
      if (targetId && targetId !== fromId && !hasAnyPair(fromId, targetId)) {
        const desc = m[2].trim();
        const kind = inferEdgeKind("->", "", desc);
        addEdge(fromId, targetId, kind, desc, kind === "ally" || kind === "clash");
      }
    }
    const conn = [fieldOf(b.body, "Connection to the main cast"), parseDrive(b.body)?.but ?? ""].filter(Boolean).join(". ");
    if (conn) {
      for (const other of nodes.values()) {
        if (other.id === fromId || other.id === "you" || hasAnyPair(fromId, other.id))
          continue;
        const first = other.label.split(/\s+/)[0];
        const re = new RegExp(`\\b(${other.label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}${first.length > 3 ? `|${first.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}` : ""})\\b`, "i");
        if (re.test(conn))
          addEdge(fromId, other.id, inferEdgeKind("->", "", conn), conn);
      }
    }
  }
  for (const b of blocks) {
    if (b.type !== "Location" && b.type !== "Faction")
      continue;
    const placeId = resolveId(b.name);
    if (!placeId)
      continue;
    const partOf = fieldOf(b.body, "Part of");
    if (partOf) {
      const parentId = resolveId(partOf, false);
      if (parentId && !hasAnyPair(placeId, parentId))
        addEdge(placeId, parentId, "tie", `part of ${partOf}`);
    }
    const notable = sections(b.body).get("notable people") ?? sections(b.body).get("key members") ?? "";
    for (const other of nodes.values()) {
      if (other.id === placeId || other.id === "you" || other.kind !== "lead" && other.kind !== "side")
        continue;
      if (notable && new RegExp(`\\b${other.label.split(/\s+/)[0].replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(notable) && !hasAnyPair(other.id, placeId)) {
        addEdge(other.id, placeId, "tie", b.type === "Faction" ? "member" : "found here");
      }
    }
  }
  const mainBlock = blocks.find((b) => b.type === "Main character");
  const mainDrive = mainBlock ? parseDrive(mainBlock.body) : null;
  const whoUser = pName ? pName.split(/\s+/)[0] : "the player";
  let engine = "";
  if (mainBlock && mainDrive?.wants) {
    let w = firstSentence(mainDrive.wants, 85, whoUser).replace(/\.$/, "");
    if (/^(?:wants?|needs?)\b/i.test(w))
      w = w[0].toLowerCase() + w.slice(1);
    else if (/^to\b/i.test(w))
      w = `wants ${w[0].toLowerCase()}${w.slice(1)}`;
    else
      w = `wants to ${w[0].toLowerCase()}${w.slice(1)}`;
    const b = mainDrive.but ? firstSentence(mainDrive.but, 130, whoUser).replace(/\.$/, "") : "";
    const bLow = b ? /^(?:the |a |an |his |her |their )/i.test(b) || b.startsWith(whoUser) ? b : b[0].toLowerCase() + b.slice(1) : "";
    const joined = `${mainBlock.name} ${w}${bLow ? ` — but ${bLow}` : ""}`;
    engine = joined.endsWith("…") ? joined : `${joined}.`;
  }
  return {
    nodes: [...nodes.values()],
    edges,
    threads: parseThreads(blocks),
    engine,
    hasExplicitMap
  };
}

// src/board-view.ts
var SVG_NS = "http://www.w3.org/2000/svg";
function svgEl(tag, attrs = {}) {
  const n = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs))
    n.setAttribute(k, String(v));
  return n;
}
function htmlEl(tag, text, cls) {
  const n = document.createElement(tag);
  if (text !== undefined)
    n.textContent = text;
  if (cls)
    n.className = cls;
  return n;
}
function trimWords(raw, max) {
  const s = raw.replace(/\s+/g, " ").trim();
  if (s.length <= max)
    return s;
  const cut = s.slice(0, max - 1);
  const space = cut.lastIndexOf(" ");
  return `${(space >= Math.floor(max * 0.55) ? cut.slice(0, space) : cut).replace(/[,;:\-–—\s]+$/, "")}…`;
}
function hashSeed(key) {
  let h = 2166136261 >>> 0;
  for (let i = 0;i < key.length; i++) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return () => {
    h ^= h << 13;
    h >>>= 0;
    h ^= h >>> 17;
    h >>>= 0;
    h ^= h << 5;
    h >>>= 0;
    return (h >>> 0) / 4294967296 * 2 - 1;
  };
}
function sketchLoopPath(cx, cy, rx, ry, seedKey, pass = 0) {
  const rnd = hashSeed(`${seedKey}:${pass}`);
  const steps = 8;
  const pts = [];
  const wobble = pass === 0 ? 1.8 : 2.9;
  for (let i = 0;i < steps; i++) {
    const a = i / steps * Math.PI * 2 + (pass ? 0.25 : 0);
    const jx = rnd() * wobble, jy = rnd() * wobble;
    pts.push([cx + Math.cos(a) * (rx + rnd() * 1.5) + jx, cy + Math.sin(a) * (ry + rnd() * 1.5) + jy]);
  }
  const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const start = mid(pts[steps - 1], pts[0]);
  let d = `M ${start[0].toFixed(1)} ${start[1].toFixed(1)}`;
  for (let i = 0;i < steps; i++) {
    const curr = pts[i], next = pts[(i + 1) % steps];
    const m = mid(curr, next);
    d += ` Q ${curr[0].toFixed(1)} ${curr[1].toFixed(1)} ${m[0].toFixed(1)} ${m[1].toFixed(1)}`;
  }
  return d + " Z";
}
function clipToBox(center, towards, hw, hh) {
  const dx = towards.x - center.x, dy = towards.y - center.y;
  if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5)
    return { ...center };
  const sx = Math.abs(dx) / hw, sy = Math.abs(dy) / hh;
  const scale = 1 / Math.max(sx, sy, 0.001);
  return { x: center.x + dx * scale, y: center.y + dy * scale };
}
function sketchArrowPath(tx, ty, ux, uy, size, seedKey) {
  const rnd = hashSeed(seedKey);
  const px = -uy, py = ux;
  const backX = tx - ux * size, backY = ty - uy * size;
  const wing = size * 0.54;
  const x1 = backX + px * wing + rnd() * 1.1, y1 = backY + py * wing + rnd() * 1.1;
  const x2 = backX - px * wing + rnd() * 1.1, y2 = backY - py * wing + rnd() * 1.1;
  return `M ${x1.toFixed(1)} ${y1.toFixed(1)} L ${tx.toFixed(1)} ${ty.toFixed(1)} L ${x2.toFixed(1)} ${y2.toFixed(1)}`;
}
var EDGE_COLORS = {
  want: "#b993ff",
  clash: "#f26d6d",
  ally: "#5ec9a5",
  secret: "#eab965",
  tie: "#8295b8"
};
var EDGE_GLYPHS = {
  want: "→",
  clash: "✕",
  ally: "―",
  secret: "?",
  tie: "·"
};
var EDGE_NAMES = {
  want: "Want",
  clash: "Clash",
  ally: "Ally / Tie",
  secret: "Secret",
  tie: "Link"
};
var NODE_ACCENTS = {
  you: "#f0b45a",
  lead: "#b993ff",
  side: "#6cc5d8",
  faction: "#e58a65",
  location: "#5ec9a5",
  other: "#96a0b8"
};
var NODE_BADGES = {
  you: "YOU",
  lead: "LEAD",
  side: "CAST",
  faction: "FACTION",
  location: "PLACE",
  other: "NOTE"
};
function orderRing(outer, edges) {
  if (outer.length <= 2)
    return outer;
  const adj = new Map;
  for (const n of outer)
    adj.set(n.id, new Set);
  for (const e of edges) {
    if (e.from !== "you" && e.to !== "you") {
      adj.get(e.from)?.add(e.to);
      adj.get(e.to)?.add(e.from);
    }
  }
  const remaining = [...outer];
  remaining.sort((a, b) => (a.kind === "lead" ? -1 : 0) - (b.kind === "lead" ? -1 : 0));
  const ordered = [remaining.shift()];
  while (remaining.length) {
    const last = ordered[ordered.length - 1];
    const neighbors = adj.get(last.id);
    const nextIdx = neighbors ? remaining.findIndex((n) => neighbors.has(n.id)) : -1;
    ordered.push(remaining.splice(nextIdx >= 0 ? nextIdx : 0, 1)[0]);
  }
  return ordered;
}
function createBoardView(options) {
  const root = htmlEl("div", undefined, "pg-board-wrap");
  const pinnedCoords = new Map;
  let selectedNodeId = null;
  let hoveredNodeId = null;
  let hoveredEdgeId = null;
  let castOnly = false;
  let showLabels = false;
  let lastBlocks = [], lastFull = [];
  function draw(blocks, weighed = blocks) {
    lastBlocks = blocks;
    lastFull = weighed;
    const expanded = !!options.isExpanded?.();
    const graph = buildBoardGraph(blocks);
    root.replaceChildren();
    const worldNodes = graph.nodes.filter((n) => n.kind === "faction" || n.kind === "location");
    const shownNodes = castOnly ? graph.nodes.filter((n) => n.kind !== "faction" && n.kind !== "location") : graph.nodes;
    const shownIds = new Set(shownNodes.map((n) => n.id));
    const shownEdges = graph.edges.filter((e) => shownIds.has(e.from) && shownIds.has(e.to));
    const head = htmlEl("div", undefined, "pg-board-head");
    const titleGroup = htmlEl("div", undefined, "pg-board-titles");
    titleGroup.append(htmlEl("h3", "Story Board", "pg-board-title"), htmlEl("p", graph.engine || "Cast dynamics, active pressure tracks, and card weight — updated live from your session.", "pg-board-sub"));
    head.append(titleGroup);
    const tools = htmlEl("div", undefined, "pg-board-tools");
    if (worldNodes.length > 0) {
      const toggle = htmlEl("div", undefined, "pg-seg");
      for (const [onlyCast, label] of [[false, "Full wall"], [true, "Cast only"]]) {
        const b = htmlEl("button", label);
        b.type = "button";
        b.setAttribute("aria-pressed", String(castOnly === onlyCast));
        b.addEventListener("click", () => {
          castOnly = onlyCast;
          draw(lastBlocks, lastFull);
        });
        toggle.append(b);
      }
      tools.append(toggle);
    }
    if (expanded && shownEdges.length > 0) {
      const lblBtn = htmlEl("button", showLabels ? "Hide labels" : "Show labels", "pg-btn pg-btn-sm");
      lblBtn.type = "button";
      lblBtn.setAttribute("aria-pressed", String(showLabels));
      lblBtn.addEventListener("click", () => {
        showLabels = !showLabels;
        draw(lastBlocks, lastFull);
      });
      tools.append(lblBtn);
    }
    if (pinnedCoords.size > 0) {
      const reset = htmlEl("button", "Reset pins", "pg-btn pg-btn-sm");
      reset.type = "button";
      reset.addEventListener("click", () => {
        pinnedCoords.clear();
        draw(lastBlocks, lastFull);
      });
      tools.append(reset);
    }
    if (options.onToggleExpand) {
      const exp = htmlEl("button", undefined, "pg-btn pg-btn-sm pg-board-expand");
      exp.type = "button";
      exp.innerHTML = expanded ? '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/></svg><span>Split view</span>' : '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg><span>Full board</span>';
      exp.title = expanded ? "Return to Chat + Story Board side by side (Esc)" : "Expand the Story Board across the whole window";
      exp.addEventListener("click", () => options.onToggleExpand?.());
      tools.append(exp);
    }
    if (tools.childElementCount)
      head.append(tools);
    root.append(head);
    const legend = htmlEl("div", undefined, "pg-legend");
    for (const [kind, glyph] of [["want", "→"], ["clash", "✕"], ["ally", "―"], ["secret", "⋯"]]) {
      const item = htmlEl("span", undefined, "pg-legend-item");
      const sw = htmlEl("i", glyph, "pg-legend-mark");
      sw.style.color = EDGE_COLORS[kind];
      item.append(sw, document.createTextNode(EDGE_NAMES[kind]));
      legend.append(item);
    }
    legend.append(htmlEl("span", "Hover or click any pin for details · Drag to move", "pg-legend-hint"));
    root.append(legend);
    const bodyGrid = htmlEl("div", undefined, "pg-board-body");
    const mainCol = htmlEl("div", undefined, "pg-board-main");
    const sideCol = htmlEl("div", undefined, "pg-board-side");
    const stage = htmlEl("div", undefined, "pg-board-stage");
    const outer = orderRing(shownNodes.filter((n) => n.id !== "you"), shownEdges);
    const W = expanded ? 900 : 740;
    const H = expanded ? outer.length > 5 ? 620 : 550 : outer.length > 5 ? 560 : 490;
    const cx = W / 2, cy = H / 2;
    const rx = expanded ? outer.length <= 2 ? 275 : 318 : outer.length <= 2 ? 225 : 254;
    const ry = expanded ? outer.length > 5 ? 232 : 202 : outer.length > 5 ? 206 : 174;
    const coords = new Map;
    coords.set("you", pinnedCoords.get("you") ?? { x: cx, y: cy });
    outer.forEach((node, idx) => {
      const saved = pinnedCoords.get(node.id);
      if (saved) {
        coords.set(node.id, saved);
        return;
      }
      const step = outer.length === 2 ? Math.PI : Math.PI * 2 / outer.length;
      const startAngle = outer.length === 1 ? -Math.PI / 2 : outer.length === 2 ? -Math.PI * 0.82 : outer.length === 4 ? -Math.PI * 0.75 : -Math.PI / 2 + step * 0.5;
      const angle = startAngle + idx * step;
      coords.set(node.id, {
        x: Math.round(cx + Math.cos(angle) * rx),
        y: Math.round(cy + Math.sin(angle) * ry)
      });
    });
    const svg = svgEl("svg", { viewBox: `0 0 ${W} ${H}`, class: "pg-board-svg", role: "img", "aria-label": "Cast and story relationship map" });
    const bgLayer = svgEl("g", { class: "pg-svg-bg" });
    const edgeLayer = svgEl("g", { class: "pg-svg-edges" });
    const nodeLayer = svgEl("g", { class: "pg-svg-nodes" });
    const labelLayer = svgEl("g", { class: "pg-svg-labels", "pointer-events": "none" });
    svg.append(bgLayer, edgeLayer, nodeLayer, labelLayer);
    const boxSize = (n) => n.kind === "you" ? { hw: 70, hh: 32 } : { hw: 80, hh: 34 };
    const inspector = htmlEl("div", undefined, "pg-inspector");
    inspector.hidden = true;
    const renderDynamicSvg = () => {
      bgLayer.replaceChildren();
      edgeLayer.replaceChildren();
      nodeLayer.replaceChildren();
      labelLayer.replaceChildren();
      const youPos = coords.get("you");
      bgLayer.append(svgEl("path", { d: sketchLoopPath(youPos.x, youPos.y, 84, 46, "you-halo-outer", 0), fill: "none", stroke: "#f0b45a24", "stroke-width": 1.5, "stroke-dasharray": "5 6" }), svgEl("path", { d: sketchLoopPath(cx, cy, rx - 14, ry - 12, "orbit-ring", 1), fill: "none", stroke: "#ffffff09", "stroke-width": 1.2, "stroke-dasharray": "3 8" }));
      const focusNodeId = hoveredNodeId ?? selectedNodeId;
      const pairCounts = new Map;
      const pairSeen = new Map;
      for (const e of shownEdges) {
        const k = [e.from, e.to].sort().join("::");
        pairCounts.set(k, (pairCounts.get(k) ?? 0) + 1);
      }
      const showSinglePill = (edgeId) => hoveredEdgeId === edgeId || expanded && showLabels;
      for (const edge of shownEdges) {
        const a = coords.get(edge.from), b = coords.get(edge.to);
        if (!a || !b)
          continue;
        const nodeA = shownNodes.find((n) => n.id === edge.from), nodeB = shownNodes.find((n) => n.id === edge.to);
        const sizeA = boxSize(nodeA), sizeB = boxSize(nodeB);
        const pairKey = [edge.from, edge.to].sort().join("::");
        const total = pairCounts.get(pairKey) ?? 1;
        const idx = pairSeen.get(pairKey) ?? 0;
        pairSeen.set(pairKey, idx + 1);
        const dx = b.x - a.x, dy = b.y - a.y;
        const dist = Math.hypot(dx, dy) || 1;
        const nx = -dy / dist, ny = dx / dist;
        const rnd = hashSeed(edge.id);
        const baseBow = total > 1 ? (idx - (total - 1) / 2) * 44 : edge.from !== "you" && edge.to !== "you" ? 32 : 18 * (rnd() >= 0 ? 1 : -1);
        const ctrl = { x: (a.x + b.x) / 2 + nx * baseBow, y: (a.y + b.y) / 2 + ny * baseBow };
        const start = clipToBox(a, ctrl, sizeA.hw + 4, sizeA.hh + 4);
        const end = clipToBox(b, ctrl, sizeB.hw + 6, sizeB.hh + 6);
        const color = EDGE_COLORS[edge.kind];
        const isFocusedEdge = hoveredEdgeId === edge.id || focusNodeId !== null && (focusNodeId === edge.from || focusNodeId === edge.to);
        const active = !focusNodeId && !hoveredEdgeId || isFocusedEdge;
        const g = svgEl("g", { class: "pg-edge-group", "data-active": String(active), "data-kind": edge.kind });
        const dMain = `M ${start.x.toFixed(1)} ${start.y.toFixed(1)} Q ${ctrl.x.toFixed(1)} ${ctrl.y.toFixed(1)} ${end.x.toFixed(1)} ${end.y.toFixed(1)}`;
        const dEcho = `M ${(start.x + rnd() * 1.6).toFixed(1)} ${(start.y + rnd() * 1.6).toFixed(1)} Q ${(ctrl.x + rnd() * 3.5).toFixed(1)} ${(ctrl.y + rnd() * 3.5).toFixed(1)} ${(end.x + rnd() * 1.6).toFixed(1)} ${(end.y + rnd() * 1.6).toFixed(1)}`;
        const dash = edge.kind === "secret" ? "6 5" : edge.kind === "tie" ? "3 4" : "";
        const hitPath = svgEl("path", { d: dMain, fill: "none", stroke: "transparent", "stroke-width": 14, style: "cursor:pointer" });
        const tip = svgEl("title");
        tip.textContent = `${nodeA.label} → ${nodeB.label}: ${edge.label}`;
        hitPath.append(tip);
        hitPath.addEventListener("pointerenter", () => {
          hoveredEdgeId = edge.id;
          renderDynamicSvg();
        });
        hitPath.addEventListener("pointerleave", () => {
          if (hoveredEdgeId === edge.id) {
            hoveredEdgeId = null;
            renderDynamicSvg();
          }
        });
        const echoPath = svgEl("path", { d: dEcho, fill: "none", stroke: color, "stroke-width": 1, opacity: 0.28, "stroke-linecap": "round", ...dash ? { "stroke-dasharray": dash } : {} });
        const mainPath = svgEl("path", { d: dMain, fill: "none", stroke: color, "stroke-width": isFocusedEdge ? 2.5 : 1.9, "stroke-linecap": "round", ...dash ? { "stroke-dasharray": dash } : {} });
        g.append(echoPath, mainPath, hitPath);
        const endTanX = end.x - ctrl.x, endTanY = end.y - ctrl.y;
        const endLen = Math.hypot(endTanX, endTanY) || 1;
        if (edge.kind !== "ally" && edge.kind !== "tie") {
          g.append(svgEl("path", {
            d: sketchArrowPath(end.x, end.y, endTanX / endLen, endTanY / endLen, 9.5, `${edge.id}:end`),
            fill: "none",
            stroke: color,
            "stroke-width": 2,
            "stroke-linecap": "round",
            "stroke-linejoin": "round"
          }));
        }
        if (edge.bidirectional && edge.kind === "clash") {
          const startTanX = start.x - ctrl.x, startTanY = start.y - ctrl.y;
          const startLen = Math.hypot(startTanX, startTanY) || 1;
          g.append(svgEl("path", {
            d: sketchArrowPath(start.x, start.y, startTanX / startLen, startTanY / startLen, 9.5, `${edge.id}:start`),
            fill: "none",
            stroke: color,
            "stroke-width": 2,
            "stroke-linecap": "round",
            "stroke-linejoin": "round"
          }));
        }
        const tBias = edge.to === "you" ? 0.42 : edge.from === "you" ? 0.58 : 0.5;
        const omt = 1 - tBias;
        const mx = omt * omt * start.x + 2 * omt * tBias * ctrl.x + tBias * tBias * end.x;
        const my = omt * omt * start.y + 2 * omt * tBias * ctrl.y + tBias * tBias * end.y;
        if (showSinglePill(edge.id)) {
          const textStr = hoveredEdgeId === edge.id ? trimWords(`${nodeA.label} ${edge.bidirectional ? "↔" : "→"} ${nodeB.label}: ${edge.label}`, 48) : trimWords(edge.kind === "clash" ? `✕ ${edge.label}` : edge.label, 28);
          const pillW = Math.max(54, textStr.length * 6 + 16);
          const clampedX = Math.max(pillW / 2 + 8, Math.min(W - pillW / 2 - 8, mx));
          const clampedY = Math.max(18, Math.min(H - 18, my));
          const pill = svgEl("g", { class: "pg-edge-pill", transform: `translate(${clampedX.toFixed(1)}, ${clampedY.toFixed(1)})` });
          pill.append(svgEl("rect", { x: -pillW / 2, y: -11, width: pillW, height: 22, rx: 6, fill: "#0b0e17fa", stroke: color, "stroke-width": 1.3 }), svgEl("text", { x: 0, y: 3.8, "text-anchor": "middle", fill: "#f0f3fc", "font-size": 10.5, "font-weight": 500, "font-family": "ui-sans-serif, -apple-system, system-ui, sans-serif" }));
          pill.lastElementChild.textContent = textStr;
          labelLayer.append(pill);
        } else {
          const badge = svgEl("g", { class: "pg-edge-token", transform: `translate(${mx.toFixed(1)}, ${my.toFixed(1)})` });
          badge.style.cursor = "pointer";
          const badgeTip = svgEl("title");
          badgeTip.textContent = `${nodeA.label} → ${nodeB.label}: ${edge.label}`;
          badge.append(badgeTip, svgEl("circle", { cx: 0, cy: 0, r: 8.5, fill: "#10131df2", stroke: `${color}88`, "stroke-width": 1.1 }), svgEl("text", { x: 0, y: 3.5, "text-anchor": "middle", fill: color, "font-size": 10, "font-weight": 700, "font-family": "ui-monospace, SFMono-Regular, Menlo, monospace" }));
          badge.lastElementChild.textContent = EDGE_GLYPHS[edge.kind];
          badge.addEventListener("pointerenter", () => {
            hoveredEdgeId = edge.id;
            renderDynamicSvg();
          });
          badge.addEventListener("pointerleave", () => {
            if (hoveredEdgeId === edge.id) {
              hoveredEdgeId = null;
              renderDynamicSvg();
            }
          });
          g.append(badge);
        }
        edgeLayer.append(g);
      }
      for (const node of shownNodes) {
        const pos = coords.get(node.id);
        const { hw, hh } = boxSize(node);
        const accent = NODE_ACCENTS[node.kind];
        const isSelected = selectedNodeId === node.id;
        const isHovered = hoveredNodeId === node.id;
        const connected = !focusNodeId || focusNodeId === node.id || shownEdges.some((e) => e.from === focusNodeId && e.to === node.id || e.to === focusNodeId && e.from === node.id);
        const g = svgEl("g", {
          class: `pg-node-pin pg-node-${node.kind}${node.planned ? " pg-node-planned" : ""}`,
          transform: `translate(${pos.x.toFixed(1)}, ${pos.y.toFixed(1)})`,
          "data-id": node.id,
          "data-active": String(connected),
          "data-selected": String(isSelected),
          tabindex: "0",
          role: "button",
          "aria-label": `${node.label}, ${node.role}`
        });
        if (node.kind === "you" || isSelected || isHovered) {
          g.append(svgEl("path", {
            d: sketchLoopPath(0, 0, hw + 7, hh + 7, `ring:${node.id}`, 0),
            fill: "none",
            stroke: accent,
            "stroke-width": isSelected ? 2 : 1.4,
            opacity: isSelected ? 0.9 : 0.55
          }));
        }
        g.append(svgEl("rect", {
          x: -hw,
          y: -hh,
          width: hw * 2,
          height: hh * 2,
          rx: 9,
          fill: node.kind === "you" ? "#231e19" : "#181c29",
          stroke: isSelected || isHovered ? accent : `${accent}88`,
          "stroke-width": isSelected ? 2 : 1.35,
          ...node.planned ? { "stroke-dasharray": "5 4" } : {}
        }), svgEl("circle", { cx: 0, cy: -hh, r: 4.5, fill: accent, stroke: "#0d0f16", "stroke-width": 1.5 }));
        const badgeText = node.planned ? "SKETCH" : NODE_BADGES[node.kind];
        const badge = svgEl("text", {
          x: -hw + 10,
          y: -hh + 15,
          fill: accent,
          "font-size": 9,
          "font-weight": 700,
          "letter-spacing": "0.08em",
          "font-family": "ui-monospace, SFMono-Regular, Menlo, monospace"
        });
        badge.textContent = badgeText;
        g.append(badge);
        node.swatches.slice(0, 3).forEach((sw, i) => {
          const cxDot = hw - 12 - i * 11;
          const dot = svgEl("circle", { cx: cxDot, cy: -hh + 12, r: 4, fill: sw.hex, stroke: "#ffffff44", "stroke-width": 0.8 });
          const t = svgEl("title");
          t.textContent = `${sw.part}: ${sw.name}`;
          dot.append(t);
          g.append(dot);
        });
        const dispName = trimWords(node.label, 21);
        const nameEl = svgEl("text", {
          x: 0,
          y: 4,
          "text-anchor": "middle",
          fill: "#f3f4f9",
          "font-size": node.kind === "you" ? 13 : 12.5,
          "font-weight": 650,
          "font-family": "Georgia, 'Iowan Old Style', 'Palatino Linotype', serif"
        });
        nameEl.textContent = dispName;
        g.append(nameEl);
        const sub = trimWords(node.role || "", 25);
        const subEl = svgEl("text", {
          x: 0,
          y: 19.5,
          "text-anchor": "middle",
          fill: "#97a0b8",
          "font-size": 10,
          "font-family": "ui-sans-serif, -apple-system, system-ui, sans-serif"
        });
        subEl.textContent = sub;
        g.append(subEl);
        let dragStart = null;
        g.addEventListener("pointerenter", () => {
          if (!dragStart && hoveredNodeId !== node.id) {
            hoveredNodeId = node.id;
            renderDynamicSvg();
          }
        });
        g.addEventListener("pointerleave", () => {
          if (!dragStart && hoveredNodeId === node.id) {
            hoveredNodeId = null;
            renderDynamicSvg();
          }
        });
        g.addEventListener("pointerdown", (e) => {
          e.stopPropagation();
          const pt = clientToSvg(svg, e.clientX, e.clientY);
          const cur = coords.get(node.id);
          dragStart = { x: pt.x, y: pt.y, origX: cur.x, origY: cur.y, moved: booleanFalse() };
          g.setPointerCapture?.(e.pointerId);
        });
        g.addEventListener("pointermove", (e) => {
          if (!dragStart)
            return;
          const pt = clientToSvg(svg, e.clientX, e.clientY);
          const dx = pt.x - dragStart.x, dy = pt.y - dragStart.y;
          if (Math.hypot(dx, dy) > 4)
            dragStart.moved = true;
          if (!dragStart.moved)
            return;
          const nx = Math.max(hw + 10, Math.min(W - hw - 10, Math.round(dragStart.origX + dx)));
          const ny = Math.max(hh + 12, Math.min(H - hh - 10, Math.round(dragStart.origY + dy)));
          coords.set(node.id, { x: nx, y: ny });
          pinnedCoords.set(node.id, { x: nx, y: ny });
          renderDynamicSvg();
        });
        const finishPointer = () => {
          if (!dragStart)
            return;
          const wasMoved = dragStart.moved;
          dragStart = null;
          if (!wasMoved) {
            selectedNodeId = selectedNodeId === node.id ? null : node.id;
            renderDynamicSvg();
            renderInspector();
          } else {
            if (pinnedCoords.size === 1)
              draw(lastBlocks, lastFull);
          }
        };
        g.addEventListener("pointerup", finishPointer);
        g.addEventListener("keydown", (e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            selectedNodeId = selectedNodeId === node.id ? null : node.id;
            renderDynamicSvg();
            renderInspector();
          }
        });
        nodeLayer.append(g);
      }
    };
    const renderInspector = () => {
      const node = shownNodes.find((n) => n.id === selectedNodeId);
      if (!node) {
        inspector.hidden = true;
        inspector.replaceChildren();
        return;
      }
      inspector.hidden = false;
      inspector.replaceChildren();
      const top = htmlEl("div", undefined, "pg-insp-head");
      const badge = htmlEl("span", node.planned ? "SKETCHED" : NODE_BADGES[node.kind], "pg-badge");
      badge.style.color = NODE_ACCENTS[node.kind];
      badge.style.borderColor = `${NODE_ACCENTS[node.kind]}55`;
      top.append(badge, htmlEl("strong", node.label, "pg-insp-name"), htmlEl("span", node.role, "pg-insp-role"));
      if (node.blockId) {
        const jump = htmlEl("button", "Open dossier →", "pg-btn pg-btn-sm");
        jump.type = "button";
        jump.addEventListener("click", () => options.onOpenBlock(node.blockId));
        top.append(jump);
      }
      const close = htmlEl("button", "×", "pg-insp-close");
      close.type = "button";
      close.setAttribute("aria-label", "Close details");
      close.addEventListener("click", () => {
        selectedNodeId = null;
        renderDynamicSvg();
        renderInspector();
      });
      top.append(close);
      inspector.append(top);
      if (node.swatches.length) {
        const swWrap = htmlEl("div", undefined, "pg-swatches");
        for (const sw of node.swatches) {
          const pill = htmlEl("span", undefined, "pg-swatch-pill");
          const dot = htmlEl("i");
          dot.style.background = sw.hex;
          pill.append(dot, document.createTextNode(`${sw.part}: ${sw.name}`));
          swWrap.append(pill);
        }
        inspector.append(swWrap);
      }
      if (node.want) {
        const w = htmlEl("p", undefined, "pg-insp-want");
        w.append(htmlEl("span", "WANTS", "pg-mini-tag"), document.createTextNode(" " + node.want));
        inspector.append(w);
      }
      if (node.look)
        inspector.append(htmlEl("p", node.look, "pg-insp-look"));
      const related = shownEdges.filter((e) => e.from === node.id || e.to === node.id);
      if (related.length) {
        const list = htmlEl("div", undefined, "pg-insp-edges");
        for (const e of related) {
          const otherId = e.from === node.id ? e.to : e.from;
          const other = shownNodes.find((n) => n.id === otherId);
          if (!other)
            continue;
          const row = htmlEl("div", undefined, "pg-insp-edge");
          const tag = htmlEl("span", EDGE_NAMES[e.kind], "pg-mini-tag");
          tag.style.color = EDGE_COLORS[e.kind];
          tag.style.borderColor = `${EDGE_COLORS[e.kind]}55`;
          const dir = e.bidirectional ? "↔" : e.from === node.id ? "→" : "←";
          row.append(tag, htmlEl("strong", `${dir} ${other.label}`), htmlEl("span", e.label ? ` — ${e.label}` : ""));
          list.append(row);
        }
        inspector.append(list);
      }
    };
    svg.addEventListener("click", (e) => {
      if (e.target === svg && selectedNodeId) {
        selectedNodeId = null;
        renderDynamicSvg();
        renderInspector();
      }
    });
    renderDynamicSvg();
    renderInspector();
    stage.append(svg);
    if (outer.length === 0) {
      stage.append(htmlEl("p", "Pitch your idea in Chat — as Paige maps your cast, their wants, and where they collide, she pins everyone around you here.", "pg-board-empty-hint"));
    }
    mainCol.append(stage, inspector);
    const threadsSec = htmlEl("section", undefined, "pg-board-sec");
    threadsSec.append(htmlEl("h4", "Threads in Motion", "pg-sec-label"));
    if (!graph.threads.length) {
      threadsSec.append(htmlEl("p", weighed !== blocks ? "Things are moving behind the scenes. You’ll find out as you play." : "Once the Scenario settles, the 2–3 active pressures moving behind the scenes show up here as step-by-step tracks.", "pg-board-muted"));
    } else {
      const tracks = htmlEl("div", undefined, "pg-tracks");
      graph.threads.forEach((thread, idx) => {
        const card = htmlEl("div", undefined, "pg-track-card");
        const thHead = htmlEl("div", undefined, "pg-track-head");
        thHead.append(htmlEl("span", `0${idx + 1}`, "pg-track-num"), htmlEl("strong", thread.title, "pg-track-title"));
        card.append(thHead);
        const lane = htmlEl("div", undefined, "pg-track-steps");
        thread.steps.forEach((step, sIdx) => {
          const stop = htmlEl("div", undefined, `pg-track-step${sIdx === 0 ? " pg-step-now" : ""}`);
          const stepLabel = sIdx === 0 ? "01 · NOW" : `0${sIdx + 1} · ${sIdx === 1 ? "NEXT" : "THEN"}`;
          stop.append(htmlEl("span", stepLabel, "pg-step-tag"), htmlEl("span", step, "pg-step-text"));
          lane.append(stop);
        });
        card.append(lane);
        tracks.append(card);
      });
      threadsSec.append(tracks);
    }
    const meterSec = htmlEl("section", undefined, "pg-board-sec");
    meterSec.append(htmlEl("h4", "Card Weight & Cast Roster", "pg-sec-label"), renderWeightMeter(weighed));
    sideCol.append(threadsSec, meterSec);
    bodyGrid.append(mainCol, sideCol);
    root.append(bodyGrid);
  }
  return { root, render: draw };
}
var booleanFalse = () => false;
function clientToSvg(svg, clientX, clientY) {
  const ctm = svg.getScreenCTM?.();
  if (ctm && typeof svg.createSVGPoint === "function") {
    const pt = svg.createSVGPoint();
    pt.x = clientX;
    pt.y = clientY;
    const out = pt.matrixTransform(ctm.inverse());
    return { x: out.x, y: out.y };
  }
  const rect = svg.getBoundingClientRect();
  const vb = svg.viewBox.baseVal;
  const w = vb?.width || 740, h = vb?.height || 490;
  return {
    x: rect.width ? (clientX - rect.left) / rect.width * w : w / 2,
    y: rect.height ? (clientY - rect.top) / rect.height * h : h / 2
  };
}
function renderWeightMeter(blocks) {
  const box = htmlEl("div", undefined, "pg-meter-card");
  const size = cardSize(blocks);
  const total = size.always + Math.max(0, size.people) + Math.max(0, size.lore);
  const budgetCap = Math.max(6000, total);
  const pct = (n) => `${Math.min(100, Math.max(n > 0 ? 3 : 0, n / budgetCap * 100)).toFixed(1)}%`;
  const fmt = (n) => n >= 1000 ? `${(n / 1000).toFixed(1).replace(/\.0$/, "")}k` : String(n);
  const barWrap = htmlEl("div", undefined, "pg-meter-bar-wrap");
  const bar = htmlEl("div", undefined, "pg-meter-bar");
  if (size.always > 0) {
    const s = htmlEl("span", undefined, "pg-seg-always");
    s.style.width = pct(size.always);
    s.title = `Always on: ~${size.always} tokens`;
    bar.append(s);
  }
  if (size.people > 0) {
    const s = htmlEl("span", undefined, "pg-seg-people");
    s.style.width = pct(size.people);
    s.title = `People (when triggered): ~${size.people} tokens`;
    bar.append(s);
  }
  if (size.lore > 0) {
    const s = htmlEl("span", undefined, "pg-seg-lore");
    s.style.width = pct(size.lore);
    s.title = `Lore (when triggered): ~${size.lore} tokens`;
    bar.append(s);
  }
  barWrap.append(bar);
  const markPct = Math.min(98, 6000 / budgetCap * 100);
  const marker = htmlEl("div", "6k comfort line", "pg-meter-mark");
  marker.style.transform = markPct > 80 ? "translateX(-100%)" : markPct < 20 ? "none" : "translateX(-50%)";
  marker.style.left = `${markPct.toFixed(1)}%`;
  barWrap.style.setProperty("--pg-cap", marker.style.left);
  barWrap.append(marker);
  box.append(barWrap);
  const stats = htmlEl("div", undefined, "pg-meter-stats");
  const stat = (cls, label, val) => {
    const el = htmlEl("span", undefined, `pg-meter-stat ${cls}`);
    el.append(htmlEl("i"), htmlEl("strong", val), document.createTextNode(` ${label}`));
    return el;
  };
  stats.append(stat("pg-st-always", "always on", `~${fmt(size.always)}`), stat("pg-st-people", "when people come up", `${size.people < 0 ? "" : "+"}${fmt(size.people)}`), stat("pg-st-lore", "lore on trigger", `${size.lore < 0 ? "" : "+"}${fmt(size.lore)}`));
  box.append(stats);
  if (size.pairs) {
    const examples = htmlEl("div", undefined, "pg-scenes");
    const scene = (label, n) => {
      const cell = htmlEl("div");
      cell.append(htmlEl("strong", "~" + fmt(n)), htmlEl("span", label));
      examples.append(cell);
    };
    scene("Quiet", size.always);
    if (size.pairs > 2)
      scene("Two largest", size.two);
    scene("Full cast", size.always + size.people);
    box.append(examples, htmlEl("div", "Estimated card tokens, before extra lore. Each active Long replaces its Short.", "pg-note"));
  }
  const leads = blocks.filter((b) => b.type === "Main character").length;
  const sides = blocks.filter((b) => b.type === "Side character").length;
  const loreCount = blocks.filter((b) => LORE_TYPES.includes(b.type) || b.type === "Lore").length;
  const greetings = blocks.filter((b) => b.type === "First message" && b.keep !== false).length;
  const roster = htmlEl("div", undefined, "pg-roster-pills");
  for (const [count, one, many] of [
    [blocks.filter((b) => b.type === "Narrator").length, "narrator", "narrators"],
    [leads, "lead", "leads"],
    [sides, "side character", "side cast"],
    [loreCount, "world piece", "world pieces"],
    [greetings, "greeting", "greetings"]
  ]) {
    if (!count)
      continue;
    roster.append(htmlEl("span", `${count} ${count === 1 ? one : many}`, "pg-roster-pill"));
  }
  box.append(roster);
  const check = castCheck(blocks);
  if (check) {
    const warn = htmlEl("div", castLine(check), check.keep && !check.heavy ? "pg-note" : "pg-meter-warn");
    box.append(warn);
  }
  return box;
}

// src/perspective.ts
var POVS = ["3rd-limited", "3rd-close", "2nd", "1st"];
var POV_SETTINGS = ["preset", ...POVS];
var POV_NAMES = {
  "3rd-limited": "third person, from the outside",
  "3rd-close": "third person, inside the main character’s head",
  "2nd": "second person (“you”)",
  "1st": "first person (the main character says “I”)"
};
var FALLBACK_POV = "3rd-limited";

// src/planning.ts
var PLAN_HEADER = "PLAN FOR PAIGE";
var PLAN_FORMAT = `${PLAN_HEADER}
Pitch: two or three sentences: who, where, what's going on. If there's a mystery, say "Mystery:" and the question, with no answer or clues.
Card: character card (the story is about one person) or narrator card (a world, a group or a journey, and the card is the narrator)
NSFW: on or off
My character: who I play and why they're in this, in a line or two. Never what they do.

Lead
Name:
Who: role, age, one line
Signature detail: the one thing a picture should always show
Wants: their one main want, why now, and what's in the way
Won't give up: the one thing they keep, even for me
Where they stand with me: right now, at the start

Side characters (two at most, unless we agreed more)
- Name: role. Wants: what they want from me. Signature detail: ...

Places and lore (only what scenes need)
- Name: one line

How they fit
- Each person: their one main want, because ...
- Collisions: who wants the same thing, who stands in whose way, who needs me for what
- Where I sit: the two or more wants that pull on me
- Connections: Name -> You : what they want [want], Name <-> Other : where they collide [clash]

Starting state (when it matters)
- Already true, happening for the first time, and not yet true
- Who witnessed what, who suspects, and who has no way to know
- Important pairs on an ordinary day and under pressure, in private and in company
- What might change later and what could enable it, without scripting an outcome

Threads in motion (two or three)
- The pressure, and the visible steps it takes if nobody steps in. No endings.

Ways in: one or two places the first scene could start (optional)
Decided: choices we made that Paige shouldn't reopen (who or what we cut, renames, ideas we turned down), each with a short why
Changes from the card: only when reworking a card I already have: who or what is cut, renamed, merged or reworked. Paige asks about anything on the card this doesn't mention
Open questions: what we didn't settle`;
var RULES = `Where the card gets played
- I play in Lumiverse (it's like SillyTavern). The main character goes in the card; side characters, places and lore are lorebook entries that load when their names come up. On a narrator card every person is an entry and loads most turns, so a big cast gets heavy. My best cards were small: one lead and a couple of side characters. If the plan grows past that, say what you'd cut.
- My chat preset coins its own lore as we play. Keep invented terms few and plainly named. No glossaries, no lore dumps.
- My story extension, Grimoire, does the plotting during play: it tracks threads, keeps secrets, paces reveals, and can run a mystery with a locked answer. So plan pressures and who wants what, not a plot outline or a reveal script, and don't decide how anything ends. If there's a mystery, say so in the Pitch line.
- Pictures get made of everyone who recurs. Give each person a distinct look with one signature detail; Paige fills in the full look.
- I switch models and presets often, so nothing in the plan should depend on one.`;
function planningBrief(aboutMe = "") {
  const tastes = aboutMe.split(`
`).map((l) => l.trim()).filter(Boolean);
  return [
    "I'm planning a roleplay character card with you. When we're done, I'll paste your plan into Paige, a card-building assistant that writes the actual card, lorebook and first messages from it. Your job is the plan, not the card: talk it through with me a few questions at a time, push back when something's weak or generic, and keep it short.",
    RULES,
    ...tastes.length ? [`What I like
${tastes.map((l) => l.startsWith("-") ? l : `- ${l}`).join(`
`)}`] : [],
    `When the plan is settled
Write it out once, in one code block, in exactly this shape. The first line must be ${PLAN_HEADER}. Keep each line short, since Paige drafts the full pieces, and leave out any section with nothing in it.
If NSFW is on, keep the sexual side to the dynamics (who's drawn to whom, and what makes it complicated). Paige works out the details with me, so put [detail for Paige] where they'd go.
If I'm reworking a card I already have, fill in Changes from the card, and check the card for anything the plan quietly drops (a person, a rule, an exception) so it's either listed there or kept on purpose.

\`\`\`
${PLAN_FORMAT}
\`\`\``
  ].join(`

`);
}

// src/frontend.ts
function createRpc(ctx, onSession, timeout = 320000) {
  let closed = false;
  const pending = new Map;
  const off = ctx.onBackendMessage((value) => {
    const r = value;
    if (r?.type === "paige:session" && r.session) {
      onSession(r.session, !!r.busy);
      return;
    }
    if (r?.type === "paige:stream" && r.id && typeof r.text === "string") {
      pending.get(r.id)?.stream?.(r.text);
      return;
    }
    if (!r || r.type !== "paige:response" || !r.id)
      return;
    const p = pending.get(r.id);
    if (!p)
      return;
    clearTimeout(p.timer);
    pending.delete(r.id);
    if (r.error)
      p.reject(new Error(r.error));
    else
      p.resolve(r.result);
  });
  return {
    request(action, input, stream) {
      if (closed)
        return Promise.reject(new Error("Paige is closed."));
      const id = uuid();
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          pending.delete(id);
          reject(new Error("Lumiverse did not answer in time. Your session is saved."));
        }, timeout);
        pending.set(id, { resolve: (v) => resolve(v), reject, timer, stream });
        try {
          ctx.sendToBackend({ type: "paige:request", id, action, input });
        } catch (e) {
          clearTimeout(timer);
          pending.delete(id);
          reject(e);
        }
      });
    },
    destroy() {
      closed = true;
      off();
      for (const p of pending.values()) {
        clearTimeout(p.timer);
        p.reject(new Error("Paige closed."));
      }
      pending.clear();
    }
  };
}
function el2(tag, content, className) {
  const n = document.createElement(tag);
  if (content !== undefined)
    n.textContent = content;
  if (className)
    n.className = className;
  return n;
}
function inline(target, line) {
  const parts = line.split(/(\*\*[^*\n]+\*\*|\*[^*\n]+\*|`[^`\n]+`|https?:\/\/[^\s)<>"]+)/g);
  for (const part of parts) {
    if (!part)
      continue;
    if (/^\*\*[^*]+\*\*$/.test(part))
      target.append(el2("strong", part.slice(2, -2)));
    else if (/^\*[^*]+\*$/.test(part))
      target.append(el2("em", part.slice(1, -1)));
    else if (/^`[^`]+`$/.test(part))
      target.append(el2("code", part.slice(1, -1)));
    else if (/^https?:\/\//.test(part)) {
      const a = el2("a", part);
      a.href = part;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      target.append(a);
    } else
      target.append(document.createTextNode(part));
  }
}
function prose(target, text) {
  for (const para of text.split(/\n{2,}/)) {
    const lines = para.split(`
`).filter((l) => l.trim());
    if (!lines.length)
      continue;
    if (lines.every((l) => /^\s*[-*•]\s+/.test(l))) {
      const ul = el2("ul");
      for (const l of lines) {
        const li = el2("li");
        inline(li, l.replace(/^\s*[-*•]\s+/, ""));
        ul.append(li);
      }
      target.append(ul);
      continue;
    }
    const p = el2("p");
    lines.forEach((l, i) => {
      if (i)
        p.append(el2("br"));
      inline(p, l.replace(/^#{1,4}\s+/, ""));
    });
    target.append(p);
  }
}
var TYPE_BADGE = {
  Narrator: { code: "NARRATOR", color: "#f0b45a" },
  "Main character": { code: "LEAD", color: "#b993ff" },
  "Side character": { code: "CAST", color: "#6cc5d8" },
  Persona: { code: "YOU", color: "#f0b45a" },
  Scenario: { code: "SCENARIO", color: "#e59866" },
  Location: { code: "PLACE", color: "#5ec9a5" },
  Faction: { code: "FACTION", color: "#e58a65" },
  Item: { code: "ITEM", color: "#d4b46a" },
  History: { code: "HISTORY", color: "#a594e0" },
  Concept: { code: "CONCEPT", color: "#7aa8e8" },
  Lore: { code: "LORE", color: "#8295b8" },
  "Card field": { code: "FIELD", color: "#96a0b8" },
  "First message": { code: "OPENING", color: "#c792ea" },
  Notes: { code: "NOTES", color: "#8b95ab" }
};
function renderSectionLines(container, text, skipName = true) {
  let list = null;
  for (const raw of text.replace(/\r/g, "").split(`
`)) {
    const line = raw.trim();
    if (!line) {
      list = null;
      continue;
    }
    const heading = /^#{1,4}\s+(.+)$/.exec(line);
    if (heading) {
      container.append(el2("h4", heading[1].replace(/[*_]+/g, "")));
      list = null;
      continue;
    }
    const bullet = /^[-*•]\s+(.+)$/.exec(line);
    if (bullet) {
      if (!list) {
        list = el2("ul");
        container.append(list);
      }
      const li = el2("li");
      inline(li, bullet[1]);
      list.append(li);
      continue;
    }
    list = null;
    const field = /^([^:]{1,42}):\s*(.*)$/.exec(line);
    if (field && !/[.!?"“]/.test(field[1])) {
      if (skipName && /^name$/i.test(field[1].trim()))
        continue;
      const isSecret = /^secret\b/i.test(field[1].trim());
      const row = el2("div", undefined, `pg-field-row${isSecret ? " pg-secret-row" : ""}`);
      row.append(el2("span", field[1].replace(/[*_]+/g, ""), "pg-label"));
      const value = el2("span");
      inline(value, field[2]);
      row.append(value);
      container.append(row);
      continue;
    }
    const p = el2("p");
    inline(p, line);
    container.append(p);
  }
}
function dossierBody(target, type, body) {
  const sheet = el2("div", undefined, "pg-form");
  const all = sections(body);
  const hasShortLook = all.has("look");
  const drive = type === "Main character" || type === "Side character" || type === "Persona" ? parseDrive(body) : null;
  const chunks = body.replace(/\r/g, "").split(/^[ \t]*#{2,3}[ \t]+(.+?)[ \t]*#*[ \t]*$/m);
  if (chunks[0]?.trim())
    renderSectionLines(sheet, chunks[0], true);
  for (let i = 1;i < chunks.length; i += 2) {
    const rawHeading = chunks[i].replace(/[*_]+/g, "").trim();
    const key = rawHeading.toLowerCase();
    const content = chunks[i + 1]?.trim() ?? "";
    if (!content)
      continue;
    if (key === "look") {
      const lookBox = el2("div", undefined, "pg-look-card");
      lookBox.append(el2("span", "STORY LOOK", "pg-mini-tag"));
      const p = el2("p");
      inline(p, content);
      lookBox.append(p);
      const sig = extractSignature(body);
      if (sig)
        lookBox.append(el2("span", `Signature: ${sig}`, "pg-sig-chip"));
      sheet.append(lookBox);
      continue;
    }
    if ((key === "appearance" || key === "appearance & vibe") && hasShortLook) {
      const spec = el2("details", undefined, "pg-app-spec");
      const sum = el2("summary");
      sum.append(el2("span", "Full picture spec (LumiCast)", "pg-spec-title"), el2("span", "kept off the story path", "pg-card-tag"));
      const specInner = el2("div", undefined, "pg-spec-body");
      renderSectionLines(specInner, content, false);
      spec.append(sum, specInner);
      sheet.append(spec);
      continue;
    }
    if (key === "drive" && drive) {
      const dCard = el2("div", undefined, "pg-drive-card");
      dCard.append(el2("div", "ENGINE & DRIVE", "pg-drive-head"));
      const grid = el2("div", undefined, "pg-drive-rows");
      const addRow = (tag, val, cls) => {
        if (!val)
          return;
        const r = el2("div", undefined, `pg-drive-row ${cls}`);
        r.append(el2("span", tag, "pg-drive-tag"));
        const txt = el2("span", undefined, "pg-drive-val");
        inline(txt, val);
        r.append(txt);
        grid.append(r);
      };
      addRow("WANTS", drive.wants, "pg-dr-want");
      addRow("BECAUSE", drive.because, "pg-dr-why");
      addRow("IN THE WAY", drive.but, "pg-dr-but");
      addRow("MOVES", drive.moves, "pg-dr-moves");
      addRow("WON'T GIVE UP", drive.wontGiveUp, "pg-dr-line");
      dCard.append(grid);
      sheet.append(dCard);
      continue;
    }
    if (type === "Scenario" && key === "threads in motion") {
      const parsed = parseThreads([{ id: "s", type: "Scenario", name: "Scenario", body, updatedAt: 0 }]);
      if (parsed.length) {
        sheet.append(el2("h4", rawHeading));
        const wrap = el2("div", undefined, "pg-tracks pg-tracks-compact");
        parsed.forEach((th, idx) => {
          const tCard = el2("div", undefined, "pg-track-card");
          const hd = el2("div", undefined, "pg-track-head");
          hd.append(el2("span", `0${idx + 1}`, "pg-track-num"), el2("strong", th.title, "pg-track-title"));
          tCard.append(hd);
          const steps = el2("div", undefined, "pg-track-steps");
          th.steps.forEach((st, sIdx) => {
            const stop = el2("div", undefined, `pg-track-step${sIdx === 0 ? " pg-step-now" : ""}`);
            const stepLabel = sIdx === 0 ? "01 · NOW" : `0${sIdx + 1} · ${sIdx === 1 ? "NEXT" : "THEN"}`;
            stop.append(el2("span", stepLabel, "pg-step-tag"), el2("span", st, "pg-step-text"));
            steps.append(stop);
          });
          tCard.append(steps);
          wrap.append(tCard);
        });
        sheet.append(wrap);
        continue;
      }
    }
    sheet.append(el2("h4", rawHeading));
    renderSectionLines(sheet, content, false);
  }
  target.append(sheet);
}
var OOC_LABEL = /^[ \t]*[*_#]*[ \t]*ooc(?:[ \t]+note)?[ \t]*[*_:]*[ \t]*$/i;
function oocNote(info, body) {
  if (OOC_LABEL.test(info))
    return body.trim();
  const lines = body.split(`
`);
  const first = lines.findIndex((l) => l.trim());
  return !info.trim() && first >= 0 && OOC_LABEL.test(lines[first]) ? lines.slice(first + 1).join(`
`).trim() : null;
}
var DRY_LABEL = /^[ \t]*[*_#]*[ \t]*dry[ -]?run[ \t]*[*_:]*[ \t]*$/i;
function dryRunAsk(info, body) {
  if (DRY_LABEL.test(info))
    return body.trim();
  const lines = body.split(`
`);
  const first = lines.findIndex((l) => l.trim());
  return !info.trim() && first >= 0 && DRY_LABEL.test(lines[first]) ? lines.slice(first + 1).join(`
`).trim() : null;
}
var askForDryRun = null;
var openBoardFromChat = null;
function dryRunBox(what, live) {
  const box = el2("div", undefined, "pg-ooc");
  const head = el2("div", undefined, "pg-ooc-head");
  const go = el2("button", "Send it", "pg-btn pg-primary");
  go.type = "button";
  go.disabled = live;
  head.append(el2("span", "Paige wants another look at what your model sees"), go);
  go.addEventListener("click", () => askForDryRun?.(what));
  box.append(head, el2("p", what, "pg-note"));
  return box;
}
function oocBox(note) {
  const box = el2("div", undefined, "pg-ooc");
  const head = el2("div", undefined, "pg-ooc-head");
  const copy = el2("button", "Copy", "pg-btn pg-btn-sm");
  copy.type = "button";
  head.append(el2("span", "For your roleplay chat"), copy);
  const text = el2("pre", note, "pg-pre");
  copy.addEventListener("click", () => {
    const done = () => {
      copy.textContent = "Copied";
      setTimeout(() => {
        copy.textContent = "Copy";
      }, 2000);
    };
    const fallback = () => {
      const range = document.createRange();
      range.selectNodeContents(text);
      const sel = getSelection();
      sel?.removeAllRanges();
      sel?.addRange(range);
      copy.textContent = "Selected, copy it";
    };
    try {
      navigator.clipboard.writeText(note).then(done, fallback);
    } catch {
      fallback();
    }
  });
  box.append(head, text);
  return box;
}
function dayOneBox(body) {
  const box = el2("section", undefined, "pg-dayone");
  box.setAttribute("aria-label", "What you know on day one");
  box.append(el2("h4", "What you know on day one"));
  prose(box, body.replace(/^\s*[*_]*Name[*_]*\s*:.*\n?/i, "").trim());
  return box;
}
function boardNoticePill(name, open, live) {
  const pill = el2("div", undefined, "pg-board-pill");
  const dot = el2("span", "✦", "pg-board-pill-icon");
  const label = el2("span", open ? live ? `Sketching “${name}” onto the Story Board…` : `“${name}” didn’t finish saving` : `Pinned “${name}” to the Story Board`, "pg-board-pill-text");
  pill.append(dot, label);
  if (!open) {
    const go = el2("button", "View Board →", "pg-btn pg-btn-sm");
    go.type = "button";
    go.addEventListener("click", () => openBoardFromChat?.());
    pill.append(go);
  }
  return pill;
}
function makeSwatchesDots(body) {
  const swatches = extractSwatches(body);
  if (!swatches.length)
    return null;
  const wrap = el2("span", undefined, "pg-dot-strip");
  for (const sw of swatches) {
    const dot = el2("i", undefined, "pg-color-dot");
    dot.style.background = sw.hex;
    dot.title = `${sw.part}: ${sw.name}`;
    wrap.append(dot);
  }
  return wrap;
}
function roleSub(type, body) {
  if (type === "Main character")
    return fieldOf(body, "Occupation") || fieldOf(body, "Role") || "";
  if (type === "Side character" || type === "Persona")
    return fieldOf(body, "Role") || "";
  if (type === "Location" || type === "Faction")
    return fieldOf(body, "Type") || "";
  if (type === "Scenario")
    return fieldOf(body, "Location") || fieldOf(body, "Genre") || "";
  return "";
}
function ticket(type, body, tag = "in your notebook", rawInfo = "") {
  const name = type === "Scenario" || type === "First message" ? "" : (/^\s*[*_]*Name[*_]*\s*:\s*(.+)$/im.exec(body)?.[1] ?? "").replace(/[*_]+/g, "").trim() || (type === "Notes" && /cast\s+map/i.test(rawInfo) ? "Cast map" : "");
  if (type === "Notes" && /^(?:how they fit|cast map|the plan)$/i.test(name)) {
    const isOpen = tag === "writing…" || tag.includes("not finished");
    return boardNoticePill(name, isOpen, tag === "writing…");
  }
  const meta = TYPE_BADGE[type];
  const box = el2("details", undefined, "pg-card");
  box.style.setProperty("--pg-accent", meta.color);
  const head = el2("summary");
  const badge = el2("span", meta.code, "pg-badge");
  badge.style.color = meta.color;
  badge.style.borderColor = `${meta.color}4d`;
  const titleText = name || (type === "First message" ? body.trim().split(`
`)[0].slice(0, 68) : type);
  const nameSpan = el2("span", titleText, "pg-card-name");
  head.append(badge, nameSpan);
  const sub = roleSub(type, body);
  if (sub)
    head.append(el2("span", trimWords(sub, 44), "pg-card-role"));
  const dots = makeSwatchesDots(body);
  if (dots)
    head.append(dots);
  head.append(el2("span", tag, "pg-card-tag"));
  const inner = el2("div", undefined, "pg-inner");
  dossierBody(inner, type, body.trim());
  box.append(head, inner);
  return box;
}
function message(target, text, live = false, savedNotes = false) {
  const fences = /(^|\n)[ \t]*(```+|~~~+)([^\n]*)\n([\s\S]*?)(?:\n[ \t]*\2[ \t]*(?=\n|$)|$)/g;
  let at = 0;
  for (const m of text.matchAll(fences)) {
    prose(target, text.slice(at, m.index + m[1].length));
    at = m.index + m[0].length;
    const info = m[3].trim();
    let rawLabel = info;
    let body = m[4];
    if (isRemember(m[3], m[4]))
      continue;
    const ooc = oocNote(m[3], m[4]);
    if (ooc !== null) {
      target.append(oocBox(ooc));
      continue;
    }
    const again = dryRunAsk(m[3], m[4]);
    if (again !== null) {
      target.append(dryRunBox(again, live));
      continue;
    }
    let type = info ? labelOf(info) : null;
    if (!type) {
      const lines = body.split(`
`);
      const first = lines.findIndex((l) => l.trim());
      rawLabel = first >= 0 ? lines[first] : "";
      type = first >= 0 ? labelOf(lines[first]) : null;
      if (type)
        body = lines.slice(first + 1).join(`
`);
    }
    const open = !/\n[ \t]*(```+|~~~+)[ \t]*$/.test(m[0]);
    if ((live || savedNotes) && !open && type === "Notes" && !/^(?:how they fit|cast map|the plan|day one)$/i.test(fieldOf(body, "Name")) && !/cast\s+map/i.test(rawLabel))
      continue;
    if (type === "Notes" && /^day one$/i.test(fieldOf(body, "Name"))) {
      target.append(dayOneBox(body));
      continue;
    }
    target.append(type ? ticket(type, body, open ? live ? "writing…" : "not finished" : "saved", rawLabel) : el2("pre", body, "pg-pre"));
  }
  prose(target, text.slice(at));
}
var STYLES = `
.pg-app{
  --pg-desk:#0d0f16;
  --pg-paper:#131621;
  --pg-board:#0f121b;
  --pg-card:#191d2b;
  --pg-card-hi:#202536;
  --pg-ink:#eceef6;
  --pg-pencil:#949cb3;
  --pg-violet:#b993ff;
  --pg-violet-ink:#160f26;
  --pg-amber:#f0b45a;
  --pg-ally:#5ec9a5;
  --pg-clash:#f26d6d;
  --pg-edge:#ffffff14;
  --pg-edge-hi:#ffffff26;
  --pg-serif:'Iowan Old Style','Palatino Linotype','Book Antiqua',Georgia,serif;
  --pg-sans:ui-sans-serif,-apple-system,BlinkMacSystemFont,'Inter','Segoe UI',system-ui,sans-serif;
  --pg-mono:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;
  box-sizing:border-box;font:400 14.5px/1.6 var(--pg-sans);color:var(--pg-ink);
  display:flex;flex-direction:column;height:100%;min-height:520px;max-width:860px;margin:0 auto;background:var(--pg-desk);
}
.pg-app *{box-sizing:border-box}

/* ── Studio Header ── */
.pg-top{display:flex;align-items:center;gap:8px;padding:12px 16px 6px;flex-wrap:wrap;row-gap:8px;background:var(--pg-desk)}
.pg-brand{display:flex;align-items:center;gap:9px;flex-shrink:0}
.pg-mark{width:26px;height:26px;border-radius:7px;background:linear-gradient(135deg,#251f38,#191d2b);border:1px solid #b993ff44;display:inline-flex;align-items:center;justify-content:center;color:var(--pg-amber);flex-shrink:0}
.pg-mark svg{width:16px;height:16px}
.pg-title{font:650 22px/1.1 var(--pg-serif);letter-spacing:-.01em;color:var(--pg-ink);margin:0}
.pg-sub{color:var(--pg-pencil);font-size:12.5px;line-height:1.35;margin:0 8px 0 4px;flex:1;min-width:120px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
@media (max-width:1040px){.pg-sub{display:none}}
.pg-app:not(.pg-full) .pg-sub{display:none}
.pg-top .pg-full-btn{white-space:nowrap}
.pg-app:not(.pg-full) .pg-full-btn:not(.pg-bring):not(.pg-new) span{display:none}
.pg-app:not(.pg-full) .pg-top{gap:6px;padding-right:12px}
.pg-app:not(.pg-full) .pg-top .pg-full-btn{padding:5px 8px;gap:5px}

/* ── Navigation Tabs ── */
.pg-tabs{display:flex;gap:4px;padding:4px 14px 0;align-items:flex-end;background:var(--pg-desk);border-bottom:1px solid var(--pg-edge)}
.pg-tabs button{background:transparent;border:1px solid transparent;border-bottom:0;border-radius:8px 8px 0 0;color:var(--pg-pencil);padding:7px 13px 7px;font:500 13px/1.25 var(--pg-sans);cursor:pointer;display:inline-flex;align-items:center;gap:6px;transition:color .14s,background .14s}
.pg-tabs button:hover{color:var(--pg-ink);background:#ffffff07}
.pg-tabs button[aria-selected=true]{background:var(--pg-paper);border-color:var(--pg-edge);color:var(--pg-ink);font-weight:600;margin-bottom:-1px;padding-bottom:8px;position:relative;z-index:1}
.pg-tabs button[data-split-right=true]{border-color:#b993ff40;color:var(--pg-violet);background:#b993ff10}
.pg-tab-dot{width:6px;height:6px;border-radius:50%;background:var(--pg-amber);display:inline-block}

.pg-view{flex:1;min-height:0;display:flex;flex-direction:column;background:var(--pg-paper)}
.pg-view[hidden]{display:none!important}

/* ── Clean Studio Surfaces (No Ruled Notebook Lines) ── */
.pg-page{background:var(--pg-paper)}
.pg-board-surface{
  background-color:var(--pg-board);
  background-image:radial-gradient(#ffffff12 1px,transparent 1px);
  background-size:20px 20px;
}

/* ── Chat Stream ── */
.pg-log{flex:1;min-height:0;overflow-y:auto;padding:20px 18px 24px;position:relative}
.pg-msg{margin:0 0 20px;position:relative}
.pg-paige{padding-right:28px;color:var(--pg-ink)}
.pg-del{position:absolute;top:0;right:0;display:inline-flex;align-items:center;gap:4px;min-width:24px;height:24px;padding:0 4px;border:0;border-radius:6px;background:transparent;color:var(--pg-pencil);font:inherit;font-size:12px;cursor:pointer;opacity:.45}
.pg-user .pg-del{top:-9px;right:-9px;background:var(--pg-card);border:1px solid var(--pg-edge-hi);border-radius:12px;opacity:.7}
.pg-del svg{width:14px;height:14px}
.pg-del[data-armed]{opacity:1;color:#ffc9b8;background:#5a2a2a;border-color:#ffc9b8}
@media (hover:hover){.pg-del{opacity:0}.pg-msg:hover .pg-del,.pg-del:focus-visible{opacity:.85}.pg-del[data-armed]{opacity:1}}

.pg-msg p{margin:0 0 13px}.pg-msg>p:last-child,.pg-msg>ul:last-child{margin-bottom:0}
.pg-msg ul{margin:0 0 13px;padding-left:20px}
.pg-msg li{margin-bottom:4px}
.pg-paige em{color:#a8b0c7;font-style:italic}
.pg-paige strong{color:#fff;font-weight:650}
.pg-msg code{font-family:var(--pg-mono);background:#ffffff10;border:1px solid #ffffff12;border-radius:4px;padding:1px 5px;font-size:.88em}
.pg-msg a{color:var(--pg-violet);text-decoration-thickness:1px;text-underline-offset:2px}

/* User Replies: Clean Studio Message Bubble */
.pg-user{
  width:fit-content;max-width:85%;margin-left:auto;
  background:linear-gradient(180deg,#23201c,#1d1b19);
  border:1px solid #f0b45a3d;
  color:#f6efe4;padding:10px 14px;line-height:1.5;
  border-radius:14px 14px 3px 14px;
  white-space:pre-wrap;overflow-wrap:anywhere;
  box-shadow:0 4px 14px #00000038;
}

.pg-pre{white-space:pre-wrap;overflow-wrap:anywhere;font:12.5px/1.6 var(--pg-mono);background:#0c0e15;border:1px solid var(--pg-edge);border-radius:8px;padding:10px 12px;margin:0 0 14px}

/* Board Update Pill in Chat (keeps diagrams off the chat stream) */
.pg-board-pill{
  display:flex;align-items:center;gap:9px;flex-wrap:wrap;
  margin:10px 0 14px;padding:8px 12px;
  background:linear-gradient(90deg,#f0b45a14,#b993ff10);
  border:1px solid #f0b45a44;border-radius:9px;font-size:13px;
}
.pg-board-pill-icon{color:var(--pg-amber);font-size:14px}
.pg-board-pill-text{flex:1;min-width:140px;color:var(--pg-ink);font-weight:500}

/* ── Case Dossier Cards (Chat & Notebook) ── */
.pg-card{
  --pg-accent:var(--pg-violet);
  position:relative;background:var(--pg-card);
  border:1px solid var(--pg-edge);border-left:3px solid var(--pg-accent);
  border-radius:9px;margin:8px 0 12px;
  box-shadow:0 3px 12px #0000002e;
  transition:border-color .16s,box-shadow .16s;
}
.pg-card:hover{border-color:var(--pg-edge-hi);border-left-color:var(--pg-accent)}
.pg-card.pg-flash{box-shadow:0 0 0 2px var(--pg-amber),0 8px 24px #00000066}
.pg-card summary{
  display:flex;gap:8px;align-items:center;padding:10px 13px;
  cursor:pointer;list-style:none;flex-wrap:nowrap;line-height:1.35;min-width:0;
}
.pg-card summary::-webkit-details-marker{display:none}
.pg-badge{
  font:700 10px/1 var(--pg-mono);letter-spacing:.08em;text-transform:uppercase;
  padding:4px 6px;border-radius:4px;border:1px solid var(--pg-edge-hi);background:#0d0f1788;flex-shrink:0;
}
.pg-card-name{font:650 15px/1.25 var(--pg-serif);color:#f5f6fb;min-width:0;max-width:46%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex-shrink:0}
.pg-card-role{flex:1;min-width:0;font-size:12.5px;color:var(--pg-pencil);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.pg-card-role::before{content:'· ';opacity:.55}
.pg-dot-strip{display:inline-flex;gap:4px;align-items:center;flex-shrink:0}
.pg-color-dot{width:8.5px;height:8.5px;border-radius:50%;border:1px solid #ffffff4d;display:inline-block}
.pg-card-tag{margin-left:auto;font:500 10.5px/1.2 var(--pg-mono);color:var(--pg-pencil);white-space:nowrap;flex-shrink:0}
.pg-card summary::after{content:'›';color:var(--pg-pencil);font-size:16px;margin-left:2px;flex-shrink:0;transition:transform .15s}
.pg-card[open]>summary::after,.pg-preview[open]>summary::after{transform:rotate(90deg)}
.pg-card .pg-inner{padding:0 15px 15px;border-top:1px solid var(--pg-edge)}

/* Dossier Inner Typography & Enriched Sections */
.pg-form{padding:12px 0 4px;line-height:1.55;font-size:13.8px}
.pg-form h4{
  font:650 11.5px/1.3 var(--pg-mono);letter-spacing:.07em;text-transform:uppercase;
  color:var(--pg-violet);margin:16px 0 7px;padding-bottom:3px;border-bottom:1px solid #ffffff0d;
}
.pg-form h4:first-child{margin-top:2px}
.pg-field-row{display:grid;grid-template-columns:minmax(95px,155px) 1fr;gap:12px;padding:4px 0;border-bottom:1px solid #ffffff09}
.pg-secret-row{background:#eab96512;border-left:2px solid var(--pg-amber);padding-left:8px;border-radius:3px}
.pg-label{color:var(--pg-pencil);font-size:12.5px;font-weight:500}
.pg-form ul{margin:5px 0;padding-left:18px}.pg-form p{margin:6px 0}
@media (max-width:480px){.pg-field-row{grid-template-columns:1fr;gap:1px}.pg-label{font-size:11.5px}}

/* Story Look Quote Card */
.pg-look-card{
  margin:8px 0 12px;padding:10px 12px;border-radius:8px;
  background:#121520;border:1px solid var(--pg-edge);
  display:flex;flex-direction:column;gap:5px;
}
.pg-look-card p{margin:0;color:#e6e9f5;font-size:13.6px;line-height:1.5}
.pg-sig-chip{align-self:flex-start;font:500 11px/1.2 var(--pg-mono);color:var(--pg-amber);background:#f0b45a17;border:1px solid #f0b45a40;padding:3px 7px;border-radius:5px}
.pg-mini-tag{font:700 9.5px/1 var(--pg-mono);letter-spacing:.08em;text-transform:uppercase;color:var(--pg-pencil);border:1px solid var(--pg-edge);padding:2px 5px;border-radius:4px;align-self:flex-start}

/* Collapsible Picture Spec */
.pg-app-spec{margin:8px 0;border:1px dashed var(--pg-edge-hi);border-radius:7px;background:#12152088}
.pg-app-spec summary{padding:7px 11px;font-size:12.5px}
.pg-spec-title{font:600 12px/1.3 var(--pg-mono);color:var(--pg-pencil)}
.pg-spec-body{padding:4px 11px 10px;border-top:1px dashed var(--pg-edge)}

/* Drive & Stakes Card */
.pg-drive-card{
  margin:12px 0;border-radius:9px;overflow:hidden;
  border:1px solid #b993ff3d;background:linear-gradient(180deg,#1f1b2e,#161926);
}
.pg-drive-head{padding:7px 12px;font:700 10.5px/1 var(--pg-mono);letter-spacing:.09em;color:var(--pg-violet);background:#b993ff14;border-bottom:1px solid #b993ff26}
.pg-drive-rows{padding:6px 12px 8px;display:flex;flex-direction:column;gap:5px}
.pg-drive-row{display:grid;grid-template-columns:108px 1fr;gap:10px;align-items:baseline;padding:3px 0;border-bottom:1px solid #ffffff08}
.pg-drive-row:last-child{border-bottom:0}
.pg-drive-tag{font:700 9.5px/1.2 var(--pg-mono);letter-spacing:.06em;color:var(--pg-pencil)}
.pg-dr-want .pg-drive-tag{color:var(--pg-violet)}
.pg-dr-but .pg-drive-tag{color:var(--pg-amber)}
.pg-dr-moves .pg-drive-tag{color:var(--pg-ally)}
.pg-dr-line{background:#f26d6d12;margin:2px -6px 0;padding:5px 6px;border-radius:5px;border:1px solid #f26d6d38}
.pg-dr-line .pg-drive-tag{color:var(--pg-clash)}
@media (max-width:480px){.pg-drive-row{grid-template-columns:1fr;gap:2px}}

/* ── Live Story Board View ── */
.pg-board-scroll{flex:1;min-height:0;overflow-y:auto;padding:16px 16px 32px}
.pg-board-wrap{display:flex;flex-direction:column;gap:14px}
.pg-board-body{display:flex;flex-direction:column;gap:14px}
.pg-board-main,.pg-board-side{display:flex;flex-direction:column;gap:14px;min-width:0}
.pg-board-expand{display:inline-flex;align-items:center;gap:5px;border-color:#b993ff55!important;color:var(--pg-violet)!important}
.pg-board-expand svg{flex-shrink:0}
.pg-board-head{display:flex;align-items:flex-start;justify-content:space-between;gap:10px;flex-wrap:wrap}
.pg-board-title{font:650 21px/1.15 var(--pg-serif);margin:0;color:#f5f6fb}
.pg-board-sub{margin:3px 0 0;font-size:13px;color:var(--pg-pencil);line-height:1.45;max-width:580px}
.pg-board-tools{display:flex;gap:8px;align-items:center}
.pg-seg{display:inline-flex;border:1px solid var(--pg-edge);border-radius:7px;overflow:hidden;background:#151824}
.pg-seg button{border:0;background:none;color:var(--pg-pencil);padding:4px 10px;font:500 12px/1.3 var(--pg-sans);cursor:pointer}
.pg-seg button[aria-pressed=true]{background:var(--pg-violet);color:var(--pg-violet-ink);font-weight:650}

.pg-legend{display:flex;flex-wrap:wrap;gap:12px;align-items:center;font-size:12px;color:var(--pg-pencil);padding:6px 10px;border-radius:8px;background:#151824cc;border:1px solid var(--pg-edge)}
.pg-legend-item{display:inline-flex;align-items:center;gap:5px}
.pg-legend-mark{font:700 13px/1 var(--pg-mono);font-style:normal}
.pg-legend-hint{margin-left:auto;font:500 11px/1.2 var(--pg-mono);opacity:.75}

.pg-board-stage{
  position:relative;border-radius:12px;border:1px solid var(--pg-edge-hi);
  background:radial-gradient(circle at 50% 50%,#1b2032 0%,#0f121b 78%);
  box-shadow:inset 0 1px 0 #ffffff0a,0 8px 24px #00000045;
  overflow:hidden;
}
.pg-board-svg{display:block;width:100%;height:auto;max-height:470px;user-select:none;touch-action:none}
.pg-node-pin{cursor:grab;transition:opacity .16s}
.pg-node-pin:active{cursor:grabbing}
.pg-node-pin[data-active=false],.pg-edge-group[data-active=false]{opacity:.22}
.pg-edge-group{transition:opacity .16s}
.pg-board-empty-hint{margin:0;padding:0 18px 16px;text-align:center;font-size:13px;color:var(--pg-pencil)}

/* Node Inspector Strip */
.pg-inspector{
  padding:12px 14px;border-radius:10px;background:var(--pg-card);
  border:1px solid var(--pg-edge-hi);display:flex;flex-direction:column;gap:8px;
}
.pg-insp-head{display:flex;align-items:center;gap:8px;flex-wrap:nowrap;min-width:0}
.pg-insp-name{font:650 15.5px/1.2 var(--pg-serif);color:#fff;white-space:nowrap;flex-shrink:0}
.pg-insp-role{flex:1;min-width:0;font-size:12.5px;color:var(--pg-pencil);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.pg-insp-close{border:0;background:none;color:var(--pg-pencil);font-size:18px;line-height:1;cursor:pointer;padding:2px 6px;border-radius:5px;flex-shrink:0}
.pg-insp-close:hover{color:#fff;background:#ffffff12}
.pg-swatches{display:flex;flex-wrap:wrap;gap:6px}
.pg-swatch-pill{display:inline-flex;align-items:center;gap:5px;font:500 11px/1.2 var(--pg-mono);color:var(--pg-pencil);background:#11141f;border:1px solid var(--pg-edge);padding:3px 7px;border-radius:99px}
.pg-swatch-pill i{width:8px;height:8px;border-radius:50%;border:1px solid #ffffff44;display:inline-block}
.pg-insp-want,.pg-insp-look{margin:0;font-size:13px;line-height:1.5;color:#dfe3f0}
.pg-insp-look{color:var(--pg-pencil)}
.pg-insp-edges{display:flex;flex-direction:column;gap:5px;padding-top:6px;border-top:1px solid var(--pg-edge)}
.pg-insp-edge{display:flex;align-items:baseline;gap:7px;flex-wrap:wrap;font-size:12.8px}

/* Ticking Threads in Motion */
.pg-board-sec{margin-top:6px;display:flex;flex-direction:column;gap:9px}
.pg-sec-label{font:700 11px/1.2 var(--pg-mono);letter-spacing:.09em;text-transform:uppercase;color:var(--pg-pencil);margin:0}
.pg-board-muted{margin:0;font-size:13px;color:var(--pg-pencil);padding:10px 12px;border:1px dashed var(--pg-edge);border-radius:8px}
.pg-tracks{display:flex;flex-direction:column;gap:9px}
.pg-track-card{padding:11px 13px;border-radius:9px;background:var(--pg-card);border:1px solid var(--pg-edge);display:flex;flex-direction:column;gap:8px}
.pg-track-head{display:flex;align-items:center;gap:8px}
.pg-track-num{font:700 10.5px/1 var(--pg-mono);color:var(--pg-amber);background:#f0b45a1a;border:1px solid #f0b45a44;padding:3px 6px;border-radius:4px}
.pg-track-title{font:650 14.5px/1.25 var(--pg-serif);color:#f4f5fa}
.pg-track-steps{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:8px}
.pg-track-step{padding:8px 10px;border-radius:7px;background:#121520;border:1px solid var(--pg-edge);border-left:2px solid #ffffff26;display:flex;flex-direction:column;gap:4px}
.pg-track-step.pg-step-now{border-color:#f0b45a44;border-left:2px solid var(--pg-amber);background:#f0b45a0d}
.pg-step-tag{font:700 9.5px/1 var(--pg-mono);letter-spacing:.07em;color:var(--pg-pencil)}
.pg-step-now .pg-step-tag{color:var(--pg-amber)}
.pg-step-text{font-size:12.6px;line-height:1.42;color:#e3e6f2}

/* Visual Card Weight & Cast Meter */
.pg-meter-card{padding:12px 14px;border-radius:10px;background:var(--pg-card);border:1px solid var(--pg-edge);display:flex;flex-direction:column;gap:10px}
.pg-meter-bar-wrap{position:relative;padding-top:16px}
.pg-meter-bar{height:10px;border-radius:99px;background:#0e1018;border:1px solid var(--pg-edge);overflow:hidden;display:flex;gap:1px}
.pg-notebook-switch{display:flex;margin-bottom:15px}
.pg-notebook-switch button{flex:1;padding:9px 5px;min-height:36px;font-size:13px}
.pg-private .pg-group{margin-top:16px}
.pg-private .pg-group>h3{font-size:15px}
.pg-recap{margin-top:8px}
.pg-seg-always{background:linear-gradient(90deg,#f0b45a,#d99343);height:100%}
.pg-seg-people{background:linear-gradient(90deg,#6cc5d8,#4b9eb5);height:100%}
.pg-seg-lore{background:linear-gradient(90deg,#8b95cc,#6670a8);height:100%}
.pg-meter-mark{position:absolute;top:0;transform:translateX(-50%);font:600 9.5px/1 var(--pg-mono);color:var(--pg-pencil);white-space:nowrap}
.pg-meter-mark::after{content:'';display:block;width:1px;height:14px;background:#ffffff45;margin:2px auto 0}
.pg-meter-stats{display:flex;flex-wrap:wrap;gap:12px;font-size:12px;color:var(--pg-pencil)}
.pg-meter-stat{display:inline-flex;align-items:center;gap:5px}
.pg-meter-stat i{width:8px;height:8px;border-radius:2px;display:inline-block}
.pg-st-always i{background:#f0b45a}.pg-st-people i{background:#6cc5d8}.pg-st-lore i{background:#8b95cc}
.pg-meter-stat strong{color:var(--pg-ink);font-family:var(--pg-mono);font-size:11.5px}
.pg-roster-pills{display:flex;flex-wrap:wrap;gap:6px}
.pg-roster-pill{font:500 11px/1.2 var(--pg-mono);color:var(--pg-pencil);background:#121520;border:1px solid var(--pg-edge);padding:4px 8px;border-radius:6px}
.pg-meter-warn{font-size:12.5px;line-height:1.45;padding:8px 10px;border-radius:7px;border:1px solid #f26d6d55;background:#f26d6d14;color:#ffc9c9}

/* ── Chat Notices, Status & Compose ── */
.pg-saved{font:500 11.5px/1.45 var(--pg-mono);color:var(--pg-pencil);margin-top:6px}
.pg-usage{font:400 11px/1.4 var(--pg-mono);color:var(--pg-pencil);opacity:.72;margin-top:3px;font-variant-numeric:tabular-nums}
.pg-cut{font-size:13px;line-height:1.5;margin-top:8px;padding:8px 10px;border-radius:7px;border:1px solid #ff9a7a66;background:#ff9a7a14;color:#ffc9b8;display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.pg-cut span{flex:1;min-width:180px}
.pg-ooc{margin:10px 0;border:1px solid var(--pg-edge);border-left:3px solid var(--pg-violet);border-radius:8px;padding:8px 10px;background:#ffffff06}
.pg-ooc-head{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:12px;color:var(--pg-pencil);margin-bottom:6px}
.pg-ooc .pg-pre{margin:0;white-space:pre-wrap}
.pg-dry-chip{font:500 11.5px/1.3 var(--pg-mono);color:var(--pg-pencil);border:1px dashed var(--pg-edge-hi);border-radius:6px;padding:4px 8px;margin-bottom:6px;display:inline-block}
.pg-remember{font-size:13px;line-height:1.5;margin-top:8px;padding:8px 10px;border-radius:7px;border:1px dashed #b993ff66;background:#b993ff10;display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.pg-remember span{flex:1;min-width:180px}.pg-remember[data-done=true]{color:var(--pg-pencil);border-style:solid;border-color:var(--pg-edge);background:none}
.pg-about{width:100%;font:inherit;font-size:13.5px;line-height:1.5;resize:vertical}.pg-count{display:block;text-align:right}
.pg-unsaved{font-size:12.8px;line-height:1.5;white-space:pre-wrap;margin:8px 0;color:var(--pg-pencil)}
.pg-unsaved[data-warn=true]{color:#ffc9b8}
.pg-working{display:flex;align-items:center;gap:8px;color:var(--pg-pencil);font:500 13.5px/1.5 var(--pg-sans)}
.pg-working svg{width:18px;height:18px;color:var(--pg-amber)}

.pg-compose{border-top:1px solid var(--pg-edge);padding:10px 16px max(14px,env(safe-area-inset-bottom));background:var(--pg-desk);line-height:1.4}
.pg-app.pg-typing .pg-compose{padding-bottom:10px}
.pg-chips{display:flex;gap:5px;flex-wrap:wrap;margin-bottom:8px;align-items:center}
.pg-chips button{border:1px solid var(--pg-edge);background:#161925;color:var(--pg-ink);border-radius:6px;padding:3px 9px;font:500 12px/1.3 var(--pg-sans);cursor:pointer;transition:border-color .14s}
.pg-chips .pg-spark{color:var(--pg-violet);border-color:#b993ff66;background:#b993ff10}
.pg-app .pg-ideas{font:13px/1.5 var(--pg-sans);width:100%;max-width:680px;align-self:center}
.pg-ideas h2{font:650 24px/1.2 var(--pg-serif);margin:0 auto 0 0}
.pg-ideas>.pg-row{align-items:center}
.pg-ideas .pg-field{font-weight:600;margin:12px 0}
.pg-ideas .pg-field select,.pg-ideas .pg-field textarea{font-weight:400;min-width:0}
.pg-mix,.pg-idea-options{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
.pg-mix{margin-top:6px}
.pg-mix button{background:var(--pg-card);color:var(--pg-ink);border:1px solid var(--pg-edge);border-radius:9px;text-align:left;padding:10px;font:inherit;cursor:pointer}
.pg-mix button:disabled{opacity:.45;cursor:default}
.pg-mix button span{display:block;color:var(--pg-pencil);font:12px/1.4 var(--pg-sans);margin-top:4px}
.pg-mix button:hover,.pg-mix button[aria-pressed=true]{border-color:var(--pg-violet);color:var(--pg-violet)}
.pg-mix button[aria-pressed=true]{background:#b993ff19;box-shadow:inset 3px 0 var(--pg-violet)}
.pg-idea-options+.pg-field{margin-top:0}
.pg-ideas .pg-field{min-width:0}
.pg-app .pg-test-note{margin:9px 0;overflow-wrap:anywhere}
.pg-app .pg-cues{white-space:pre-wrap;overflow-wrap:anywhere;margin:8px 0;font:13px/1.5 var(--pg-sans)}
.pg-chips button:hover:not(:disabled){border-color:var(--pg-violet)}
.pg-dayone{border:1px solid #b993ff55;border-left:3px solid var(--pg-violet);border-radius:9px;background:#b993ff0d;padding:12px 14px;margin:10px 0}
.pg-dayone h4{margin:0 0 6px;font:650 13px/1.3 var(--pg-sans);color:var(--pg-violet)}
.pg-dayone p:last-child{margin-bottom:0}
.pg-build{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:9px;font:13px/1.45 var(--pg-sans)}
.pg-build[hidden]{display:none}
.pg-build span{flex:1 1 200px;color:var(--pg-pencil)}
.pg-app.pg-typing .pg-build{display:none}
.pg-card.pg-covered{border-style:dashed}
.pg-coverbar{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin:0 0 14px;font:13px/1.45 var(--pg-sans)}
.pg-coverbar span{flex:1 1 220px;color:var(--pg-pencil)}
.pg-mode{margin-left:auto;display:flex;border:1px solid var(--pg-edge);border-radius:7px;overflow:hidden;font-size:12px}
.pg-app .pg-mode button{border:0;border-radius:0;padding:3px 9px;color:var(--pg-pencil);background:transparent}
.pg-app .pg-mode button[aria-pressed=true]{background:var(--pg-violet);color:var(--pg-violet-ink);font-weight:650}
.pg-row{display:flex;gap:8px;align-items:flex-end;flex-wrap:wrap}
.pg-app textarea,.pg-app input[type=text],.pg-app select{width:100%;border:1px solid var(--pg-edge);border-radius:8px;background:var(--pg-card);color:inherit;padding:9px 11px;font:inherit;line-height:1.45}
.pg-app textarea:focus,.pg-app input[type=text]:focus,.pg-app select:focus{border-color:var(--pg-violet);outline:none}
.pg-inputbar{display:flex;align-items:flex-end;gap:3px;border:1px solid var(--pg-edge-hi);border-radius:13px;background:var(--pg-paper);padding:3px}
.pg-inputbar:focus-within{border-color:var(--pg-violet)}
.pg-app .pg-inputbar textarea{flex:1;min-width:0;resize:none;min-height:40px;max-height:180px;border:0;background:none;padding:9px 6px}
.pg-app .pg-inputbar textarea:focus{border:0}
.pg-app .pg-icon-btn{flex:none;width:38px;height:38px;padding:0;border:0;border-radius:10px;background:none;color:var(--pg-pencil);display:inline-flex;align-items:center;justify-content:center;cursor:pointer}
.pg-app .pg-icon-btn svg{width:20px;height:20px}
.pg-app .pg-icon-btn:hover:not(:disabled){color:var(--pg-ink);background:#ffffff0d}
.pg-app .pg-icon-btn.pg-send{background:var(--pg-violet);color:var(--pg-violet-ink)}
.pg-app .pg-icon-btn.pg-send:disabled{opacity:.42;cursor:default}
.pg-app .pg-icon-btn.pg-stop{background:#ffffff14;color:var(--pg-ink)}
.pg-app .pg-icon-btn[hidden]{display:none}
.pg-chips button.pg-retry{color:var(--pg-pencil);background:transparent}
.pg-app.pg-typing .pg-chips,.pg-app.pg-typing .pg-fixbar{display:none}

.pg-pending{display:flex;align-items:center;gap:10px;margin-bottom:8px;font-size:13px;color:var(--pg-pencil)}
.pg-pending img{width:54px;height:54px;object-fit:cover;border-radius:6px;border:1px solid var(--pg-edge)}
.pg-msg .pg-pic{display:block;max-width:min(240px,100%);max-height:240px;border-radius:7px;margin-bottom:6px;object-fit:contain}
.pg-msg .pg-pic:only-child{margin-bottom:0}
.pg-dropping .pg-compose{outline:2px dashed var(--pg-violet);outline-offset:-4px}
.pg-card-pics{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.pg-card-pics button{padding:3px;border:2px solid transparent;border-radius:8px;background:none;color:inherit;font:inherit;cursor:pointer}
.pg-card-pics button[aria-pressed=true]{border-color:var(--pg-violet)}
.pg-card-pics button.pg-none{padding:6px 12px;border:1px solid var(--pg-edge)}.pg-card-pics button.pg-none[aria-pressed=true]{border:2px solid var(--pg-violet)}
.pg-card-pics img{display:block;width:54px;height:54px;object-fit:cover;border-radius:5px}

.pg-app button.pg-btn{border:1px solid var(--pg-edge-hi);border-radius:8px;background:#ffffff08;color:inherit;padding:8px 14px;font:500 13px/1.35 var(--pg-sans);cursor:pointer;white-space:nowrap;transition:border-color .14s,background .14s}
.pg-app button.pg-btn:hover:not(:disabled){border-color:var(--pg-violet);background:#ffffff10}
.pg-app button.pg-btn-sm{padding:4px 10px;font-size:12px;border-radius:6px}
.pg-app button.pg-primary{background:var(--pg-violet);border-color:var(--pg-violet);color:var(--pg-violet-ink);font-weight:650}
.pg-app button.pg-primary:hover:not(:disabled){background:#c5a6ff;border-color:#c5a6ff}
.pg-app button:disabled{opacity:.45;cursor:default}
.pg-app :focus-visible{outline:2px solid var(--pg-violet);outline-offset:2px}
.pg-status{font-size:13px;line-height:1.5;color:var(--pg-pencil);min-height:20px;margin-top:6px;white-space:pre-wrap}
.pg-status:empty{min-height:0;margin:0}
.pg-status[data-error=true]{color:#ff9db1}

/* ── Notebook & Settings Scroll Views ── */
.pg-scroll{flex:1;min-height:0;overflow-y:auto;padding:18px 18px 40px;line-height:1.5}
.pg-group{margin-bottom:24px}
.pg-group h3{font:700 11px/1.3 var(--pg-mono);letter-spacing:.09em;text-transform:uppercase;color:var(--pg-pencil);margin:0 0 10px;display:flex;align-items:center;gap:8px}
.pg-group h3::after{content:'';flex:1;height:1px;background:var(--pg-edge)}
.pg-card .pg-inner textarea{min-height:280px;margin-top:12px;font:13px/1.55 var(--pg-mono)}
.pg-inner>.pg-row{margin-top:12px}.pg-card label{display:flex;gap:8px;align-items:center;font-size:13px;margin-right:auto}
.pg-note{font-size:12.5px;line-height:1.5;color:var(--pg-pencil)}

.pg-make{margin-top:28px;padding-top:22px;border-top:1px solid var(--pg-edge-hi);position:relative}
.pg-make h3{font:650 20px/1.2 var(--pg-serif);color:#f5f6fb;margin:0 0 6px}
.pg-make-meter{margin:14px 0}
${editorCss}
.pg-checks{margin-bottom:20px;padding:12px 14px;border-radius:10px;background:var(--pg-card);border:1px solid var(--pg-edge)}
.pg-checks h3{font:650 18px/1.2 var(--pg-serif);margin:0}
.pg-checks .pg-note{margin:6px 0 10px}
.pg-checks .pg-row{align-items:center;gap:6px}
.pg-checks .pg-row button{flex:auto;min-height:34px}
.pg-decisions{border-top:1px solid var(--pg-edge-hi);margin-top:12px;padding-top:10px}
.pg-decisions summary,.pg-app .pg-preview summary{color:var(--pg-violet);cursor:pointer;font-weight:600;font-size:13px;padding:4px 0}
.pg-decisions textarea{min-height:115px;margin:10px 0}
.pg-decisions label{font-size:13px;display:flex;gap:6px;align-items:center}
.pg-decisions .pg-row{margin-top:10px}
.pg-scenes{display:flex;border:1px solid var(--pg-edge);border-radius:8px;background:var(--pg-paper)}
.pg-scenes>div{flex:1;text-align:center;padding:9px 3px;display:grid;gap:3px}
.pg-scenes>div+div{border-left:1px solid var(--pg-edge)}
.pg-scenes strong{font:600 14px var(--pg-mono);color:var(--pg-ink)}
.pg-scenes span{color:var(--pg-pencil);font-size:12px}
.pg-checks .pg-tests textarea,.pg-card .pg-inner .pg-tests textarea{min-height:0;margin:0;font:13px/1.45 var(--pg-sans, sans-serif);resize:vertical}
.pg-tests .pg-field{margin:10px 0;min-width:0;align-items:stretch}
.pg-tests .pg-field select{min-width:0;font-size:13px}
.pg-preview{border-top:1px solid var(--pg-edge);padding-top:9px;margin-top:8px}
.pg-preview pre{white-space:pre-wrap;overflow-wrap:anywhere;background:var(--pg-desk);padding:10px;border-radius:7px;font:12px/1.5 var(--pg-mono);max-height:300px;overflow-y:auto}
.pg-preview p{overflow-wrap:anywhere}
.pg-app .pg-meter-mark::after{display:none}
.pg-meter-bar-wrap::after{content:'';position:absolute;top:14px;bottom:-2px;left:var(--pg-cap);border-left:1px solid #ffffff75}

.pg-new{margin-left:auto}.pg-new~.pg-bring{margin-left:6px}.pg-new[data-armed=true]{color:#ffc9b8;border-color:#ff9a7a99}
.pg-bring~.pg-full-btn,.pg-bring~.pg-layout{margin-left:6px}

.pg-fixbar{padding:8px 16px;border-bottom:1px solid var(--pg-edge);background:var(--pg-desk);line-height:1.4}
.pg-fix-line{display:flex;gap:10px;align-items:center;flex-wrap:wrap}
.pg-fix-title{font:650 15px/1.2 var(--pg-serif);color:var(--pg-amber);margin-right:auto}
.pg-fix-read{display:flex;gap:7px;align-items:center;font-size:12.5px;cursor:pointer}
.pg-fix-read input{accent-color:var(--pg-violet)}
.pg-app .pg-fixbar select{width:auto;max-width:220px;padding:4px 8px;font-size:12.5px}
.pg-app .pg-report{white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.55;margin:6px 0;max-height:160px;overflow:auto}
.pg-fix-note{margin-top:4px}

.pg-cards-title{font:650 22px/1.2 var(--pg-serif);color:#f5f6fb;margin:0 0 6px}
.pg-card-list{display:flex;flex-direction:column;gap:6px;margin:14px 0 18px}
.pg-card-pick{display:flex;flex-direction:column;align-items:flex-start;gap:3px;text-align:left;background:var(--pg-card);border:1px solid var(--pg-edge);border-left:3px solid var(--pg-violet);border-radius:8px;color:var(--pg-ink);padding:10px 13px;font:inherit;cursor:pointer;line-height:1.35}
.pg-card-pick:hover{border-color:var(--pg-violet)}
.pg-confirm{display:flex;gap:8px;flex-wrap:wrap;padding:4px 0 8px 12px}
.pg-pov-found{flex:1;min-width:200px;align-self:center}
.pg-pick{border:1px dashed var(--pg-edge-hi);border-radius:8px;padding:6px 14px 12px;margin:12px 0}

.pg-cast{margin-top:14px;border-left:3px solid var(--pg-violet);padding:4px 0 4px 14px;line-height:1.45}
.pg-cast-head{display:flex;align-items:center;gap:8px;margin-bottom:8px}
.pg-cast-clock{margin-left:auto;color:var(--pg-pencil);font-variant-numeric:tabular-nums;font-size:12.5px;font-family:var(--pg-mono)}
.pg-pulse{width:9px;height:9px;border-radius:50%;background:var(--pg-violet);flex-shrink:0}
.pg-cast-row{display:flex;gap:10px;padding:4px 0}
.pg-cast-mark{width:16px;text-align:center;flex-shrink:0}
.pg-cast-row>div{display:flex;flex-direction:column;min-width:0}
.pg-cast-name{font-weight:600}
.pg-cast-detail{font-size:12.5px;color:var(--pg-pencil);overflow-wrap:anywhere}
.pg-ok .pg-cast-mark{color:#8fdca2}.pg-bad .pg-cast-mark,.pg-bad .pg-cast-detail{color:#ff9db1}.pg-now .pg-cast-mark{color:var(--pg-violet)}.pg-wait{opacity:.6}
.pg-cast-warn{font-size:12.5px;color:#f0b866;margin:8px 0 0}

.pg-field{display:flex;flex-direction:column;gap:6px;margin:14px 0}
.pg-field>span{font-size:12.5px;font-weight:600;color:#d9deec}
.pg-check{display:flex;gap:9px;align-items:flex-start;margin:12px 0;font-size:13.5px}
.pg-check input{margin-top:3px;accent-color:var(--pg-violet)}
.pg-empty{color:var(--pg-pencil);padding:18px;border:1px dashed var(--pg-edge);border-radius:9px;font-size:13.5px;text-align:center}
.pg-app hr{border:0;border-top:1px solid var(--pg-edge);margin:22px 0}
.pg-credit{margin-top:22px}
.pg-app [hidden]{display:none!important}

.pg-full-btn{display:flex;align-items:center;gap:6px;background:#161925;border:1px solid var(--pg-edge);border-radius:8px;color:var(--pg-pencil);padding:5px 10px;font:500 12.5px/1.3 var(--pg-sans);cursor:pointer;flex-shrink:0}
.pg-full-btn:hover{color:var(--pg-ink);border-color:var(--pg-violet)}
.pg-full-btn svg{width:15px;height:15px}

/* ── Full Screen & Split Studio Layout ── */
.pg-panes{flex:1;min-height:0;display:flex;flex-direction:column}
.pg-layout{display:flex;border:1px solid var(--pg-edge);border-radius:8px;overflow:hidden;font-size:12.5px;flex-shrink:0;background:#161925}
.pg-layout button{background:none;border:0;color:var(--pg-pencil);padding:5px 10px;font:500 12.5px/1.3 var(--pg-sans);cursor:pointer}
.pg-layout button[aria-pressed=true]{background:var(--pg-violet);color:var(--pg-violet-ink);font-weight:650}
.pg-layout+.pg-full-btn{margin-left:6px}

.pg-app.pg-full.pg-split,.pg-app.pg-full.pg-board-max{max-width:none;border:0}
.pg-app.pg-full.pg-wide{max-width:1120px}
.pg-app.pg-split .pg-panes{display:grid;grid-template-columns:minmax(340px,.88fr) minmax(430px,1.18fr)}
.pg-app.pg-split .pg-panes>.pg-view{min-height:0}
.pg-app.pg-split #pg-sheet-view,.pg-app.pg-split #pg-board-view{border-left:1px solid var(--pg-edge)}
.pg-app.pg-split .pg-panes>.pg-view:not([hidden]){grid-row:1}
.pg-app.pg-board-max .pg-board-scroll{padding:20px 28px 38px}
.pg-app.pg-board-max .pg-board-svg{max-height:600px}
@media (min-width:960px){
  .pg-app.pg-board-max .pg-board-body{display:grid;grid-template-columns:minmax(0,1.58fr) minmax(320px,1fr);gap:22px;align-items:start}
  .pg-app.pg-board-max .pg-board-side>.pg-board-sec:first-child{margin-top:0}
}
.pg-app.pg-full{width:100%;max-width:980px;font-size:15px;border-left:1px solid var(--pg-edge);border-right:1px solid var(--pg-edge)}
.pg-app.pg-full .pg-top{padding-top:15px}
.pg-app.pg-full .pg-title{font-size:25px}
.pg-app.pg-typing .pg-top{display:none}.pg-app.pg-typing .pg-tabs{padding-top:4px}

@media (max-width:759px){.pg-full-btn:not(.pg-bring):not(.pg-new){display:none}}
@media (max-width:480px){
  .pg-bring,.pg-new{padding:5px 8px}.pg-fixbar{padding:8px 12px}
  .pg-top{padding:10px 12px 4px}.pg-sub{display:none}
  .pg-log{padding:14px 12px 18px}.pg-scroll,.pg-board-scroll{padding:14px 12px 28px}
  .pg-compose{padding:8px 12px max(12px,env(safe-area-inset-bottom))}
  .pg-tabs{padding:4px 8px 0}.pg-tabs button{padding:6px 10px;font-size:12.5px}
  .pg-mode{margin-left:0}
}
@media (prefers-reduced-motion:no-preference){
  .pg-pulse{animation:pg-pulse 1.2s ease-in-out infinite}
  @keyframes pg-pulse{50%{opacity:.25;transform:scale(.7)}}
  .pg-now .pg-cast-mark{display:inline-block;animation:pg-scribble 1.1s ease-in-out infinite}
  .pg-card.pg-new{animation:pg-pin .45s ease-out}
  @keyframes pg-pin{from{transform:translateY(-6px);opacity:.35}to{transform:none;opacity:1}}
  .pg-working svg{animation:pg-scribble 1.1s ease-in-out infinite}
  @keyframes pg-scribble{0%,100%{transform:translate(0,0) rotate(0)}25%{transform:translate(2px,-1px) rotate(5deg)}50%{transform:translate(5px,1px) rotate(-3deg)}75%{transform:translate(2px,0) rotate(3deg)}}
}
`;
var TYPE_ORDER = [...BLOCK_TYPES];
var COMMANDS = [["Skip", "skip", "Leave this part empty and move on"], ["You decide", "you decide", "Paige fills it in from what you have so far"], ["Back", "back", "Reopen the last part"], ["What’s done", "sheet", "Paige lists everything finished so far"], ["Next", "next", "Finish this piece and pick the next one"], ["Done", "done", "Wrap up with what you have"]];
function setup(ctx, options = {}) {
  let closed = false, busy = false, remoteBusy = false, session = null, snapshot = null;
  let streaming = null;
  let keepReading = false;
  let castTimer = null;
  const rpc = createRpc(ctx, (next, nextBusy) => {
    if (closed)
      return;
    remoteBusy = nextBusy;
    if (!busy) {
      session = next;
      render();
    }
  });
  const tab = ctx.ui.registerDrawerTab({
    id: "paige",
    title: "Paige",
    shortName: "Paige",
    description: "Build characters, a scenario and lore with Paige, map how they fit on the Board, then make the card",
    keywords: ["character", "card", "lorebook", "scenario", "creator", "persona", "writing", "board"],
    iconSvg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><circle cx="5" cy="6" r="2"/><circle cx="19" cy="6" r="2"/><circle cx="5" cy="18" r="2"/><circle cx="19" cy="18" r="2"/><path d="M6.7 7.3 9.7 10M17.3 7.3 14.3 10M6.7 16.7 9.7 14M17.3 16.7 14.3 14"/></svg>'
  });
  const removeStyle = ctx.dom.addStyle(STYLES);
  const app = el2("div", undefined, "pg-app");
  tab.root.append(app);
  let modal = null;
  let full = false;
  let boardCtrl = null;
  let layout = (() => {
    try {
      const v = localStorage.getItem("paige.layout");
      return v === "wide" || v === "board" ? v : "split";
    } catch {
      return "split";
    }
  })();
  let current = "chat";
  let rightPane = (() => {
    try {
      return localStorage.getItem("paige.right") === "sheet" ? "sheet" : "board";
    } catch {
      return "board";
    }
  })();
  const canFull = typeof ctx.ui.showModal === "function";
  const fullPref = () => {
    try {
      return localStorage.getItem("paige.full") === "1";
    } catch {
      return false;
    }
  };
  function setFull(on, remember = true) {
    if (closed || on === full || on && !canFull)
      return;
    const places = [...app.querySelectorAll(".pg-log, .pg-scroll, .pg-board-scroll")].map((node) => [node, node.scrollTop]);
    if (on) {
      try {
        modal = ctx.ui.showModal({ title: "Paige", width: 4000, maxHeight: 4000, persistent: true });
      } catch {
        notify("Lumiverse wouldn’t open a full-screen window for Paige.", true);
        return;
      }
      const body = modal.root.parentElement, box = body?.parentElement;
      if (box && body) {
        box.style.height = box.style.maxHeight;
        box.style.background = "#0a0c12";
        box.firstElementChild?.style.setProperty("display", "none");
        Object.assign(body.style, { padding: "0", overflow: "hidden", display: "flex", flexDirection: "column", minHeight: "0" });
      }
      Object.assign(modal.root.style, { flex: "1", minHeight: "0", display: "flex", justifyContent: "center" });
      modal.root.append(app);
      modal.onDismiss(() => {
        if (full) {
          modal = null;
          setFull(false);
        }
      });
    } else {
      tab.root.append(app);
      const open = modal;
      modal = null;
      open?.dismiss();
    }
    full = on;
    app.classList.toggle("pg-full", on);
    setFullLook(on);
    applyLayout();
    const backToPlace = () => {
      for (const [node, top] of places)
        node.scrollTop = top;
    };
    backToPlace();
    requestAnimationFrame(backToPlace);
    keepReading = true;
    if (remember) {
      try {
        localStorage.setItem("paige.full", on ? "1" : "0");
      } catch {}
    }
    fitSoon();
  }
  const onKey = (e) => {
    if (!full || e.key !== "Escape" || e.defaultPrevented)
      return;
    e.preventDefault();
    if (layout === "board") {
      layout = "split";
      current = "chat";
      rightPane = "board";
      try {
        localStorage.setItem("paige.layout", "split");
      } catch {}
      applyLayout();
    } else
      setFull(false);
  };
  document.addEventListener("keydown", onKey);
  const offActivate = typeof tab.onActivate === "function" ? tab.onActivate(() => {
    if (fullPref() && window.innerWidth >= 760)
      setFull(true, false);
  }) : () => {};
  const top = el2("div", undefined, "pg-top");
  const brand = el2("div", undefined, "pg-brand");
  const mark = el2("span", undefined, "pg-mark");
  mark.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><circle cx="5" cy="6" r="1.8"/><circle cx="19" cy="6" r="1.8"/><circle cx="19" cy="18" r="1.8"/><path d="M6.6 7.2 9.6 10M17.4 7.2 14.4 10M17.4 16.8 14.4 14"/></svg>';
  const title = el2("h1", "Paige", "pg-title");
  brand.append(mark, title);
  const sub = el2("p", "Cast board, character dossiers, and lore — built live into a card.", "pg-sub");
  const fullButton = el2("button", undefined, "pg-full-btn");
  fullButton.type = "button";
  const fullLabel = el2("span");
  const setFullLook = (on) => {
    fullButton.innerHTML = on ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/></svg>' : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>';
    fullLabel.textContent = on ? "Back to side panel" : "Full screen";
    fullButton.append(fullLabel);
    fullButton.title = on ? "Put Paige back in the side panel (Esc)" : "Open Paige over the whole window";
  };
  setFullLook(false);
  fullButton.addEventListener("click", () => setFull(!full));
  const LAYOUT_OPTIONS = [
    ["split", "Side by side", "Chat on the left, Story Board or Notebook on the right"],
    ["board", "Full board", "Expand the Story Board across the whole window"],
    ["wide", "Wide chat", "One wide column across the window"]
  ];
  const layoutSwitch = el2("div", undefined, "pg-layout");
  layoutSwitch.setAttribute("role", "group");
  layoutSwitch.setAttribute("aria-label", "Full screen layout");
  const layoutButtons = LAYOUT_OPTIONS.map(([kind, label, hint]) => {
    const b = el2("button", label);
    b.type = "button";
    b.title = hint;
    b.addEventListener("click", () => {
      layout = kind;
      if (kind === "board")
        current = "board";
      else if (kind === "split" && current === "board") {
        current = "chat";
        rightPane = "board";
      }
      try {
        localStorage.setItem("paige.layout", kind);
      } catch {}
      applyLayout();
    });
    layoutSwitch.append(b);
    return b;
  });
  function applyLayout() {
    const split = full && layout === "split";
    const boardMax = full && layout === "board";
    app.classList.toggle("pg-split", split);
    app.classList.toggle("pg-board-max", boardMax);
    app.classList.toggle("pg-wide", full && layout === "wide");
    if (boardMax)
      current = "board";
    layoutButtons.forEach((b, i) => b.setAttribute("aria-pressed", String(LAYOUT_OPTIONS[i][0] === layout)));
    layoutSwitch.hidden = !full;
    boardCtrl?.render(session?.blocks ?? []);
    show(current);
  }
  layoutSwitch.hidden = true;
  const bringButton = el2("button", "Bring a card", "pg-full-btn pg-bring");
  bringButton.type = "button";
  bringButton.title = "Bring a card you’ve played back to Paige to fix it";
  bringButton.insertAdjacentHTML("afterbegin", '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14.5 4.5l5 5L9 20H4v-5z"/><path d="M12.5 6.5l5 5"/></svg>');
  const startOver = el2("button", undefined, "pg-full-btn pg-new");
  startOver.type = "button";
  const startOverLabel = el2("span", "Start over");
  startOver.title = "Clear the chat and notebook for a new card. Cards you already made stay in Lumiverse.";
  startOver.insertAdjacentHTML("afterbegin", '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12a8 8 0 1 0 2.4-5.7"/><path d="M4 4v4h4"/></svg>');
  startOver.append(startOverLabel);
  top.append(brand, sub, startOver, bringButton, layoutSwitch, fullButton);
  const tabs = el2("div", undefined, "pg-tabs");
  tabs.setAttribute("role", "tablist");
  const views = {
    chat: el2("section", undefined, "pg-view"),
    board: el2("section", undefined, "pg-view pg-board-surface"),
    sheet: el2("section", undefined, "pg-view"),
    settings: el2("section", undefined, "pg-view")
  };
  views.board.id = "pg-board-view";
  views.sheet.id = "pg-sheet-view";
  const tabButtons = {};
  function show(name) {
    cardsView.hidden = true;
    tabs.hidden = false;
    const split = app.classList.contains("pg-split");
    if (split && (name === "board" || name === "sheet")) {
      rightPane = name;
      try {
        localStorage.setItem("paige.right", rightPane);
      } catch {}
      if (current !== "settings")
        current = "chat";
    } else {
      current = name;
      if (name === "board" || name === "sheet") {
        rightPane = name;
        try {
          localStorage.setItem("paige.right", rightPane);
        } catch {}
      }
    }
    const left = split ? current === "settings" ? "settings" : "chat" : current;
    for (const [key, view] of Object.entries(views)) {
      const visible = split ? key === left || key === rightPane : key === current;
      view.hidden = !visible;
      tabButtons[key].setAttribute("aria-selected", String(split ? key === left : key === current));
      if (split && key === rightPane)
        tabButtons[key].dataset.splitRight = "true";
      else
        delete tabButtons[key].dataset.splitRight;
    }
    try {
      localStorage.setItem("paige.tab", current);
    } catch {}
    if ((left === "chat" || current === "chat") && !keepReading)
      log.scrollTop = log.scrollHeight;
    fitSoon();
  }
  for (const [key, label] of [["chat", "Chat"], ["board", "Board"], ["sheet", "Notebook"], ["settings", "Settings"]]) {
    const b = el2("button", label);
    b.type = "button";
    b.setAttribute("role", "tab");
    b.addEventListener("click", () => {
      if (full && layout === "board" && key !== "board") {
        layout = "split";
        try {
          localStorage.setItem("paige.layout", "split");
        } catch {}
        if (key === "sheet") {
          current = "chat";
          rightPane = "sheet";
        } else
          current = key;
        applyLayout();
        return;
      }
      show(key);
    });
    tabButtons[key] = b;
    tabs.append(b);
  }
  openBoardFromChat = () => show("board");
  const cardsView = el2("section", undefined, "pg-view pg-cards");
  cardsView.hidden = true;
  const panes = el2("div", undefined, "pg-panes");
  panes.append(views.chat, views.settings, views.board, views.sheet, cardsView);
  app.append(top, tabs, panes);
  const boardScroll = el2("div", undefined, "pg-board-scroll");
  function openBlockOnSheet(blockId) {
    selectNotebook(false);
    if (full && layout === "board") {
      layout = "split";
      current = "chat";
      rightPane = "sheet";
      try {
        localStorage.setItem("paige.layout", "split");
      } catch {}
      applyLayout();
    } else {
      show("sheet");
    }
    requestAnimationFrame(() => {
      const target = pieces.querySelector(`details[data-id="${CSS.escape(blockId)}"]`);
      if (!target)
        return;
      target.open = true;
      target.scrollIntoView({ behavior: "smooth", block: "nearest" });
      target.classList.add("pg-flash");
      setTimeout(() => target.classList.remove("pg-flash"), 1500);
    });
  }
  function toggleFullBoard() {
    if (!full) {
      if (canFull) {
        layout = "board";
        current = "board";
        try {
          localStorage.setItem("paige.layout", "board");
        } catch {}
        setFull(true);
      } else {
        show("board");
      }
      return;
    }
    if (layout !== "board") {
      layout = "board";
      current = "board";
      try {
        localStorage.setItem("paige.layout", "board");
      } catch {}
      applyLayout();
    } else {
      layout = "split";
      current = "chat";
      rightPane = "board";
      try {
        localStorage.setItem("paige.layout", "split");
      } catch {}
      applyLayout();
    }
  }
  boardCtrl = createBoardView({
    onOpenBlock: openBlockOnSheet,
    isExpanded: () => full && layout === "board",
    onToggleExpand: canFull ? toggleFullBoard : undefined
  });
  boardScroll.append(boardCtrl.root);
  views.board.append(boardScroll);
  const log = el2("div", undefined, "pg-log pg-page");
  log.setAttribute("aria-live", "polite");
  for (const kind of ["wheel", "touchmove"])
    log.addEventListener(kind, () => {
      if (!streaming)
        keepReading = false;
    }, { passive: true });
  const compose = el2("div", undefined, "pg-compose");
  const chips = el2("div", undefined, "pg-chips");
  const commandButtons = [];
  for (const [label, command, hint] of COMMANDS) {
    const b = el2("button", label);
    b.type = "button";
    b.title = hint;
    b.addEventListener("click", () => void sendText(command));
    chips.append(b);
    b.dataset.command = command;
    commandButtons.push(b);
  }
  const mode = el2("div", undefined, "pg-mode");
  mode.setAttribute("role", "group");
  mode.setAttribute("aria-label", "Interview");
  const MODES = [
    ["full", "Full interview", "Paige asks one section at a time.", "Full interview is on. Paige asks one section at a time."],
    ["quick", "Quick draft", "Paige drafts the whole piece from your pitch, then fixes the weak spots with you.", "Quick draft is on. Paige will rough out each piece, then go after the weak spots."],
    ["surprise", "Surprise me", "You settle what your character knows on day one. Paige builds the rest out of sight, so you find it out by playing.", "Surprise me is on. Tell Paige the idea and who’s in it. She’ll write what you know on day one, and keep the rest to herself."]
  ];
  const modeButtons = MODES.map(([m, label, hint, said]) => {
    const b = el2("button", label);
    b.type = "button";
    b.title = hint;
    b.addEventListener("click", () => {
      if (session?.mode !== m)
        act(() => rpc.request("setMode", { mode: m }).then((s) => {
          session = s;
          notify(said);
        }));
    });
    mode.append(b);
    return b;
  });
  chips.append(mode);
  const box = el2("textarea");
  box.rows = 1;
  box.placeholder = "Answer Paige…";
  box.setAttribute("aria-label", "Your message");
  const sendButton = el2("button", undefined, "pg-icon-btn pg-send");
  sendButton.type = "button";
  sendButton.setAttribute("aria-label", "Send");
  sendButton.title = "Send";
  sendButton.insertAdjacentHTML("afterbegin", '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5"/><path d="M6 11l6-6 6 6"/></svg>');
  const stopButton = el2("button", undefined, "pg-icon-btn pg-stop");
  stopButton.type = "button";
  stopButton.setAttribute("aria-label", "Stop");
  stopButton.title = "Stop";
  stopButton.insertAdjacentHTML("afterbegin", '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="7" y="7" width="10" height="10" rx="2" fill="currentColor"/></svg>');
  const retryButton = el2("button", "↻ Retry", "pg-retry");
  retryButton.type = "button";
  retryButton.title = "Take back Paige’s last reply and ask again";
  chips.insertBefore(retryButton, mode);
  const status = el2("div", undefined, "pg-status");
  status.setAttribute("role", "status");
  const picButton = el2("button", undefined, "pg-icon-btn pg-pic-btn");
  picButton.type = "button";
  picButton.title = "Send a picture: a character, a place or a mood";
  picButton.setAttribute("aria-label", "Add a picture");
  picButton.insertAdjacentHTML("afterbegin", '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="10" r="1.8"/><path d="M21 16l-5-5-8 8"/></svg>');
  const picFile = el2("input");
  picFile.type = "file";
  picFile.accept = "image/*";
  picFile.hidden = true;
  const pending = el2("div", undefined, "pg-pending");
  pending.hidden = true;
  let pendingPicture = null;
  const row = el2("div", undefined, "pg-inputbar");
  row.append(picButton, box, sendButton, stopButton);
  const buildBar = el2("div", undefined, "pg-build");
  buildBar.hidden = true;
  const buildText = el2("span"), buildButton = el2("button", "Build the rest", "pg-btn pg-primary");
  buildButton.type = "button";
  buildBar.append(buildText, buildButton);
  buildButton.addEventListener("click", () => {
    if (session && buildStage(session) === "done") {
      show("sheet");
      selectNotebook(false);
      make.scrollIntoView({ block: "start" });
      return;
    }
    build();
  });
  compose.append(buildBar, chips, pending, row, status, picFile);
  const showPending = () => {
    pending.replaceChildren();
    pending.hidden = !pendingPicture;
    if (!pendingPicture) {
      box.placeholder = "Answer Paige…";
      return;
    }
    const img = el2("img");
    img.src = pendingPicture.url;
    img.alt = "Picture to send";
    const drop = el2("button", "Remove", "pg-btn pg-btn-sm");
    drop.type = "button";
    drop.addEventListener("click", () => {
      pendingPicture = null;
      showPending();
    });
    pending.append(img, el2("span", "Goes with your next message."), drop);
    box.placeholder = "Who or what is it?";
  };
  async function takePicture(file) {
    if (!file || !file.type.startsWith("image/"))
      return;
    try {
      pendingPicture = await shrink(file);
      showPending();
      box.focus();
    } catch {
      notify("That picture couldn’t be opened. Try a JPEG, PNG or WebP.", true);
    }
  }
  picButton.addEventListener("click", () => picFile.click());
  picFile.addEventListener("change", () => {
    takePicture(picFile.files?.[0]);
    picFile.value = "";
  });
  box.addEventListener("paste", (e) => {
    const file = [...e.clipboardData?.items ?? []].find((i) => i.kind === "file" && i.type.startsWith("image/"))?.getAsFile();
    if (file) {
      e.preventDefault();
      takePicture(file);
    }
  });
  views.chat.addEventListener("dragover", (e) => {
    if ([...e.dataTransfer?.items ?? []].some((i) => i.kind === "file")) {
      e.preventDefault();
      app.classList.add("pg-dropping");
    }
  });
  views.chat.addEventListener("dragleave", (e) => {
    if (e.target === views.chat || !views.chat.contains(e.relatedTarget))
      app.classList.remove("pg-dropping");
  });
  views.chat.addEventListener("drop", (e) => {
    app.classList.remove("pg-dropping");
    const file = e.dataTransfer?.files?.[0];
    if (file) {
      e.preventDefault();
      takePicture(file);
    }
  });
  const fixBar = el2("div", undefined, "pg-fixbar");
  fixBar.hidden = true;
  const fixTitle = el2("span", "", "pg-fix-title");
  const readBox = el2("input");
  readBox.type = "checkbox";
  const readRow = el2("label", undefined, "pg-fix-read");
  readRow.append(readBox, el2("span", "Let Paige read the roleplay"));
  const chatPick = el2("select");
  chatPick.setAttribute("aria-label", "Which chat Paige reads");
  chatPick.hidden = true;
  const reachPick = el2("select");
  reachPick.setAttribute("aria-label", "How far back Paige reads");
  reachPick.hidden = true;
  reachPick.title = "How far back Paige reads. Further back costs more on every message.";
  for (const r of REACHES) {
    const o = el2("option", REACH_NAMES[r]);
    o.value = r;
    reachPick.append(o);
  }
  const readNote = el2("div", "", "pg-note pg-fix-note");
  const seeButton = el2("button", "What the model sees", "pg-btn pg-btn-sm");
  seeButton.type = "button";
  seeButton.hidden = true;
  seeButton.title = "Send Paige the full prompt your main model gets for this chat: the preset, the card, the lorebook and extensions. Sent once, with your next message.";
  seeButton.addEventListener("click", () => void sendDryRun());
  askForDryRun = (what) => void sendDryRun(`Here’s another look at what my main model sees. You wanted to check: ${what}`);
  const loreButton = el2("button", "Check lore", "pg-btn pg-btn-sm");
  loreButton.title = "Check which saved character profiles reached this chat. No model call.";
  const loreReport = el2("div", "", "pg-note pg-report");
  loreReport.hidden = true;
  loreReport.setAttribute("role", "status");
  loreButton.onclick = async () => {
    if (loreReport.textContent && !loreReport.hidden) {
      clearLore();
      return;
    }
    const chat = session?.roleplay?.chatId;
    const id = session?.id;
    loreButton.disabled = true;
    try {
      const result = await rpc.request("checkLore");
      if (id !== session?.id || !session?.roleplay?.on || session.roleplay.chatId !== chat)
        return;
      loreReport.textContent = result;
      loreReport.hidden = false;
      loreButton.textContent = "Close lore check";
    } catch (err) {
      notify(err instanceof Error ? err.message : "Couldn’t check lore.", true);
    } finally {
      loreButton.disabled = false;
    }
  };
  function clearLore() {
    loreReport.hidden = true;
    loreReport.textContent = "";
    loreButton.textContent = "Check lore";
  }
  const fixLine = el2("div", undefined, "pg-fix-line");
  fixLine.append(fixTitle, readRow, chatPick, reachPick, loreButton, seeButton);
  fixBar.append(fixLine, readNote, loreReport);
  views.chat.append(fixBar, log, compose);
  const brainstorm = el2("button", "Brainstorm", "pg-spark");
  brainstorm.type = "button";
  chips.prepend(brainstorm);
  const ideas = el2("section", undefined, "pg-scroll pg-ideas");
  ideas.hidden = true;
  const ideasBack = el2("button", "Back to chat", "pg-btn pg-btn-sm");
  const ideaStart = el2("button", "Pitch three ideas", "pg-btn pg-primary");
  const ideasHead = el2("div", undefined, "pg-row");
  ideasHead.append(el2("h2", "Brainstorm"), ideasBack);
  ideas.append(ideasHead, el2("p", "Pick a mix or let Paige surprise you. Pitches stay in Chat until you decide what to build.", "pg-note"));
  function choice(title, items, parent = ideas) {
    const input = el2("select");
    input.setAttribute("aria-label", title);
    const field = el2("label", title, "pg-field");
    for (const item of items)
      input.append(el2("option", item));
    field.append(input);
    parent.append(field);
    return input;
  }
  const agency = choice("Who takes the lead?", ["Surprise me", "Let the world bring me a story", "Let me find my own way", "A bit of both"]);
  ideas.append(el2("strong", "Mix play styles"));
  const mix = el2("div", undefined, "pg-mix");
  const styles = PLAY_STYLES.map(([style, hook]) => {
    const button = el2("button");
    button.type = "button";
    button.setAttribute("aria-pressed", "false");
    button.append(el2("strong", style), el2("span", hook));
    button.onclick = () => button.setAttribute("aria-pressed", String(button.getAttribute("aria-pressed") !== "true"));
    mix.append(button);
    return { button, style };
  });
  ideas.append(mix);
  const settingsRow = el2("div", undefined, "pg-idea-options");
  const heat = choice("Content", ["My preferences", "Nonsexual", "Suggestive", "Explicit"], settingsRow);
  const explicitStyle = styles.find((s) => s.style === "Explicit playground").button;
  heat.onchange = () => {
    explicitStyle.disabled = heat.value === "Nonsexual" || heat.value === "Suggestive";
    if (explicitStyle.disabled)
      explicitStyle.setAttribute("aria-pressed", "false");
  };
  const plot = choice("Plot", ["Any amount", "No plot", "Light", "Balanced", "Plot-heavy"], settingsRow);
  const seed = el2("textarea");
  seed.rows = 2;
  seed.maxLength = 4000;
  seed.placeholder = "A place, a dynamic, a game you like…";
  const seedField = el2("label", "Anything to start with? (optional)", "pg-field");
  seedField.append(seed);
  const resetIdeas = el2("button", "Reset", "pg-btn");
  function clearIdeas() {
    styles.forEach(({ button }) => button.setAttribute("aria-pressed", "false"));
    for (const input of [agency, heat, plot])
      input.selectedIndex = 0;
    explicitStyle.disabled = false;
    seed.value = "";
  }
  resetIdeas.onclick = clearIdeas;
  const ideasFoot = el2("div", undefined, "pg-row");
  ideasFoot.append(ideaStart, resetIdeas);
  ideas.append(settingsRow, seedField, ideasFoot);
  views.chat.append(ideas);
  function showIdeas(on) {
    ideas.hidden = !on;
    log.hidden = compose.hidden = on;
    if (on) {
      ideas.scrollTop = 0;
      ideasBack.focus();
    }
  }
  brainstorm.onclick = () => showIdeas(true);
  ideasBack.onclick = () => {
    showIdeas(false);
    brainstorm.focus();
  };
  ideas.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      e.stopPropagation();
      ideasBack.click();
    }
  });
  ideaStart.onclick = () => {
    const selected = styles.filter((s) => s.button.getAttribute("aria-pressed") === "true").map((s) => s.style);
    const message = ideaRequest(selected, agency.value, heat.value, plot.value, seed.value);
    runCheck("brainstorm", message);
  };
  const grow = () => {
    const room = Math.max(44, Math.min(180, Math.floor((app.clientHeight || 600) * 0.36)));
    box.style.height = "auto";
    box.style.height = `${Math.min(box.scrollHeight, room)}px`;
  };
  box.addEventListener("input", grow);
  const view = globalThis.visualViewport;
  const hostNumber = (name) => {
    const value = parseFloat(getComputedStyle(document.documentElement).getPropertyValue(name));
    return Number.isFinite(value) ? value : null;
  };
  const visible = () => {
    const height = hostNumber("--app-visual-viewport-height");
    if (height && height > 0)
      return { top: hostNumber("--app-visual-viewport-offset-top") ?? 0, height, keyboard: hostNumber("--app-keyboard-inset-bottom") ?? 0 };
    const h = view?.height ?? window.innerHeight;
    return { top: view?.offsetTop ?? 0, height: h, keyboard: window.innerHeight - h };
  };
  let fitTimers = [];
  const scroller = () => {
    for (let node = app.parentElement;node && node !== document.body; node = node.parentElement) {
      const overflow = getComputedStyle(node).overflowY;
      if (overflow === "auto" || overflow === "scroll")
        return node;
    }
    return null;
  };
  const fit = () => {
    if (closed)
      return;
    if (full) {
      const keepFull = log.scrollHeight - log.scrollTop - log.clientHeight < 80;
      app.style.minHeight = "0";
      app.style.height = "100%";
      if (!streaming && !keepReading && keepFull)
        log.scrollTop = log.scrollHeight;
      return;
    }
    if (app.offsetParent === null)
      return;
    const atBottom = log.scrollHeight - log.scrollTop - log.clientHeight < 80;
    const area = visible();
    const visibleTop = area.top, visibleBottom = area.top + area.height;
    const typing = document.activeElement === box && area.keyboard > 60;
    app.classList.toggle("pg-typing", typing);
    const outer = scroller();
    const above = visibleTop - app.getBoundingClientRect().top;
    if (outer && above > 1)
      outer.scrollTop -= above;
    const topPos = Math.max(app.getBoundingClientRect().top, visibleTop);
    app.style.minHeight = "0";
    app.style.height = `${Math.max(260, Math.round(visibleBottom - topPos))}px`;
    const over = app.getBoundingClientRect().bottom - visibleBottom;
    if (over > 1)
      app.style.height = `${Math.max(260, Math.round(visibleBottom - topPos - over))}px`;
    const spare = outer ? outer.scrollHeight - outer.clientHeight : 0;
    if (spare > 1)
      app.style.height = `${Math.max(260, app.getBoundingClientRect().height - spare)}px`;
    grow();
    if (!streaming && !keepReading && (atBottom || typing))
      log.scrollTop = log.scrollHeight;
  };
  function fitSoon() {
    fit();
    fitTimers.forEach(clearTimeout);
    fitTimers = [120, 350, 700].map((ms) => setTimeout(fit, ms));
  }
  view?.addEventListener("resize", fitSoon);
  view?.addEventListener("scroll", fit);
  window.addEventListener("resize", fitSoon);
  window.addEventListener("lumiverse:keyboard-viewport", fitSoon);
  box.addEventListener("focus", () => {
    keepReading = false;
    fitSoon();
  });
  box.addEventListener("blur", () => setTimeout(fitSoon, 50));
  const seen = typeof ResizeObserver === "function" ? new ResizeObserver(() => fitSoon()) : null;
  seen?.observe(tab.root);
  box.addEventListener("keydown", (e) => {
    const touch = matchMedia?.("(pointer: coarse)").matches;
    if (e.key === "Enter" && !e.shiftKey && (!touch || e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      sendText(box.value);
    }
  });
  sendButton.addEventListener("click", () => void sendText(box.value));
  let lookingUp;
  stopButton.addEventListener("click", () => {
    lookingUp?.abort();
    buildStopped = true;
    rpc.request("stop").catch(() => {});
  });
  retryButton.addEventListener("click", () => void ([...session?.turns ?? []].reverse().find((t) => t.role === "user")?.build ? build(true) : talk("retry")));
  const sheetScroll = el2("div", undefined, "pg-scroll pg-page");
  const pieces = el2("div");
  const notePieces = el2("div");
  const cardPage = el2("div", undefined, "pg-card-page");
  const notePage = el2("section", undefined, "pg-checks pg-tests pg-private");
  const notebookSwitch = el2("div", undefined, "pg-seg pg-notebook-switch");
  notebookSwitch.setAttribute("role", "group");
  notebookSwitch.setAttribute("aria-label", "Notebook pages");
  const cardTab = el2("button", "Card pieces");
  const noteTab = el2("button", "Paige’s notes");
  cardTab.type = noteTab.type = "button";
  notebookSwitch.append(cardTab, noteTab);
  function selectNotebook(notes) {
    cardPage.hidden = notes;
    notePage.hidden = !notes;
    cardTab.setAttribute("aria-pressed", String(!notes));
    noteTab.setAttribute("aria-pressed", String(notes));
    sheetScroll.scrollTop = 0;
  }
  cardTab.onclick = () => selectNotebook(false);
  noteTab.onclick = () => selectNotebook(true);
  selectNotebook(false);
  const make = el2("section", undefined, "pg-make");
  const makeTitle = el2("h3", "Make my card");
  const makeHint = el2("p", "Builds your card from these dossiers: the main character goes in the description, the scenario in the scenario field, and everyone and everything else in the card’s lorebook. Kept first messages become the greetings.", "pg-note");
  const makeMeterSlot = el2("div", undefined, "pg-make-meter");
  const cardName = el2("input");
  cardName.type = "text";
  cardName.maxLength = 120;
  const nameField = el2("label", undefined, "pg-field");
  nameField.append(el2("span", "Card name"), cardName);
  const looks = el2("input");
  looks.type = "checkbox";
  try {
    looks.checked = localStorage.getItem("paige.looks") !== "0";
  } catch {
    looks.checked = true;
  }
  looks.addEventListener("change", () => {
    try {
      localStorage.setItem("paige.looks", looks.checked ? "1" : "0");
    } catch {}
  });
  const looksText = el2("span", "Also send everyone’s looks to LumiCast, so they show up in Lumi Studio ready to draw");
  const looksRow = el2("label", undefined, "pg-check");
  looksRow.append(looks, looksText);
  const lookAgain = el2("input");
  lookAgain.type = "checkbox";
  const lookAgainText = el2("span", "");
  const lookAgainRow = el2("label", undefined, "pg-check");
  lookAgainRow.append(lookAgain, lookAgainText);
  lookAgainRow.hidden = true;
  looks.addEventListener("change", () => {
    lookAgainRow.hidden = !looks.checked || !lookAgainText.dataset.names;
  });
  const makeButton = el2("button", "Make my card", "pg-btn pg-primary");
  makeButton.type = "button";
  const resendButton = el2("button", "Choose who to send", "pg-btn");
  resendButton.type = "button";
  const makeStatus = el2("div", undefined, "pg-status");
  makeStatus.setAttribute("role", "status");
  const makeRow = el2("div", undefined, "pg-row");
  makeRow.append(makeButton, resendButton);
  const pick = el2("div", undefined, "pg-pick");
  pick.hidden = true;
  const cast = el2("div", undefined, "pg-cast");
  cast.hidden = true;
  cast.setAttribute("role", "status");
  const copyBox = el2("input");
  copyBox.type = "checkbox";
  const copyRow = el2("label", undefined, "pg-check");
  copyRow.append(copyBox, el2("span", "Save as a copy instead. The original card stays exactly as it is, for chats you don’t want changed."));
  copyRow.hidden = true;
  copyBox.addEventListener("change", () => {
    if (copyBox.checked && !cardName.value && session?.source)
      cardName.value = `${session.source.name} (fixed)`;
    renderSheet();
  });
  const unsaved = el2("div", undefined, "pg-unsaved");
  unsaved.setAttribute("role", "status");
  let cardPicture = "";
  const cardPics = el2("div", undefined, "pg-card-pics");
  cardPics.setAttribute("role", "group");
  cardPics.setAttribute("aria-label", "Card picture");
  const cardPicField = el2("div", undefined, "pg-field");
  cardPicField.append(el2("span", "Card picture"), cardPics, el2("small", "Use a picture you sent as the card’s picture. Left as it is unless you pick one.", "pg-note"));
  make.append(makeTitle, makeHint, makeMeterSlot, copyRow, nameField, cardPicField, looksRow, lookAgainRow, unsaved, makeRow, pick, makeStatus, cast);
  function renderCardPics() {
    const pics = (session?.turns ?? []).flatMap((t) => t.picture && !t.picture.id.startsWith("local-") ? [t.picture.id] : []);
    if (cardPicture && !pics.includes(cardPicture))
      cardPicture = "";
    cardPicField.hidden = !pics.length;
    if (!pics.length)
      return;
    const shown = [...cardPics.querySelectorAll("button")].map((b) => b.dataset.id ?? "");
    if (shown.join() !== ["", ...pics].join()) {
      cardPics.replaceChildren();
      const none = el2("button", "None", "pg-none");
      none.type = "button";
      none.dataset.id = "";
      cardPics.append(none);
      pics.forEach((id, i) => {
        const b = el2("button");
        b.type = "button";
        b.dataset.id = id;
        b.append(pictureImg(id, "", `Picture ${i + 1}`));
        cardPics.append(b);
      });
      cardPics.querySelectorAll("button").forEach((b) => b.addEventListener("click", () => {
        cardPicture = b.dataset.id ?? "";
        renderCardPics();
      }));
    }
    cardPics.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String((b.dataset.id ?? "") === cardPicture)));
  }
  function runCheck(kind, message, targetId, test) {
    if (busy || remoteBusy || closed)
      return;
    if (!snapshot?.settings.connectionId) {
      show("settings");
      settingsNotify("Pick a model connection for Paige first.", true);
      return;
    }
    showIdeas(false);
    show("chat");
    talk("send", message, false, kind, targetId, test);
  }
  const moreOpenings = el2("button", "Draft four openings", "pg-btn pg-btn-sm");
  moreOpenings.title = "Add four new first messages without replacing any saved ones";
  moreOpenings.onclick = () => runCheck(undefined, OPENINGS);
  const checks = el2("section", undefined, "pg-checks");
  const reviewRow = el2("div", undefined, "pg-row");
  const reviewButtons = new Map;
  for (const kind of ["play", "cast", "slim", "learn"]) {
    const button = el2("button", REVIEWS[kind], "pg-btn pg-btn-sm" + (kind === "play" ? " pg-primary" : ""));
    button.type = "button";
    button.addEventListener("click", () => runCheck(kind, REVIEWS[kind]));
    reviewRow.append(button);
    reviewButtons.set(kind, button);
  }
  const draftRow = el2("div", undefined, "pg-row");
  draftRow.append(moreOpenings);
  const decisions = el2("details", undefined, "pg-decisions");
  const decisionLabel = el2("summary", "Decisions");
  const choices = el2("textarea");
  choices.placeholder = "One choice per line. Paige keeps these with this notebook only.";
  choices.setAttribute("aria-label", "Decisions for this card");
  choices.maxLength = 1e4;
  const keepCast = el2("input");
  keepCast.type = "checkbox";
  const keepLabel = el2("label");
  keepLabel.append(keepCast, "Keep the full cast when trimming");
  const saveChoices = el2("button", "Save decisions", "pg-btn pg-btn-sm");
  const cancelChoices = el2("button", "Cancel", "pg-btn pg-btn-sm");
  const choiceActions = el2("div", undefined, "pg-row");
  choiceActions.append(saveChoices, cancelChoices);
  let previous = "", editingId = "", dirty = false;
  function loadChoices() {
    const note = session?.blocks.find(isDecisions);
    decisionLabel.textContent = note ? "Decisions for this card" : "Add decisions for this card";
    if (editingId !== session?.id) {
      decisions.open = false;
      dirty = false;
    }
    if (dirty)
      return;
    decisionStatus.textContent = "";
    editingId = session?.id ?? "";
    previous = note?.body ?? "";
    choices.value = previous.replace(/^Name: Decisions[ \t]*$/im, "").replace(/^Keep full cast:.*$/gim, "").trim();
    keepCast.checked = keepsCast(session?.blocks ?? []);
  }
  choices.oninput = keepCast.onchange = () => {
    dirty = true;
    update();
  };
  cancelChoices.onclick = () => {
    dirty = false;
    loadChoices();
    decisions.open = false;
    update();
  };
  const decisionStatus = el2("div", "", "pg-note");
  decisionStatus.setAttribute("role", "status");
  saveChoices.onclick = () => void act(async () => {
    try {
      session = await rpc.request("saveDecisions", { sessionId: editingId, previous, body: choices.value, keep: keepCast.checked });
      dirty = false;
      decisions.open = false;
      decisionStatus.textContent = "";
    } catch (e) {
      decisionStatus.textContent = e instanceof Error ? e.message : "Unable to save decisions.";
    }
  });
  decisions.append(decisionLabel, choices, keepLabel, choiceActions, decisionStatus);
  checks.append(el2("h3", "Review with Paige"), el2("p", "Playtest uses two calls. Open a character to compare Short and full profiles in three calls.", "pg-note"), reviewRow, el2("hr"), draftRow, el2("p", "Adds new greetings for an offer, an encounter, an investigation and an ordinary day. Keeps existing openings.", "pg-note"));
  const continuity = continuityPanel({
    changed: update,
    review: (kind, moments) => runCheck(kind, REVIEWS[kind], undefined, { moments }),
    save: async (input) => {
      if (busy || remoteBusy || closed)
        throw new Error("Paige is busy. Try again shortly.");
      busy = true;
      update();
      try {
        session = await rpc.request("saveContinuity", input);
        return session;
      } finally {
        busy = false;
        if (!closed)
          render();
      }
    }
  });
  reviewRow.after(continuity.root);
  makeRow.before(continuity.preflight);
  let rethemeKey = "", overwriteOriginal = false;
  function defaultCopy() {
    overwriteOriginal = false;
    copyBox.checked = true;
    if (session?.source)
      cardName.value = session.source.name + " (rethemed)";
    renderSheet();
  }
  copyBox.addEventListener("change", () => {
    overwriteOriginal = !!session?.retheme?.applied && !copyBox.checked;
  });
  const editor = rethemePanel({
    copy: defaultCopy,
    stop: () => {
      lookingUp?.abort();
      rpc.request("stop").catch(() => {});
    },
    run: async (input) => {
      if (busy || remoteBusy || closed || !snapshot)
        throw new Error("Paige is busy. Try again shortly.");
      busy = true;
      update();
      try {
        if (input.step === "compare") {
          lookingUp = new AbortController;
          input.playContext = await playContext(ctx, snapshot, snapshot.settings, lookingUp.signal);
          if (lookingUp.signal.aborted || closed)
            throw new Error("Stopped.");
          lookingUp = undefined;
        }
        const result = await rpc.request("retheme", input);
        if (result.session)
          session = result.session;
        return result;
      } finally {
        lookingUp = undefined;
        busy = false;
        if (!closed)
          render();
      }
    }
  });
  cardPage.append(editor.root, checks, pieces, make);
  notePage.append(el2("h3", "Paige’s notes"), el2("p", "Background for this project. You can edit these notes. They go to Paige and into backups, never directly into the card or story tests.", "pg-note"), continuity.baseline, decisions, notePieces);
  sheetScroll.append(notebookSwitch, cardPage, notePage);
  views.sheet.append(sheetScroll);
  makeButton.addEventListener("click", () => void act(async () => {
    const fixing = !!session?.source, asCopy = fixing && copyBox.checked;
    makeNotify(fixing ? asCopy ? "Saving the copy…" : "Saving the fixes…" : "Making the card…");
    const result = await rpc.request("makeCard", { name: cardName.value, overwriteOriginal, sendLooks: looks.checked, sendChanged: lookAgain.checked && !lookAgainRow.hidden, asCopy, ...cardPicture ? { pictureId: cardPicture } : {} });
    session = result.session;
    lookAgain.checked = false;
    if (cardPicture && !result.notes.some((n) => n.includes("picture couldn’t"))) {
      result.notes.push("The card’s picture is set.");
      cardPicture = "";
    }
    if (asCopy) {
      copyBox.checked = false;
    }
    const made = [
      fixing ? result.changes?.length ? `${asCopy ? `Saved the copy “${result.name}”` : `Saved to “${result.name}”`}. Changed: ${anyCovered(result.session.blocks) ? `${result.changes.length} ${result.changes.length === 1 ? "thing" : "things"}, out of sight` : result.changes.join(", ")}.` : asCopy ? `Saved the copy “${result.name}”. Nothing was changed from the original.` : "Nothing changed since the last save, so the card was left alone." : `${result.updated ? "Updated" : "Made"} “${result.name}” with ${result.entries} lorebook ${result.entries === 1 ? "entry" : "entries"} and ${result.greetings} ${result.greetings === 1 ? "greeting" : "greetings"}.`,
      asCopy ? "From here on, Update saves to the copy." : "",
      result.personaName ? `Persona “${result.personaName}” is ready.` : "",
      result.personaNote,
      ...result.notes
    ].filter(Boolean);
    makeNotify(made.join(`
`));
    if (result.cast)
      castNews(result.cast, made.join(`
`), looksFrom(result.session.blocks).map((l) => l.name));
  }));
  resendButton.addEventListener("click", () => {
    if (pick.hidden)
      openPick();
    else
      pick.hidden = true;
  });
  function openPick() {
    const people = looksFrom(session?.blocks ?? []);
    pick.replaceChildren(el2("p", "Who should LumiCast send to Lumi Studio? Anyone already there gets a copy marked “needs a new name”, so only tick the ones that are missing or that you changed.", "pg-note"));
    if (!people.length) {
      pick.append(el2("p", "No one in the notebook has a look section yet.", "pg-note"));
      pick.hidden = false;
      return;
    }
    const boxes = people.map((person) => {
      const box = el2("input");
      box.type = "checkbox";
      box.checked = failedLast.has(person.name.toLowerCase());
      const row = el2("label", undefined, "pg-check");
      row.append(box, el2("span", `${person.name}${person.kind === "persona" ? " (your persona)" : ""}${failedLast.has(person.name.toLowerCase()) ? " — didn’t make it last time" : ""}`));
      pick.append(row);
      return [person.name, box];
    });
    const go = el2("button", "Send these", "pg-btn pg-primary");
    go.type = "button";
    const cancel = el2("button", "Cancel", "pg-btn");
    cancel.type = "button";
    const row = el2("div", undefined, "pg-row");
    row.append(go, cancel);
    pick.append(row);
    cancel.addEventListener("click", () => {
      pick.hidden = true;
    });
    go.addEventListener("click", () => void act(async () => {
      const only = boxes.filter(([, box]) => box.checked).map(([name]) => name);
      if (!only.length) {
        makeNotify("Tick at least one person first.", true);
        return;
      }
      pick.hidden = true;
      castNews(await rpc.request("sendLooks", { only }), "", only);
    }));
    pick.hidden = false;
  }
  const settingsScroll = el2("div", undefined, "pg-scroll pg-page");
  const connection = el2("select");
  const thinking = el2("select");
  for (const [value, label] of [["light", "Light (quick think, the default)"], ["off", "Off"], ["inherit", "Use the connection’s own setting"]]) {
    const o = el2("option", label);
    o.value = value;
    thinking.append(o);
  }
  const saveSettings = el2("button", "Save settings", "pg-btn pg-primary");
  saveSettings.type = "button";
  const settingsStatus = el2("div", undefined, "pg-status");
  const field = (label, input, hint) => {
    const w = el2("label", undefined, "pg-field");
    w.append(el2("span", label), input, el2("small", hint, "pg-note"));
    return w;
  };
  const aboutMe = el2("textarea", undefined, "pg-about");
  aboutMe.maxLength = ABOUT_MAX;
  aboutMe.rows = 6;
  aboutMe.placeholder = `- I like slow-burn romance
- I’d rather the world bring things to me than steer the story`;
  const aboutCount = el2("small", "", "pg-note pg-count");
  const countAbout = () => {
    aboutCount.textContent = `${aboutMe.value.length} / ${ABOUT_MAX}`;
  };
  aboutMe.addEventListener("input", countAbout);
  const aboutField = field("What Paige knows about you", aboutMe, "Your tastes, one per line. Paige starts from these on every card, so she asks less about them. When she learns something new, she asks before adding it. Keep card details out of here, or every card starts to look alike.");
  aboutField.append(aboutCount);
  const saveBackup = el2("button", "Save a backup", "pg-btn");
  saveBackup.type = "button";
  const loadBackup = el2("button", "Load a backup", "pg-btn");
  loadBackup.type = "button";
  const picker = el2("input");
  picker.type = "file";
  picker.accept = ".json,application/json";
  picker.hidden = true;
  const backupStatus = el2("div", undefined, "pg-status");
  backupStatus.setAttribute("role", "status");
  const confirmRow = el2("div", undefined, "pg-row");
  confirmRow.hidden = true;
  const confirmLoad = el2("button", "Load it", "pg-btn pg-primary");
  confirmLoad.type = "button";
  const cancelLoad = el2("button", "Cancel", "pg-btn");
  cancelLoad.type = "button";
  confirmRow.append(confirmLoad, cancelLoad);
  let pickedBackup = null;
  const backupNotify = (text, error = false) => {
    if (closed)
      return;
    backupStatus.textContent = text;
    backupStatus.dataset.error = String(error);
  };
  saveBackup.addEventListener("click", () => void act(async () => {
    const backup = await rpc.request("exportSession");
    const main = backup.session.blocks.find((b) => b.type === "Main character")?.name || backup.session.card?.name || "notebook";
    const day = new Date().toISOString().slice(0, 10);
    const name = `Paige - ${main.replace(/[\\/:*?"<>|]+/g, "").slice(0, 60)} - ${day}.json`;
    const url = URL.createObjectURL(new Blob([JSON.stringify(backup, null, 1)], { type: "application/json" }));
    const link = el2("a");
    link.href = url;
    link.download = name;
    link.hidden = true;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    const count = backup.session.blocks.filter((b) => b.type !== "First message").length;
    backupNotify(`Saved “${name}”: ${backup.session.turns.length} messages and ${count} ${count === 1 ? "piece" : "pieces"}. It goes wherever your downloads go.`);
  }));
  loadBackup.addEventListener("click", () => {
    if (!busy)
      picker.click();
  });
  picker.addEventListener("change", async () => {
    const file = picker.files?.[0];
    picker.value = "";
    if (!file)
      return;
    try {
      if (file.size > 20000000)
        throw new Error("That file is too big to be a Paige backup.");
      let backup = JSON.parse(await file.text());
      const bare = backup;
      if (!backup?.kind && bare?.version === 1 && Array.isArray(bare.turns) && Array.isArray(bare.blocks))
        backup = { kind: "paige-backup", version: 1, session: bare };
      if (backup?.kind !== "paige-backup" || !backup.session)
        throw new Error("That file isn’t a Paige backup.");
      pickedBackup = backup;
      const count = (backup.session.blocks ?? []).filter((b) => b.type !== "First message").length;
      backupNotify(`“${file.name}” has ${backup.session.turns?.length ?? 0} messages and ${count} ${count === 1 ? "piece" : "pieces"}. Loading it replaces what’s open now. What’s open now is kept in Paige’s storage.`);
      confirmRow.hidden = false;
    } catch (e) {
      pickedBackup = null;
      confirmRow.hidden = true;
      backupNotify(e instanceof SyntaxError ? "That file isn’t a Paige backup." : e instanceof Error ? e.message : "That file couldn’t be read.", true);
    }
  });
  cancelLoad.addEventListener("click", () => {
    pickedBackup = null;
    confirmRow.hidden = true;
    backupNotify("");
  });
  confirmLoad.addEventListener("click", () => void act(async () => {
    const s = await rpc.request("importSession", { backup: pickedBackup });
    session = s;
    pickedBackup = null;
    confirmRow.hidden = true;
    cardName.value = s.card?.name ?? "";
    makeStatus.textContent = "";
    backupNotify("Loaded. You’re back where that backup left off.");
    renderLog(true);
    renderSheet();
    show("chat");
  }));
  const copyBrief = el2("button", "Copy planning brief", "pg-btn");
  copyBrief.type = "button";
  copyBrief.title = "Copies where the card gets played and the plan format Paige reads, ready to paste into a planning chat";
  const briefStatus = el2("div", undefined, "pg-status");
  briefStatus.setAttribute("role", "status");
  const briefText = el2("textarea", undefined, "pg-about");
  briefText.readOnly = true;
  briefText.rows = 8;
  briefText.hidden = true;
  briefText.setAttribute("aria-label", "Planning brief");
  copyBrief.addEventListener("click", () => {
    const brief = planningBrief(aboutMe.value);
    const done = () => {
      if (closed)
        return;
      briefText.hidden = true;
      briefStatus.dataset.error = "false";
      briefStatus.textContent = "Copied. Paste it into your planning chat, and paste the plan it gives you back here.";
    };
    const fallback = () => {
      if (closed)
        return;
      briefText.value = brief;
      briefText.hidden = false;
      briefText.focus();
      briefText.select();
      briefStatus.dataset.error = "false";
      briefStatus.textContent = "Couldn’t copy on its own. It’s selected below: copy it from there.";
    };
    try {
      navigator.clipboard.writeText(brief).then(done, fallback);
    } catch {
      fallback();
    }
  });
  let armed = null;
  startOver.addEventListener("click", () => {
    if (busy || remoteBusy)
      return;
    if (!armed) {
      startOverLabel.textContent = "Press again";
      startOver.dataset.armed = "true";
      armed = setTimeout(() => {
        armed = null;
        startOverLabel.textContent = "Start over";
        delete startOver.dataset.armed;
      }, 4000);
      return;
    }
    clearTimeout(armed);
    armed = null;
    startOverLabel.textContent = "Start over";
    delete startOver.dataset.armed;
    act(() => rpc.request("startOver", { mode: session?.mode ?? "full" }).then((s) => {
      session = s;
      cardName.value = "";
      makeStatus.textContent = "";
      show("chat");
      notify("Started over. The old chat is kept in Paige’s storage, and cards you already made are still in Lumiverse.");
    }));
  });
  const saveRow = el2("div", undefined, "pg-row");
  saveRow.append(saveSettings);
  settingsScroll.append(field("Model connection", connection, "The model Paige talks with. It doesn’t have to be your story model."), field("Thinking", thinking, "How long the model thinks before each reply. Light keeps Paige quick."), aboutField, saveRow, settingsStatus, el2("hr"), el2("p", "Planning a card in a cheaper chat first? Copy this brief into it. It says where the card gets played and asks for the plan in the shape Paige reads. Paste the plan back here, starting “PLAN FOR PAIGE”.", "pg-note"), el2("div", undefined, "pg-row pg-brief"), briefText, briefStatus, el2("hr"), el2("p", "Save the whole chat and notebook as a file, so a long session is never lost, even if you reinstall Paige. Load it back in any time to pick up where you left off.", "pg-note"), el2("div", undefined, "pg-row pg-backup"), confirmRow, backupStatus, picker, el2("p", "Paige and her interview are by Deiomo (deiomo.github.io), used with permission.", "pg-note pg-credit"));
  settingsScroll.querySelector(".pg-brief")?.append(copyBrief);
  const pov = el2("select");
  {
    const o = el2("option", "Match my main chat preset");
    o.value = "preset";
    pov.append(o);
  }
  for (const p of POVS) {
    const o = el2("option", POV_NAMES[p][0].toUpperCase() + POV_NAMES[p].slice(1));
    o.value = p;
    pov.append(o);
  }
  const presetPick = el2("select");
  const povFound = el2("div", "", "pg-note pg-pov-found");
  const checkAgain = el2("button", "Read it again", "pg-btn");
  checkAgain.type = "button";
  const presetField = field("Story preset", presetPick, "");
  const playMode = el2("select");
  for (const [key, label] of [["active", "Follow the active Lumi preset"], ["preset", "Use story preset"], ["quick", "Quick · no preset"]]) {
    const option = el2("option", label);
    option.value = key;
    playMode.append(option);
  }
  const playField = field("Opening playtest", playMode, "Also used for character tests. Follow uses the default connection’s preset if Lumi has no active selection. Quick uses Paige’s connection.");
  const storyConnection = el2("select");
  const storyField = field("Playtest connection", storyConnection, "Receives the draft opening or tested profile and preset. Paige reviews the simulated replies on her own connection.");
  const previewPlay = el2("button", "View active settings", "pg-btn");
  previewPlay.type = "button";
  const previewBox = el2("div", undefined, "pg-preview");
  previewBox.hidden = true;
  previewBox.setAttribute("aria-live", "polite");
  const playInfo = el2("p", "Each test reads saved prompt variables again. Keep the matching Lumi chat open for chat or character profiles. Opening triggers are estimated. No live history or Grimoire.", "pg-note");
  const playOptions = () => ({
    playMode: playMode.value,
    storyConnectionId: storyConnection.value,
    connectionId: connection.value,
    presetId: presetPick.value
  });
  let previewRevision = 0;
  for (const select of [connection, storyConnection, playMode, presetPick])
    select.addEventListener("change", () => {
      previewRevision++;
      previewBox.replaceChildren();
      previewBox.hidden = true;
    });
  previewPlay.addEventListener("click", async () => {
    if (!snapshot)
      return;
    const revision = ++previewRevision, opts = { ...snapshot.settings, ...playOptions() };
    previewBox.hidden = false;
    previewBox.textContent = "Reading saved settings…";
    try {
      const context = await playContext(ctx, snapshot, opts);
      if (closed || revision !== previewRevision)
        return;
      const info = await rpc.request("previewPlay", { ...playOptions(), playContext: context });
      if (closed || revision !== previewRevision)
        return;
      previewBox.replaceChildren(el2("p", info.label));
      for (const warning of info.warnings)
        previewBox.append(el2("p", warning, "pg-note"));
      if (info.blocks.length) {
        previewBox.append(el2("p", "Saved choices and defaults · " + info.variables.length, "pg-note"), el2("pre", info.variables.join(`
`) || "No variables defined."));
        const details = el2("details");
        details.append(el2("summary", "Enabled blocks · " + info.blocks.length), el2("pre", info.blocks.join(`
`)));
        previewBox.append(details);
      }
    } catch (e) {
      if (revision === previewRevision)
        previewBox.textContent = e instanceof Error ? e.message : "Couldn’t read this preset.";
    }
  });
  const povRow = el2("div", undefined, "pg-row");
  povRow.append(povFound, checkAgain);
  aboutField.before(field("First messages are written in", pov, "How Paige narrates the first messages she writes. Third person from the outside never shows the main character’s private thoughts."), presetField, povRow, playField, storyField, playInfo, previewPlay, previewBox);
  const showPov = () => {
    const matching = pov.value === "preset";
    const pinned = playMode.value === "preset";
    presetField.querySelector("span").textContent = pinned ? "Story preset" : "First-message preset";
    presetField.querySelector("small").textContent = pinned ? matching ? "Paige uses this for perspective and playtests." : "Paige uses this for playtests." : "Only affects how Paige writes first messages.";
    presetField.hidden = !matching && playMode.value !== "preset";
    povRow.hidden = !matching;
    storyField.hidden = playInfo.hidden = playMode.value === "quick";
    if (!matching || !snapshot)
      return;
    if (!snapshot.permissions.presets) {
      povFound.textContent = `Grant Paige the presets permission in Extensions so she can read your preset. Until then she writes ${POV_NAMES[FALLBACK_POV]}.`;
      checkAgain.hidden = true;
      return;
    }
    checkAgain.hidden = false;
    const want = presetPick.value || snapshot.defaultPreset?.id || "";
    const seen = snapshot.settings.detected;
    if (!want)
      povFound.textContent = `No preset picked, and your default connection has none. Paige writes ${POV_NAMES[FALLBACK_POV]}.`;
    else if (!seen || seen.presetId !== want)
      povFound.textContent = "Paige reads this preset when you save.";
    else
      povFound.textContent = seen.pov ? `“${seen.presetName}” writes in ${POV_NAMES[seen.pov]}.${seen.quote ? ` It says: “${seen.quote}”` : ""}` : `“${seen.presetName}” doesn’t say, so Paige writes ${POV_NAMES[FALLBACK_POV]}.`;
  };
  playMode.addEventListener("change", showPov);
  pov.addEventListener("change", showPov);
  presetPick.addEventListener("change", showPov);
  checkAgain.addEventListener("click", () => void act(async () => {
    povFound.textContent = "Reading your preset…";
    const saved = await rpc.request("checkPreset");
    if (snapshot)
      snapshot.settings = saved;
    showPov();
  }));
  settingsScroll.querySelector(".pg-backup").append(saveBackup, loadBackup);
  views.settings.append(settingsScroll);
  saveSettings.addEventListener("click", () => void act(async () => {
    if (pov.value === "preset")
      povFound.textContent = "Reading your preset…";
    const saved = await rpc.request("saveSettings", { ...playOptions(), thinking: thinking.value, perspective: pov.value, aboutMe: aboutMe.value });
    aboutMe.value = saved.aboutMe;
    countAbout();
    if (snapshot)
      snapshot.settings = saved;
    showPov();
    settingsNotify("Saved.");
  }));
  function notify(text, error = false) {
    if (closed)
      return;
    status.textContent = text;
    status.dataset.error = String(error);
  }
  function makeNotify(text, error = false) {
    if (closed)
      return;
    makeStatus.textContent = text;
    makeStatus.dataset.error = String(error);
  }
  function settingsNotify(text, error = false) {
    if (closed)
      return;
    settingsStatus.textContent = text;
    settingsStatus.dataset.error = String(error);
  }
  async function act(run) {
    if (busy || closed)
      return;
    busy = true;
    update();
    try {
      await run();
    } catch (e) {
      const m = e instanceof Error ? e.message : "That didn’t work.";
      notify(m, true);
      makeNotify(m, true);
      settingsNotify(m, true);
      backupNotify(m, true);
    } finally {
      busy = false;
      if (!closed)
        render();
    }
  }
  function sendText(text, dryRun = false) {
    if (!text.trim() && !pendingPicture && !dryRun)
      return;
    if (!snapshot?.settings.connectionId) {
      show("settings");
      settingsNotify("Pick a model connection for Paige first.", true);
      return;
    }
    return talk("send", text, dryRun);
  }
  function sendDryRun(ask = "") {
    const typed = box.value.trim();
    return sendText(typed || ask || "Here’s what my main model sees for this chat. Work out what’s coming from the card, the preset, or an extension.", true);
  }
  async function talk(action, text, dryRun = false, review, targetId, test) {
    if (busy || closed || remoteBusy)
      return;
    busy = true;
    if (action === "retry")
      review = [...session?.turns ?? []].reverse().find((t) => t.role === "user")?.review;
    const picture = action === "send" && !review && text !== OPENINGS ? pendingPicture : null;
    if (action === "send" && session) {
      const local = picture ? { id: `local-${Date.now()}`, mime: picture.mime } : undefined;
      if (local && picture)
        pictureUrls.set(local.id, picture.url);
      session.turns.push({ role: "user", content: text.trim(), at: Date.now(), ...local ? { picture: local } : {}, ...dryRun ? { dryRun: { id: "local", tokens: 0, chatName: session.roleplay?.chatName ?? "" } } : {} });
      if (!review && text !== OPENINGS) {
        box.value = "";
        grow();
        pendingPicture = null;
        showPending();
      }
    }
    if (action === "retry" && session && session.turns[session.turns.length - 1]?.role === "assistant" && session.turns.length > 1)
      session.turns.pop();
    renderLog();
    const node = el2("div", undefined, "pg-msg pg-paige");
    const working = el2("p", review === "recap" ? "Getting the short version…" : review === "moments" ? "Testing each situation separately…" : review === "sequence" ? "Playing the sequence one turn at a time…" : review === "character" ? "Testing five situations with Short and full profiles…" : review === "brainstorm" ? "Finding three ways in…" : review === "play" ? "Trying three responses to the opening…" : "Paige is writing…", "pg-working");
    working.insertAdjacentHTML("afterbegin", '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20l1-4L16 5l3 3L8 19z"/><path d="M14 7l3 3"/></svg>');
    node.append(working);
    const room = el2("div");
    room.style.height = `${log.clientHeight}px`;
    room.setAttribute("aria-hidden", "true");
    log.append(node, room);
    log.scrollTop = Math.max(0, node.offsetTop - 56);
    streaming = { node, text: "" };
    keepReading = true;
    if (matchMedia?.("(pointer: coarse)").matches)
      box.blur();
    update();
    notify("");
    try {
      let profile = {};
      if ((review === "play" || review === "character" || review === "sequence" || review === "moments") && snapshot) {
        lookingUp = new AbortController;
        profile = { playContext: await playContext(ctx, snapshot, snapshot.settings, lookingUp.signal) };
        if (closed || lookingUp.signal.aborted)
          throw new Error("Stopped.");
        lookingUp = undefined;
      }
      const result = await rpc.request(action, action === "send" ? { text, review, targetId, ...test, ...profile, ...picture ? { picture: { data: picture.data, mime: picture.mime } } : {}, ...dryRun ? { dryRun: true } : {} } : profile, (partial) => {
        if (!streaming)
          return;
        const keep = log.scrollTop;
        streaming.text = partial;
        streaming.node.replaceChildren();
        message(streaming.node, session ? coverReply(partial, session, true) : partial, true);
        log.scrollTop = keep;
      });
      session = result.session;
      if (picture) {
        const saved = [...session.turns].reverse().find((t) => t.role === "user")?.picture;
        if (saved)
          pictureUrls.set(saved.id, picture.url);
      }
      if (result.session.turns.at(-1)?.cut?.why === "timeout")
        notify("Paige reached the five-minute limit. Completed pieces were kept.");
      else if (result.cutOff)
        notify("Paige’s reply was cut short. Completed pieces were kept.");
      else if (result.stopped)
        notify("Stopped. What she wrote so far is kept.");
    } catch (e) {
      notify(e instanceof Error ? e.message : "Paige didn’t answer.", true);
      if (picture && !/press Retry/.test(e instanceof Error ? e.message : "")) {
        pendingPicture = picture;
        showPending();
      }
      try {
        const fresh = await rpc.request("snapshot");
        snapshot = fresh;
        session = fresh.session;
      } catch {}
    } finally {
      lookingUp = undefined;
      streaming = null;
      busy = false;
      if (!closed)
        render();
    }
  }
  async function build(restart = false) {
    if (busy || closed || remoteBusy || !session)
      return;
    if (!snapshot?.settings.connectionId) {
      show("settings");
      settingsNotify("Pick a model connection for Paige first.", true);
      return;
    }
    busy = true;
    buildStopped = false;
    show("chat");
    renderLog();
    const node = el2("div", undefined, "pg-msg pg-paige"), working = el2("p", "", "pg-working");
    node.append(working);
    log.append(node);
    streaming = { node, text: "" };
    keepReading = false;
    notify("");
    let label = restart ? "Starting over" : nextStep(session)?.label ?? null, first = restart;
    try {
      while (label && !closed && !buildStopped) {
        working.textContent = `${label}…`;
        log.scrollTop = log.scrollHeight;
        update();
        const result = await rpc.request("build", first ? { restart: true } : {});
        first = false;
        session = result.session;
        label = result.next;
      }
      if (buildStopped)
        notify("Stopped. What’s done so far is saved.");
    } catch (e) {
      notify(e instanceof Error ? e.message : "Paige didn’t answer.", true);
      try {
        const fresh = await rpc.request("snapshot");
        snapshot = fresh;
        session = fresh.session;
      } catch {}
    } finally {
      streaming = null;
      busy = false;
      if (!closed) {
        render();
        log.scrollTop = log.scrollHeight;
      }
    }
  }
  let buildStopped = false;
  const failedLast = new Set;
  let castClock = null;
  const stopCast = () => {
    if (castTimer)
      clearInterval(castTimer);
    if (castClock)
      clearInterval(castClock);
    castTimer = castClock = null;
    if (!closed)
      update();
  };
  const minutes = (ms) => {
    const sec = Math.max(0, Math.round(ms / 1000));
    return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;
  };
  function castNews(started, before, sent = []) {
    makeNotify([before, started.state === "started" ? "" : started.message].filter(Boolean).join(`
`), started.state === "failed");
    stopCast();
    cast.hidden = true;
    if (started.state !== "started")
      return;
    const began = Date.now();
    let last = null, quiet = 0;
    const draw = () => {
      if (closed)
        return;
      const s = last;
      const names = s?.names?.length ? s.names : sent;
      const done = new Map((s?.finished ?? []).map((f) => [f.name.toLowerCase(), f]));
      const running = !s || s.running;
      const lastWord = s?.updatedAt ? Date.now() - s.updatedAt : Date.now() - began;
      cast.replaceChildren();
      const head = el2("div", undefined, "pg-cast-head");
      if (running)
        head.append(el2("span", undefined, "pg-pulse"));
      head.append(el2("strong", running ? `LumiCast is working: ${s?.done ?? 0} of ${s?.total ?? names.length} done` : `LumiCast finished ${s.done} of ${s.total}`), el2("span", minutes((s?.updatedAt && !running ? s.updatedAt : Date.now()) - (s?.startedAt ?? began)), "pg-cast-clock"));
      cast.append(head);
      for (const name of names) {
        const f = done.get(name.toLowerCase()), isCurrent = running && s?.current?.toLowerCase() === name.toLowerCase();
        const row = el2("div", undefined, `pg-cast-row ${f ? f.ok ? "pg-ok" : "pg-bad" : isCurrent ? "pg-now" : "pg-wait"}`);
        row.append(el2("span", f ? f.ok ? "✓" : "✗" : isCurrent ? "✎" : "○", "pg-cast-mark"));
        const text = el2("div");
        text.append(el2("span", name, "pg-cast-name"));
        const clash = f?.ok && /^saved as /.test(f.message);
        const detail = f ? f.ok ? clash ? f.message : "in Lumi Studio" : f.message : isCurrent ? s?.stage || "working…" : "waiting";
        text.append(el2("span", detail, "pg-cast-detail"));
        row.append(text);
        cast.append(row);
      }
      if (running && lastWord > 150000)
        cast.append(el2("p", `LumiCast hasn’t said anything for ${minutes(lastWord)}. It may be stuck. Reloading Lumiverse stops it, and nothing already in Lumi Studio is lost.`, "pg-cast-warn"));
      if (!running) {
        const failed = (s?.finished ?? []).filter((f) => !f.ok), clashes = (s?.finished ?? []).filter((f) => f.ok && /^saved as /.test(f.message));
        if (failed.length)
          cast.append(el2("p", `Press Choose who to send to try ${failed.length === 1 ? failed[0].name : "the ones that didn’t make it"} again. ${failed.length === 1 ? "It’s" : "They’re"} ticked for you.`, "pg-cast-warn"));
        if (clashes.length)
          cast.append(el2("p", `${clashes.length === 1 ? "One name was" : `${clashes.length} names were`} already taken in Lumi Studio, so nothing was replaced. Rename the ones marked “needs a new name” there.`, "pg-cast-warn"));
      }
      cast.hidden = false;
    };
    draw();
    castClock = setInterval(draw, 1000);
    castTimer = setInterval(async () => {
      if (closed)
        return;
      const s = await rpc.request("lumicastStatus").catch(() => null);
      if (!s) {
        if (++quiet > 40) {
          stopCast();
          cast.append(el2("p", "Lost track of LumiCast. Check Lumi Studio to see who arrived.", "pg-cast-warn"));
        }
        return;
      }
      quiet = 0;
      if (s.error) {
        stopCast();
        cast.hidden = true;
        makeNotify([before, `LumiCast couldn’t start: ${s.error}`].filter(Boolean).join(`
`), true);
        return;
      }
      last = s;
      if (!s.running) {
        failedLast.clear();
        for (const f of s.finished)
          if (!f.ok)
            failedLast.add(f.name.toLowerCase());
        draw();
        stopCast();
      }
    }, options.castPollMs ?? 3000);
  }
  function renderLog(toBottom = false) {
    const wasBottom = log.scrollHeight - log.scrollTop - log.clientHeight < 40, keep = log.scrollTop;
    log.replaceChildren();
    if (!session)
      return;
    const lastSaved = session.turns.length - 1;
    session.turns.forEach((turn, index) => {
      const node = el2("div", undefined, `pg-msg ${turn.role === "user" ? "pg-user" : "pg-paige"}`);
      if (turn.role === "user") {
        if (turn.picture)
          node.append(pictureImg(turn.picture.id, "pg-pic", "Your picture"));
        if (turn.dryRun)
          node.append(el2("div", turn.dryRun.tokens ? `What the model sees: “${turn.dryRun.chatName}”, about ${turn.dryRun.tokens.toLocaleString()} tokens` : "What the model sees: building it…", "pg-dry-chip"));
        if (turn.content)
          node.append(document.createTextNode(turn.content));
        if (turn.sequence || turn.expectation || turn.moments) {
          const plan = turn.sequence;
          const info = el2("details", undefined, "pg-preview");
          info.append(el2("summary", "Test inputs"), el2("pre", [
            ...turn.moments?.map((m, i) => [
              "Case " + (i + 1) + " · " + (m.greeting ? session?.blocks.find((b) => b.id === m.greeting)?.name || "Removed opening" : "No opening"),
              m.setup,
              m.turn,
              m.expectation && "Expected behavior · " + m.expectation
            ].filter(Boolean).join(`
`)) ?? [],
            turn.expectation && "Expected behavior · " + turn.expectation,
            plan?.setup,
            ...plan?.turns.map((t, i) => i + 1 + ". " + t) ?? [],
            plan?.revision && "Temporary change · " + plan.revision
          ].filter(Boolean).join(`
`)));
          node.append(info);
        }
      } else {
        if (turn.review) {
          const label = turn.review === "recap" ? "Short version · notebook unchanged" : turn.review === "moments" ? "Independent moments · " + (turn.playLabel || "Simulation") : turn.review === "sequence" ? "Sequence · " + (turn.playLabel || "Simulation") : turn.review === "character" ? "Short vs full · " + (turn.playLabel || "Simulation") : turn.review === "brainstorm" ? "Brainstorm · notebook unchanged" : turn.review === "play" ? "Simulation · estimated opening · " + (turn.playLabel || "Quick · no preset") : "Review · notebook unchanged";
          node.append(el2("div", label, "pg-dry-chip"));
        }
        if (turn.testReport)
          node.append(el2("div", (turn.incomplete ? "Incomplete evidence · " : "") + turn.testReport, "pg-note pg-report"));
        const cardChanges = publicSaved(turn.saved ?? [], session.blocks).filter((line) => !/^(?:Added|Updated) notes:/i.test(line));
        const savedNotes = !!turn.saved?.some((line) => /^(?:Added|Updated) notes:/i.test(line));
        message(node, coverReply(turn.content, session), false, savedNotes);
        if (turn.review === "character" && !turn.cut && !turn.incomplete) {
          const target = session.blocks.find((b) => b.id === turn.targetId);
          const cues = suggestedCues(turn.content);
          if (target && target.updatedAt === turn.targetUpdatedAt && cues && !sections(target.body).has("in play")) {
            const offer = el2("details", undefined, "pg-preview");
            const apply = el2("button", "Add cues to " + target.name, "pg-btn pg-btn-sm");
            apply.disabled = busy || remoteBusy;
            apply.onclick = () => void act(async () => {
              session = await rpc.request("addCues", { at: turn.at, sessionId: session?.id, cues });
              notify("Added to the notebook. Test again to compare.");
            });
            offer.append(el2("summary", "Review suggested cues"), el2("p", "These lines will be visible to the story model. Check for spoilers before adding them.", "pg-note"), el2("div", cues, "pg-cues"), apply);
            node.append(offer);
          }
        }
        if (turn.saved?.length) {
          const saved = el2("div", undefined, "pg-saved");
          if (cardChanges.length) {
            const pending = session.card && turn.at > session.card.savedAt;
            saved.append(cardChanges.join(", ") + (pending ? ". Card update pending. " : ". Saved to notebook. "));
          }
          if (savedNotes) {
            const go = el2("button", "View Paige’s notes", "pg-btn pg-btn-sm");
            go.type = "button";
            go.onclick = () => {
              show("sheet");
              selectNotebook(true);
            };
            saved.append(go);
          }
          node.append(saved);
        }
        if (!turn.testReport && (turn.usage || index === lastSaved && session?.turns[index - 1]?.role === "user")) {
          node.append(el2("div", turn.usage ? usageLine(turn.usage) : "Token counts unavailable", "pg-usage"));
        }
        if (turn.cut)
          node.append(cutNote(turn.cut, index === lastSaved && !turn.review));
        if (index === lastSaved && index > 0 && turn.review !== "recap" && (turn.cut || reviewText(turn.content).length > 600)) {
          const recap = el2("button", "Short version · 1 Paige call", "pg-btn pg-btn-sm pg-recap");
          recap.type = "button";
          recap.title = "Summarize just this reply. Your notebook stays unchanged.";
          recap.onclick = () => runCheck("recap", REVIEWS.recap);
          node.append(recap);
        }
        turn.remember?.forEach((line, i) => {
          if (line.state !== "skipped")
            node.append(rememberNote(turn.at, i, line));
        });
        if (index === lastSaved && Date.now() - turn.at < 4000)
          node.querySelectorAll(".pg-card").forEach((t) => t.classList.add("pg-new"));
      }
      node.append(deleteButton(turn));
      log.append(node);
    });
    log.scrollTop = toBottom || wasBottom && !keepReading ? log.scrollHeight : keep;
  }
  function usageLine(u) {
    const k = (n) => n >= 1000 ? `${(n / 1000).toFixed(n >= 1e4 ? 0 : 1)}k` : String(n);
    const cached = u.cached ? ` (${k(u.cached)} from the cache)` : "";
    return `Tokens: ${k(u.in)} in${cached} · ${k(u.out)} out`;
  }
  function deleteButton(turn) {
    const button = el2("button", undefined, "pg-del");
    button.type = "button";
    button.title = "Delete this message. Paige won’t see it anymore; your notebook keeps its pieces.";
    button.setAttribute("aria-label", "Delete this message");
    button.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
    let armedDel = null;
    button.addEventListener("click", () => {
      if (!armedDel) {
        button.dataset.armed = "true";
        button.textContent = "Delete?";
        armedDel = setTimeout(() => {
          armedDel = null;
          delete button.dataset.armed;
          button.replaceChildren();
          button.insertAdjacentHTML("afterbegin", '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>');
        }, 4000);
        return;
      }
      clearTimeout(armedDel);
      armedDel = null;
      act(() => rpc.request("deleteTurn", { at: turn.at, role: turn.role }).then((s) => {
        session = s;
      }));
    });
    return button;
  }
  const pictureUrls = new Map;
  function pictureImg(id, cls, alt) {
    const img = el2("img", undefined, cls);
    img.alt = alt;
    img.loading = "lazy";
    const known = pictureUrls.get(id);
    if (known)
      img.src = known;
    else if (!id.startsWith("local-"))
      rpc.request("picture", { id }).then((p) => {
        const url = `data:${p.mime};base64,${p.data}`;
        pictureUrls.set(id, url);
        img.src = url;
      }).catch(() => {
        img.alt = "Picture not found";
      });
    return img;
  }
  function cutNote(cut, latest) {
    const note = el2("div", undefined, "pg-cut");
    note.setAttribute("role", "note");
    const lost = cut.lost ? ` “${cut.lost}” never made it into your notebook.` : "";
    const reason = {
      stopped: "This reply stopped before it finished.",
      timeout: "Paige reached the five-minute time limit.",
      length: "The reply hit the model’s length limit.",
      unfinished: "The reply ended inside a notebook piece."
    }[cut.why];
    note.append(el2("span", reason + lost));
    if (latest) {
      const finish = el2("button", "Ask her to finish", "pg-btn pg-btn-sm");
      finish.type = "button";
      finish.addEventListener("click", () => void sendText("Finish only what was missing from your last reply. Give me the takeaway in plain language and at most one question. Write any unfinished piece in full. Skip anything already saved."));
      note.append(finish);
    }
    return note;
  }
  function rememberNote(at, index, line) {
    const note = el2("div", undefined, "pg-remember");
    if (line.state === "added") {
      note.append(el2("span", `Paige will remember: “${line.text}”`));
      note.dataset.done = "true";
      return note;
    }
    note.append(el2("span", `Remember this for next time? “${line.text}”`));
    const add = el2("button", "Add", "pg-btn pg-btn-sm pg-primary");
    add.type = "button";
    const no = el2("button", "No thanks", "pg-btn pg-btn-sm");
    no.type = "button";
    const choose = (yes) => void act(async () => {
      const r = await rpc.request("remember", { at, index, add: yes });
      session = r.session;
      if (snapshot)
        snapshot.settings = r.settings;
      aboutMe.value = r.settings.aboutMe;
      countAbout();
    });
    add.addEventListener("click", () => choose(true));
    no.addEventListener("click", () => choose(false));
    note.append(add, no);
    return note;
  }
  const drafts = new Map;
  let draftSession;
  function characterTests(block, narrator, inner) {
    if (draftSession !== session?.id) {
      drafts.clear();
      draftSession = session?.id;
    }
    const previous = session?.turns.slice().reverse().find((t) => t.role === "user" && t.targetId === block.id && t.sequence);
    const draft = drafts.get(block.id) ?? {
      expectation: previous?.expectation ?? "",
      setup: previous?.sequence?.setup ?? "",
      script: previous?.sequence?.turns.join(`
`) ?? "",
      mode: previous?.sequence?.mode ?? "full",
      revision: previous?.sequence?.revision ?? ""
    };
    const saveDraft = () => drafts.set(block.id, draft);
    const area = (key, title, hint, max) => {
      const input = el2("textarea");
      input.rows = key === "script" ? 5 : 2;
      input.maxLength = max;
      input.value = draft[key];
      input.oninput = () => {
        draft[key] = input.value;
        saveDraft();
      };
      return { input, row: field(title, input, hint) };
    };
    const tests = el2("div", undefined, "pg-tests");
    const sparse = !!session?.source && titleOnly(shortText(block));
    const detail = sparse ? "Short contains only the title. Use Retheme for a whole-card comparison. Full tests here isolate the description and omit scenario, examples and openings." : paired(block, narrator) ? publicCues(block.body).filter((c) => !c.startsWith("At start:")).length + "/3 public cues in Short." : "Always on. Short is hypothetical.";
    const expect = area("expectation", "What would they do? (optional)", "For Paige’s review only. Include exceptions or a line they would cross.", 1000);
    const trial = el2("button", "Test this character", "pg-btn pg-btn-sm pg-piece-test");
    trial.onclick = () => runCheck("character", "Test this character — " + block.name, block.id, { expectation: draft.expectation });
    if (sparse)
      trial.textContent = "Test isolated profiles anyway";
    tests.append(expect.row, el2("p", detail + " Five independent situations. Two story calls and one review.", "pg-note pg-test-note"), trial);
    const panel = el2("details", undefined, "pg-preview");
    const option = (title, value) => {
      const o = el2("option", title);
      o.value = value;
      return o;
    };
    const examples = el2("select");
    const scripts = [
      ["Start with a blank scene", "", ""],
      ["Privacy and departure", "We are in my apartment. We argued earlier about privacy.", `I head to the bathroom. “I need a minute alone.”
“I’m going out.” I reach for the front door.`],
      ["After intimacy", "We just finished an intimate evening together at home.", `“I’m done for tonight.”
“I need to pick up groceries. What’s on your list?”`],
      ["Renewed interest", "It’s the morning after we spent the night together.", `“What are you up to today?”
“I’d like to see you again tonight. Interested?”`],
      ["Pressure and affection", "We disagree about a favor I asked for.", `“Will you make an exception just once?”
“I still care about you, whatever you decide.”`]
    ];
    for (const [i, [title]] of scripts.entries())
      examples.add(option(title, String(i)));
    const setup = area("setup", "Scene so far", "Optional. Use facts both sides know.", 2000);
    const script = area("script", "Player turns", "One per line, 2–4 lines, up to 600 characters each.", 2403);
    const mode = el2("select");
    mode.add(option("Full only", "full"));
    mode.add(option("Short vs Full", "compare"));
    mode.add(option("Full vs temporary change", "revision"));
    mode.value = draft.mode;
    const revision = area("revision", "Temporary change", "Appended to Full for the second run only.", 1500);
    const start = el2("button", "Run sequence", "pg-btn pg-btn-sm pg-primary pg-piece-test");
    const cost = el2("p", "", "pg-note");
    cost.setAttribute("aria-live", "polite");
    const read = () => ({
      setup: setup.input.value,
      mode: mode.value,
      turns: script.input.value.split(`
`).map((t) => t.trim()).filter(Boolean),
      ...mode.value === "revision" ? { revision: revision.input.value } : {}
    });
    function refresh() {
      const plan = read();
      revision.row.hidden = plan.mode !== "revision";
      const valid = plan.turns.length >= 2 && plan.turns.length <= 4 && plan.turns.every((t) => t.length <= 600);
      const ready = valid && (plan.mode !== "revision" || !!plan.revision?.trim());
      cost.textContent = !valid ? "Enter 2–4 player turns of up to 600 characters each." : "Up to " + storyCalls(plan) + " story calls + 1 Paige review." + (ready ? "" : " Enter your temporary change.");
      start.dataset.invalid = String(!ready);
      start.disabled = !ready || busy || remoteBusy || dirty || continuity.dirty;
    }
    examples.onchange = () => {
      const [, recap, turns] = scripts[Number(examples.value)];
      setup.input.value = draft.setup = recap;
      script.input.value = draft.script = turns;
      saveDraft();
      refresh();
    };
    mode.onchange = () => {
      draft.mode = read().mode;
      saveDraft();
      refresh();
    };
    panel.oninput = refresh;
    start.onclick = () => runCheck("sequence", "Test a sequence — " + block.name, block.id, { sequence: read(), expectation: draft.expectation });
    panel.append(el2("summary", "Test a sequence"), el2("p", "One continuous scene per profile. Each reply carries forward. No live history or Grimoire.", "pg-note"), field("Load an example", examples, "Replaces the setup and player turns."), setup.row, script.row, field("Profiles", mode, "Each version starts fresh with the same setup and preset settings."), revision.row, cost, start);
    refresh();
    tests.append(panel, el2("p", "Test inputs and reviews stay in Paige’s chat and backups. Simulated replies are discarded. Tests never edit your card.", "pg-note"));
    inner.append(tests);
  }
  function coveredPiece(block) {
    const blocks = session?.blocks ?? [], meta = TYPE_BADGE[block.type];
    const box = el2("details", undefined, "pg-card pg-covered");
    box.style.setProperty("--pg-accent", meta.color);
    const head = el2("summary"), badge = el2("span", meta.code, "pg-badge");
    badge.style.color = meta.color;
    badge.style.borderColor = `${meta.color}4d`;
    head.append(badge, el2("span", publicLabel(block, blocks), "pg-card-name"), el2("span", "covered", "pg-card-tag"));
    const inner = el2("div", undefined, "pg-inner"), look = publicLook(block, blocks);
    if (look)
      inner.append(el2("p", look));
    inner.append(el2("p", "The rest is covered so you can find it out by playing.", "pg-note"));
    const actions = el2("div", undefined, "pg-row");
    if (block.type === "First message") {
      const keep = el2("input");
      keep.type = "checkbox";
      keep.checked = block.keep !== false;
      const keepRow = el2("label");
      keepRow.append(keep, el2("span", "Use on the card"));
      keep.addEventListener("change", () => void act(() => rpc.request("keepFirst", { id: block.id, keep: keep.checked }).then((s) => {
        session = s;
      })));
      actions.append(keepRow);
    }
    actions.append(pressTwice("Open it anyway", "Press again to see everything", () => void act(() => rpc.request("uncover", { id: block.id }).then((s) => {
      session = s;
    }))));
    inner.append(actions);
    box.append(head, inner);
    return box;
  }
  function pressTwice(label, again, run) {
    const b = el2("button", label, "pg-btn pg-btn-sm");
    b.type = "button";
    let armed = null;
    b.addEventListener("click", () => {
      if (!armed) {
        b.textContent = again;
        armed = setTimeout(() => {
          armed = null;
          b.textContent = label;
        }, 4000);
        return;
      }
      clearTimeout(armed);
      armed = null;
      run();
    });
    return b;
  }
  function piece(block, narratorCard) {
    if (block.covered)
      return coveredPiece(block);
    const meta = TYPE_BADGE[block.type];
    const box = el2("details", undefined, "pg-card");
    box.style.setProperty("--pg-accent", meta.color);
    const head = el2("summary");
    const badge = el2("span", meta.code, "pg-badge");
    badge.style.color = meta.color;
    badge.style.borderColor = `${meta.color}4d`;
    head.append(badge, el2("span", block.name || block.type, "pg-card-name"));
    const sub = roleSub(block.type, block.body);
    if (sub)
      head.append(el2("span", trimWords(sub, 44), "pg-card-role"));
    const dots = makeSwatchesDots(block.body);
    if (dots)
      head.append(dots);
    const whereTag = block.edited ? "edited by you" : block.type === "Notes" ? "working note" : paired(block, narratorCard) ? "short + long pair" : block.type === "Main character" || block.type === "Narrator" ? "card description" : block.type === "Scenario" ? "scenario field" : "";
    if (whereTag)
      head.append(el2("span", whereTag, "pg-card-tag"));
    const inner = el2("div", undefined, "pg-inner");
    const pre = el2("div");
    dossierBody(pre, block.type, block.body);
    const edit = el2("button", "Edit", "pg-btn pg-btn-sm");
    edit.type = "button";
    const del = el2("button", "Delete", "pg-btn pg-btn-sm");
    del.type = "button";
    const actions = el2("div", undefined, "pg-row");
    actions.append(edit, del);
    if (block.type === "First message") {
      const keep = el2("input");
      keep.type = "checkbox";
      keep.checked = block.keep !== false;
      const keepRow = el2("label");
      keepRow.append(keep, el2("span", "Use on the card"));
      keep.addEventListener("change", () => void act(() => rpc.request("keepFirst", { id: block.id, keep: keep.checked }).then((s) => {
        session = s;
      })));
      const trial = el2("button", "Test this opening", "pg-btn pg-btn-sm pg-piece-test");
      trial.onclick = () => runCheck("play", "Playtest " + block.name, block.id);
      actions.prepend(keepRow, trial);
    }
    inner.append(pre);
    if (block.type === "Main character" || block.type === "Side character") {
      characterTests(block, narratorCard, inner);
    }
    if (paired(block, narratorCard) || block.type === "Main character") {
      const preview = el2("details", undefined, "pg-preview");
      preview.append(el2("summary", "Story text preview"));
      preview.addEventListener("toggle", () => {
        if (!preview.open || preview.childElementCount > 1)
          return;
        const part = (heading, body) => preview.append(el2("p", `${heading} · ~${tokens(body)} tokens`, "pg-note"), el2("pre", body));
        if (paired(block, narratorCard)) {
          const full = entryFor(block, narratorCard, session?.blocks);
          part("Short · quiet scene", shortText(block));
          preview.append(el2("p", "Triggers · " + full.key.join(" · "), "pg-note"));
          part("Long · replaces Short", full.content);
        } else
          part("Always on", storyText(block.type, block.body));
      });
      inner.append(preview);
    }
    inner.append(actions);
    let armedDelete = null;
    del.addEventListener("click", () => {
      if (!armedDelete) {
        del.textContent = "Press again to delete";
        armedDelete = setTimeout(() => {
          armedDelete = null;
          del.textContent = "Delete";
        }, 4000);
        return;
      }
      clearTimeout(armedDelete);
      act(() => rpc.request("deleteBlock", { id: block.id }).then((s) => {
        session = s;
      }));
    });
    edit.addEventListener("click", () => {
      const area = el2("textarea");
      area.value = block.body;
      area.setAttribute("aria-label", `Edit ${block.name}`);
      const save = el2("button", "Save", "pg-btn pg-primary");
      save.type = "button";
      const cancel = el2("button", "Cancel", "pg-btn");
      cancel.type = "button";
      const editRow = el2("div", undefined, "pg-row");
      editRow.append(save, cancel);
      inner.replaceChildren(area, el2("p", "Paige will use your version from now on.", "pg-note"), editRow);
      area.focus();
      cancel.addEventListener("click", () => renderSheet());
      save.addEventListener("click", () => void act(() => rpc.request("editBlock", { id: block.id, body: area.value }).then((s) => {
        session = s;
      })));
    });
    box.append(head, inner);
    return box;
  }
  let cardList = [];
  bringButton.addEventListener("click", () => void openCards());
  async function openCards() {
    if (busy)
      return;
    if (full && layout === "split")
      app.classList.remove("pg-split");
    for (const v of Object.values(views))
      v.hidden = true;
    tabs.hidden = true;
    cardsView.hidden = false;
    cardsView.replaceChildren();
    const scroll = el2("div", undefined, "pg-scroll pg-page");
    const head = el2("h3", "Bring a card to Paige", "pg-cards-title");
    const note = el2("p", "Pick a card you’ve been playing. Paige reads the whole card and its lorebook into fresh dossiers and pins its cast on the Board, then you tell her what went wrong. What’s open now is kept in Paige’s storage.", "pg-note");
    const search = el2("input");
    search.type = "text";
    search.placeholder = "Find a card…";
    search.setAttribute("aria-label", "Find a card");
    const list = el2("div", undefined, "pg-card-list");
    list.append(el2("p", "Loading your cards…", "pg-note"));
    const cancel = el2("button", "Cancel", "pg-btn");
    cancel.type = "button";
    cancel.addEventListener("click", () => {
      applyLayout();
      show(current);
    });
    scroll.append(head, note, search, list, cancel);
    cardsView.append(scroll);
    const draw = () => {
      list.replaceChildren();
      const words = search.value.trim().toLowerCase();
      const shown = cardList.filter((c) => !words || c.name.toLowerCase().includes(words)).slice(0, 80);
      if (!shown.length)
        list.append(el2("p", cardList.length ? "No card matches that." : "You don’t have any cards yet.", "pg-note"));
      for (const card of shown) {
        const b = el2("button", undefined, "pg-card-pick");
        b.type = "button";
        b.append(el2("span", card.name, "pg-card-name"), el2("span", [card.paige ? "made with Paige" : "", card.updatedAt ? `changed ${new Date(card.updatedAt * (card.updatedAt < 1000000000000 ? 1000 : 1)).toLocaleDateString()}` : ""].filter(Boolean).join(", "), "pg-card-tag"));
        b.addEventListener("click", () => {
          list.querySelectorAll(".pg-confirm").forEach((n) => n.remove());
          const confirm = el2("div", undefined, "pg-confirm");
          const yes = el2("button", `Bring “${card.name}”`, "pg-btn pg-primary");
          yes.type = "button";
          const no = el2("button", "Not this one", "pg-btn");
          no.type = "button";
          confirm.append(yes, no);
          b.after(confirm);
          yes.focus();
          no.addEventListener("click", () => confirm.remove());
          yes.addEventListener("click", () => void act(async () => {
            yes.textContent = "Reading the card…";
            const result = await rpc.request("bringCard", { characterId: card.id });
            session = result.session;
            cardName.value = "";
            makeStatus.textContent = "";
            cast.hidden = true;
            applyLayout();
            show("chat");
            renderLog(true);
            notify(result.skipped ? `The lorebook is very big, so ${result.skipped} entries stayed out of the notebook. They’re left as they are.` : "");
          }));
        });
        list.append(b);
      }
    };
    search.addEventListener("input", draw);
    try {
      cardList = await rpc.request("listCards");
      draw();
      search.focus();
    } catch (e) {
      list.replaceChildren(el2("p", e instanceof Error ? e.message : "Couldn’t load your cards.", "pg-note"));
    }
  }
  let chats = [];
  function renderFixBar() {
    clearLore();
    const source = session?.source;
    fixBar.hidden = !source;
    if (!source)
      return;
    fixTitle.textContent = `Fixing “${source.name}”`;
    const rp = session?.roleplay;
    readBox.checked = !!rp?.on;
    chatPick.hidden = !rp?.on;
    reachPick.hidden = !rp?.on;
    loreButton.hidden = seeButton.hidden = !rp?.on;
    reachPick.value = rp?.reach ?? "recent";
    if (rp?.on && !chatPick.options.length && !fillingChats) {
      fillingChats = true;
      loadChats().then(() => {
        if (session?.roleplay)
          chatPick.value = session.roleplay.chatId;
      }).catch(() => {}).finally(() => {
        fillingChats = false;
      });
    }
    if (!rp?.on)
      readNote.textContent = "Off: Paige only knows what you tell her. On, she reads the end of one of this card’s chats with every message, which costs more.";
  }
  let fillingChats = false;
  async function loadChats() {
    chats = await rpc.request("listChats");
    chatPick.replaceChildren(...chats.map((c) => {
      const o = el2("option", `${c.name} · ${new Date(c.updatedAt * (c.updatedAt < 1000000000000 ? 1000 : 1)).toLocaleDateString()}`);
      o.value = c.id;
      return o;
    }));
  }
  async function setReading(on, chatId = "", reach = reachPick.value) {
    const result = await rpc.request("setRoleplay", { on, chatId, reach });
    session = result.session;
    renderFixBar();
    const trackers = result.cleaned === null ? " Grant Paige the regex_scripts permission in Extensions and she’ll leave out trackers the way your main chat does, so she can read further back." : result.cleaned ? " Trackers your preset leaves out of the main chat are left out here too." : "";
    const all = session.roleplay?.reach === "all" ? "all" : `the last ${result.count}`;
    if (on)
      readNote.textContent = `Paige reads ${all} messages of “${session.roleplay?.chatName}” with everything you send her: about ${result.words.toLocaleString()} more words each time.${trackers} ${session.roleplay?.reach === "recent" ? "Switch it off when she’s seen enough." : "That’s on every message, so drop back to Recent when she’s seen enough."}`;
  }
  readBox.addEventListener("change", () => void act(async () => {
    if (!readBox.checked) {
      await setReading(false);
      return;
    }
    await loadChats();
    if (!chats.length) {
      readBox.checked = false;
      readNote.textContent = "This card has no chats yet, so there’s nothing for Paige to read.";
      return;
    }
    const keep = session?.roleplay?.chatId && chats.some((c) => c.id === session.roleplay.chatId) ? session.roleplay.chatId : chats[0].id;
    chatPick.value = keep;
    await setReading(true, keep);
  }));
  chatPick.addEventListener("change", () => void act(() => setReading(true, chatPick.value)));
  reachPick.addEventListener("change", () => void act(() => setReading(true, session?.roleplay?.chatId || chatPick.value)));
  let ideasSession;
  function renderSheet() {
    if (ideasSession !== session?.id) {
      ideasSession = session?.id;
      selectNotebook(false);
      clearIdeas();
      showIdeas(false);
    }
    const open = new Set([...sheetScroll.querySelectorAll("details[data-id][open]")].map((d) => d.dataset.id));
    pieces.replaceChildren();
    notePieces.replaceChildren();
    editor.draw(session);
    continuity.draw(session ?? undefined);
    const currentKey = [session?.id, session?.source?.characterId, !!session?.retheme?.applied].join("|");
    if (rethemeKey !== currentKey) {
      rethemeKey = currentKey;
      overwriteOriginal = false;
      copyBox.checked = !!session?.retheme?.applied;
      if (copyBox.checked && session?.source)
        cardName.value = session.source.name + " (rethemed)";
    }
    const blocks = session?.blocks ?? [];
    const narratorCard = blocks.some((b) => b.type === "Narrator");
    const covered = blocks.filter((b) => b.covered && b.type !== "Notes").length, veiled = anyCovered(blocks);
    checks.hidden = veiled;
    if (veiled)
      continuity.preflight.hidden = continuity.baseline.hidden = editor.root.hidden = true;
    if (covered) {
      const bar = el2("div", undefined, "pg-coverbar");
      bar.append(el2("span", `${covered} ${covered === 1 ? "piece is" : "pieces are"} covered so you can find them out by playing. Tell Paige in Chat if something plays wrong and she’ll fix it out of sight.`), pressTwice("Uncover everything", "Press again to see it all", () => void act(() => rpc.request("uncover", { all: true }).then((s) => {
        session = s;
      }))));
      pieces.append(bar);
    }
    loadChoices();
    const privateCount = blocks.filter((b) => b.type === "Notes").length;
    noteTab.textContent = privateCount ? "Paige’s notes (" + privateCount + ")" : "Paige’s notes";
    if (!blocks.some((b) => b.type !== "Notes"))
      pieces.append(el2("p", "No dossiers pinned yet. Every piece Paige finishes lands here ready to inspect or edit.", "pg-empty"));
    for (const type of TYPE_ORDER) {
      const group = blocks.filter((b) => b.type === type && !isDecisions(b) && !isContinuity(b));
      if (!group.length)
        continue;
      const section = el2("div", undefined, "pg-group");
      section.append(el2("h3", type === "First message" ? "First messages" : type === "History" ? "History" : type === "Persona" ? "Your persona" : `${type}${group.length > 1 && type !== "Notes" ? "s" : ""}`));
      for (const block of group) {
        const node = piece(block, narratorCard);
        node.dataset.id = block.id;
        if (open.has(block.id))
          node.open = true;
        section.append(node);
      }
      (type === "Notes" ? notePieces : pieces).append(section);
    }
    if (veiled)
      boardCtrl?.render(publicBlocks(blocks), maskedNames(blocks));
    else
      boardCtrl?.render(blocks);
    makeMeterSlot.replaceChildren(renderWeightMeter(maskedNames(blocks)));
    const main = blocks.find((b) => b.type === "Narrator") ?? blocks.find((b) => b.type === "Main character");
    cardName.placeholder = main?.name || "Name the card";
    if (!cardName.value && session?.card?.name)
      cardName.value = session.card.name;
    const fixing = session?.source;
    copyRow.hidden = !fixing;
    const lookNow = lookStatus(blocks, session?.sentLooks);
    const safeName = (name) => {
      const b = blocks.find((x) => x.covered && x.name.toLowerCase() === name.toLowerCase());
      return b ? publicLabel(b, blocks) : name;
    };
    const firstTime = !fixing && !session?.card;
    looksText.textContent = firstTime ? "Also send everyone’s looks to LumiCast, so they show up in Lumi Studio ready to draw" : lookNow.added.length ? `Also send new looks to LumiCast: ${lookNow.added.map(safeName).join(", ")}` : "Also send new looks to LumiCast (none right now)";
    lookAgainText.dataset.names = firstTime ? "" : lookNow.changed.map(safeName).join(", ");
    lookAgainText.textContent = `Also re-send changed looks: ${lookNow.changed.map(safeName).join(", ")}. LumiCast makes a new profile for each and leaves the old one alone.`;
    lookAgainRow.hidden = !looks.checked || !lookAgainText.dataset.names;
    if (!fixing)
      copyBox.checked = false;
    nameField.hidden = !!fixing && !copyBox.checked;
    makeTitle.textContent = fixing ? "Save my fixes" : session?.card ? "Update my card" : "Make my card";
    makeHint.textContent = fixing ? "Puts the fixes back into the card. Only pieces that changed are saved; everything else stays as it is. A piece you delete here is switched off in the lorebook, not deleted, in case another card shares it." : "Builds your card from these dossiers: the main character goes in the description, the scenario in the scenario field, and everyone and everything else in the card’s lorebook. Kept first messages become the greetings.";
    makeButton.textContent = fixing ? copyBox.checked ? "Save the copy" : `Update “${fixing.name}”` : session?.card ? `Update “${session.card.name}”` : "Make my card";
    renderFixBar();
    renderCardPics();
    resendButton.hidden = !session?.card;
    const count = blocks.filter((b) => b.type !== "First message" && b.type !== "Notes").length;
    tabButtons.sheet.textContent = count ? `Notebook (${count})` : "Notebook";
    const hasBoardContent = blocks.some((b) => b.type === "Main character" || b.type === "Side character" || b.type === "Scenario" || b.type === "Notes" && /^(?:how they fit|cast map|the plan)$/i.test(b.name));
    tabButtons.board.replaceChildren(document.createTextNode("Board"));
    if (hasBoardContent)
      tabButtons.board.append(el2("span", undefined, "pg-tab-dot"));
  }
  function renderUnsaved(blocks) {
    const lines = [];
    const last = [...session?.turns ?? []].reverse().find((t) => t.role === "assistant" && !t.review);
    const warn = !!last?.cut && (!!last.cut.lost || last.cut.why !== "stopped");
    if (dirty || continuity.dirty)
      lines.push("Save or cancel your changes in Paige’s notes first.");
    if (warn)
      lines.push("A reply ended early. Check for any missing pieces before saving.");
    const cardPieces = blocks.filter((b) => !NOTE_TYPES.includes(b.type));
    const pendingBlocks = session?.source ? cardPieces.filter(changed) : session?.card ? cardPieces.filter((b) => b.updatedAt > session.card.savedAt) : [];
    if (pendingBlocks.length)
      lines.push(`Not on the card yet: ${[...new Set(pendingBlocks.map((b) => publicLabel(b, blocks)))].join(", ")}.`);
    else if (session?.card || session?.source)
      lines.push("Everything in the notebook is on the card.");
    unsaved.textContent = lines.join(`
`);
    unsaved.hidden = !lines.length;
    unsaved.dataset.warn = String(warn);
  }
  function update() {
    const working = busy || remoteBusy;
    continuity.update(working, dirty);
    renderUnsaved(session?.blocks ?? []);
    editor.update(working || dirty || continuity.dirty);
    copyBox.disabled = working;
    ideaStart.disabled = working;
    moreOpenings.disabled = working || dirty || continuity.dirty || !session?.blocks.some((b) => ["Main character", "Narrator", "Scenario", "Side character"].includes(b.type));
    for (const button of pieces.querySelectorAll(".pg-piece-test"))
      button.disabled = working || dirty || continuity.dirty || button.dataset.invalid === "true";
    saveChoices.disabled = working || !dirty;
    cancelChoices.disabled = working;
    choices.disabled = working;
    keepCast.disabled = working;
    for (const [kind, button] of reviewButtons) {
      button.hidden = kind === "learn" && !session?.roleplay?.on;
      button.disabled = working || dirty || continuity.dirty || !session?.blocks.some((b) => b.type !== "Notes");
    }
    sendButton.hidden = working && !!streaming;
    stopButton.hidden = !(working && (streaming || remoteBusy));
    sendButton.disabled = working;
    box.disabled = false;
    for (const b of chips.querySelectorAll("button"))
      b.disabled = working;
    for (const b of commandButtons)
      b.hidden = session?.mode === "surprise" && b.dataset.command !== "you decide";
    const stage = session ? buildStage(session) : "none";
    buildBar.hidden = stage === "none";
    buildButton.disabled = working || dirty || continuity.dirty;
    const say = { none: ["", ""], ready: ["Happy with day one? Paige builds everything else out of sight.", "Build the rest"], partial: ["The build isn’t finished. What’s done is saved.", "Finish building"], check: [session?.build?.checkedAt ? "Something changed since the last check." : "Everything’s written. It still needs checking against day one.", "Check it against day one"], done: ["Built and checked against day one.", "Go to Make my card"] }[stage];
    buildText.textContent = say[0];
    buildButton.textContent = say[1];
    const retry = session?.turns.slice().reverse().find((t) => t.role === "user");
    const count = retry?.moments ? retry.moments.length : retry?.sequence ? storyCalls(retry.sequence) : retry?.review === "character" ? 2 : retry?.review === "play" ? 1 : 0;
    retryButton.textContent = count ? "↻ Retry (" + count + " story + 1 review)" : "↻ Retry";
    retryButton.disabled = working || continuity.dirty || !retry;
    const recap = log.querySelector(".pg-recap");
    if (recap)
      recap.disabled = working;
    modeButtons.forEach((b, i) => b.setAttribute("aria-pressed", String((session?.mode ?? "full") === MODES[i][0])));
    makeButton.disabled = working || dirty || continuity.dirty || !session?.source && !session?.blocks.some((b) => b.type !== "First message" && b.type !== "Notes");
    bringButton.disabled = working;
    readBox.disabled = working;
    chatPick.disabled = working;
    resendButton.disabled = working || !!castTimer;
    saveSettings.disabled = working;
    startOver.disabled = working;
    saveBackup.disabled = working;
    loadBackup.disabled = working;
    confirmLoad.disabled = working;
  }
  function render() {
    renderLog();
    renderSheet();
    update();
  }
  async function load() {
    snapshot = await rpc.request("snapshot");
    if (closed)
      return;
    session = snapshot.session;
    remoteBusy = snapshot.busy;
    connection.replaceChildren(el2("option", "Pick a connection"));
    connection.firstChild.value = "";
    for (const c of snapshot.connections) {
      const o = el2("option", `${c.name} · ${c.model}`);
      o.value = c.id;
      connection.append(o);
    }
    connection.value = snapshot.settings.connectionId;
    thinking.value = snapshot.settings.thinking;
    presetPick.replaceChildren(el2("option", snapshot.defaultPreset ? `${snapshot.defaultPreset.name || "Unnamed"} (on my default connection)` : "The one on my default connection"));
    presetPick.firstChild.value = "";
    for (const p of snapshot.presets) {
      const o = el2("option", p.name);
      o.value = p.id;
      presetPick.append(o);
    }
    storyConnection.replaceChildren(el2("option", "Same as Paige"));
    storyConnection.firstChild.value = "";
    for (const option of [...connection.options].slice(1))
      storyConnection.append(option.cloneNode(true));
    const preserve = (select, value) => {
      if (value && ![...select.options].some((o) => o.value === value)) {
        const missing = el2("option", "Unavailable · choose another");
        missing.value = value;
        select.append(missing);
      }
      select.value = value;
    };
    preserve(storyConnection, snapshot.settings.storyConnectionId || "");
    preserve(presetPick, snapshot.settings.presetId);
    playMode.value = snapshot.settings.playMode ?? (snapshot.settings.presetId ? "preset" : snapshot.permissions.presets ? "active" : "quick");
    pov.value = snapshot.settings.perspective;
    aboutMe.value = snapshot.settings.aboutMe;
    countAbout();
    showPov();
    renderLog(true);
    renderSheet();
    update();
    const missing = ["generation", "characters", "world_books"].filter((p) => !snapshot.permissions[p]).map((p) => p.replace("_", " "));
    if (!snapshot.settings.connectionId) {
      show("settings");
      settingsNotify("Pick the model connection Paige should use, then save.");
    }
    if (missing.length)
      notify(`Paige needs these permissions in Extensions: ${missing.join(", ")}.`, true);
  }
  let start = "chat";
  try {
    const saved = localStorage.getItem("paige.tab");
    if (saved === "board" || saved === "sheet" || saved === "settings")
      start = saved;
  } catch {}
  show(start);
  busy = true;
  update();
  load().catch((e) => notify(e instanceof Error ? e.message : "Paige couldn’t load.", true)).finally(() => {
    busy = false;
    if (!closed)
      update();
  });
  return () => {
    closed = true;
    lookingUp?.abort();
    stopCast();
    document.removeEventListener("keydown", onKey);
    offActivate();
    const openModal = modal;
    modal = null;
    openModal?.dismiss();
    view?.removeEventListener("resize", fitSoon);
    view?.removeEventListener("scroll", fit);
    window.removeEventListener("resize", fitSoon);
    window.removeEventListener("lumiverse:keyboard-viewport", fitSoon);
    seen?.disconnect();
    fitTimers.forEach(clearTimeout);
    if (castTimer)
      clearInterval(castTimer);
    if (armed)
      clearTimeout(armed);
    rpc.destroy();
    removeStyle();
    tab.destroy();
  };
}
async function shrink(file) {
  const source = URL.createObjectURL(file);
  try {
    const img = new Image;
    img.src = source;
    await img.decode();
    const scale = Math.min(1, 1280 / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const url = canvas.toDataURL("image/jpeg", 0.86);
    return { data: url.slice(url.indexOf(",") + 1), mime: "image/jpeg", url };
  } finally {
    URL.revokeObjectURL(source);
  }
}
export {
  createRpc,
  setup
};
