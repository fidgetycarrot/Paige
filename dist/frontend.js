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
var tokens = (text) => Math.round(text.length / 4);
function cardSize(blocks) {
  const size = { always: 0, people: 0, lore: 0 };
  const narratorCard = blocks.some((b) => b.type === "Narrator");
  const mains = blocks.filter((b) => b.type === "Main character");
  for (const b of blocks) {
    const t = tokens(storyText(b.type, b.body));
    if (b.type === "Narrator" || b.type === "Scenario" || b.type === "Card field" || b.type === "Persona")
      size.always += t;
    else if (b.type === "Main character") {
      if (!narratorCard && (b.source?.field === "description" || mains.length === 1 || b === mains[0]))
        size.always += t;
      else if (narratorCard)
        size.people += t;
      else
        size.always += t;
    } else if (b.type === "Side character")
      size.people += t;
    else if (b.type === "Lore") {
      if (fieldOf(b.body, "Trigger words").trim().toLowerCase() === "(always on)")
        size.always += t;
      else
        size.lore += t;
    } else if (LORE_TYPES.includes(b.type))
      size.lore += t;
  }
  for (const b of blocks)
    if (paired(b, narratorCard))
      size.always += tokens(shortText(b));
  return size;
}
function sizeLine(size) {
  const k = (n) => n >= 1000 ? `${(n / 1000).toFixed(1).replace(/\.0$/, "")}k` : String(n);
  const parts = [`about ${k(size.always)} tokens always on`];
  if (size.people)
    parts.push(`${k(size.people)} more when the people come up`);
  if (size.lore)
    parts.push(`${k(size.lore)} more lore when it comes up`);
  return parts.join(", ");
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
  const why = check.leads > CAST_LIMIT.leads || check.sides > CAST_LIMIT.sides ? `Big cast: ${who}. Cards play best with one lead and a couple of side characters.` : `Heavy cast: on a narrator card everyone loads most turns, and this cast comes past about 6k tokens.`;
  const names = check.cut.length > 1 ? `${check.cut.slice(0, -1).join(", ")} and ${check.cut[check.cut.length - 1]}` : check.cut[0];
  return check.cut.length ? `${why} Cut or fold into someone else first: ${names} (fewest ties to the rest).` : why;
}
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
    const withUser = fieldOf(b.body, "With {{user}}");
    if (withUser)
      lines.push(`With {{user}}: ${clause(withUser)}`);
    const look = section("look").replace(/\s+/g, " ").trim();
    if (look)
      lines.push(`Look: ${look}`);
  }
  return `${SHORT_LABEL}
${lines.join(`
`)}`;
}

// src/contracts.ts
var ABOUT_MAX = 1500;
var REACHES = ["recent", "more", "lots", "all"];
var REACH_NAMES = { recent: "Recent", more: "More", lots: "A lot", all: "Whole chat" };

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

// src/font.ts
var MARKER_WOFF2 = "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";

// src/fix.ts
var ENTRY_TYPES = ["Side character", "Lore", ...LORE_TYPES];
var changed = (b) => b.origin === undefined || withoutAddedName(b) !== withoutAddedName({ ...b, body: b.origin });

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
function el(tag, content, className) {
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
      target.append(el("strong", part.slice(2, -2)));
    else if (/^\*[^*]+\*$/.test(part))
      target.append(el("em", part.slice(1, -1)));
    else if (/^`[^`]+`$/.test(part))
      target.append(el("code", part.slice(1, -1)));
    else if (/^https?:\/\//.test(part)) {
      const a = el("a", part);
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
      const ul = el("ul");
      for (const l of lines) {
        const li = el("li");
        inline(li, l.replace(/^\s*[-*•]\s+/, ""));
        ul.append(li);
      }
      target.append(ul);
      continue;
    }
    const p = el("p");
    lines.forEach((l, i) => {
      if (i)
        p.append(el("br"));
      inline(p, l.replace(/^#{1,4}\s+/, ""));
    });
    target.append(p);
  }
}
function sheetBody(target, body, skipName = true) {
  const sheet = el("div", undefined, "pg-form");
  let list = null;
  for (const raw of body.replace(/\r/g, "").split(`
`)) {
    const line = raw.trim();
    if (!line) {
      list = null;
      continue;
    }
    const heading = /^#{1,4}\s+(.+)$/.exec(line);
    if (heading) {
      sheet.append(el("h4", heading[1].replace(/[*_]+/g, "")));
      list = null;
      continue;
    }
    const bullet = /^[-*•]\s+(.+)$/.exec(line);
    if (bullet) {
      if (!list) {
        list = el("ul");
        sheet.append(list);
      }
      const li = el("li");
      inline(li, bullet[1]);
      list.append(li);
      continue;
    }
    list = null;
    const field = /^([^:]{1,40}):\s*(.*)$/.exec(line);
    if (field && !/[.!?"“]/.test(field[1])) {
      if (skipName && /^name$/i.test(field[1].trim()))
        continue;
      const row = el("div", undefined, "pg-field-row");
      row.append(el("span", field[1].replace(/[*_]+/g, ""), "pg-label"));
      const value = el("span");
      inline(value, field[2]);
      row.append(value);
      sheet.append(row);
      continue;
    }
    const p = el("p");
    inline(p, line);
    sheet.append(p);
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
function dryRunBox(what, live) {
  const box = el("div", undefined, "pg-ooc");
  const head = el("div", undefined, "pg-ooc-head");
  const go = el("button", "Send it", "pg-btn pg-primary");
  go.type = "button";
  go.disabled = live;
  head.append(el("span", "Paige wants another look at what your model sees"), go);
  go.addEventListener("click", () => askForDryRun?.(what));
  box.append(head, el("p", what, "pg-note"));
  return box;
}
function oocBox(note) {
  const box = el("div", undefined, "pg-ooc");
  const head = el("div", undefined, "pg-ooc-head");
  const copy = el("button", "Copy", "pg-btn");
  copy.type = "button";
  head.append(el("span", "For your roleplay chat"), copy);
  const text = el("pre", note, "pg-pre");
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
function ticket(type, body, tag = "in your notebook") {
  const box = el("details", undefined, "pg-card");
  const name = type === "Scenario" || type === "First message" ? "" : (/^\s*[*_]*Name[*_]*\s*:\s*(.+)$/im.exec(body)?.[1] ?? "").replace(/[*_]+/g, "").trim();
  const head = el("summary");
  head.append(el("span", type, "pg-card-type"), el("span", name || (type === "First message" ? body.trim().split(`
`)[0].slice(0, 70) : ""), "pg-card-name"), el("span", tag, "pg-card-tag"));
  const inner = el("div", undefined, "pg-inner");
  sheetBody(inner, body.trim());
  box.append(head, inner);
  return box;
}
function message(target, text, live = false) {
  const fences = /(^|\n)[ \t]*(```+|~~~+)([^\n]*)\n([\s\S]*?)(?:\n[ \t]*\2[ \t]*(?=\n|$)|$)/g;
  let at = 0;
  for (const m of text.matchAll(fences)) {
    prose(target, text.slice(at, m.index + m[1].length));
    at = m.index + m[0].length;
    const info = m[3].trim();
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
      type = first >= 0 ? labelOf(lines[first]) : null;
      if (type)
        body = lines.slice(first + 1).join(`
`);
    }
    const open = !/\n[ \t]*(```+|~~~+)[ \t]*$/.test(m[0]);
    target.append(type ? ticket(type, body, open ? live ? "writing…" : "not finished, not saved" : "in your notebook") : el("pre", body, "pg-pre"));
  }
  prose(target, text.slice(at));
}
var STYLES = `
@font-face{font-family:'Paige Marker';src:url(data:font/woff2;base64,${MARKER_WOFF2}) format('woff2');font-display:swap}
.pg-app{--pg-paper:#1d1a25;--pg-desk:#14121a;--pg-rule:#a99ccc1c;--pg-margin:#ff7a9a55;--pg-ink:#ebe5f4;--pg-pencil:#a39bb5;--pg-violet:#b583ff;--pg-violet-ink:#1c1029;--pg-note:#dccbff;--pg-note-ink:#24192f;--pg-card:#272331;--pg-edge:#ffffff14;--pg-hand:'Paige Marker','Marker Felt','Bradley Hand',cursive;--pg-row:26px;--pg-m:46px;
  box-sizing:border-box;font-size:15px;line-height:var(--pg-row);color:var(--pg-ink);display:flex;flex-direction:column;height:100%;min-height:520px;max-width:820px;margin:0 auto;background:var(--pg-desk)}
.pg-app *{box-sizing:border-box}
.pg-top{display:flex;align-items:center;gap:12px;padding:14px 18px 4px}
.pg-title{font:400 34px/1 var(--pg-hand);color:var(--pg-violet);margin:0;position:relative;padding-top:8px;transform:rotate(-2deg);transform-origin:left center}
.pg-crown{position:absolute;left:-4px;top:-6px;width:22px;height:16px;transform:rotate(-14deg)}
.pg-sub{color:var(--pg-pencil);font-size:13px;line-height:1.4;margin:0}
/* The tagline only has room in full screen. */
.pg-app:not(.pg-full) .pg-sub{display:none}
.pg-top .pg-full-btn{white-space:nowrap}
.pg-app:not(.pg-full) .pg-full-btn:not(.pg-bring):not(.pg-new) span{display:none}
.pg-top{flex-wrap:wrap;row-gap:8px}
.pg-app:not(.pg-full) .pg-top{gap:8px;padding-right:12px}.pg-app:not(.pg-full) .pg-top .pg-full-btn{padding:5px 8px;gap:5px}.pg-app:not(.pg-full) .pg-new~.pg-full-btn{margin-left:6px}
/* Divider tabs that stick up from the top of the page. */
.pg-tabs{display:flex;gap:4px;padding:8px 14px 0;align-items:flex-end}
.pg-tabs button{background:#ffffff0a;border:1px solid var(--pg-edge);border-bottom:0;border-radius:9px 9px 0 0;color:var(--pg-pencil);padding:6px 14px 5px;font:inherit;font-size:14px;line-height:1.3;cursor:pointer}
.pg-tabs button[aria-selected=true]{background:var(--pg-paper);color:var(--pg-ink);font-weight:600;padding-bottom:8px;margin-bottom:-1px;position:relative;z-index:1}
.pg-view{flex:1;min-height:0;display:flex;flex-direction:column;background:var(--pg-paper);border-top:1px solid var(--pg-edge)}
.pg-view[hidden]{display:none!important}
/* The page: faint rules every line, and the margin line. The rules scroll with the writing. */
.pg-page{background:linear-gradient(90deg,transparent calc(var(--pg-m) - 1px),var(--pg-margin) calc(var(--pg-m) - 1px) var(--pg-m),transparent var(--pg-m)),repeating-linear-gradient(transparent 0 calc(var(--pg-row) - 1px),var(--pg-rule) calc(var(--pg-row) - 1px) var(--pg-row)),var(--pg-paper);background-attachment:local}
.pg-log{flex:1;min-height:0;overflow-y:auto;padding:var(--pg-row) 18px var(--pg-row) calc(var(--pg-m) + 14px);position:relative}
.pg-msg{margin:0 0 var(--pg-row);position:relative}
.pg-paige{padding-right:26px}
.pg-del{position:absolute;top:0;right:0;display:inline-flex;align-items:center;gap:4px;min-width:24px;height:24px;padding:0 4px;border:0;border-radius:6px;background:transparent;color:var(--pg-pencil);font:inherit;font-size:12px;cursor:pointer;opacity:.45}
.pg-user .pg-del{top:-10px;right:-10px;background:var(--pg-paper);border:1px solid var(--pg-edge);border-radius:12px;opacity:.7}
.pg-del svg{width:14px;height:14px}
.pg-del[data-armed]{opacity:1;color:#ffc9b8;background:#5a2a2a;border-color:#ffc9b8}
@media (hover:hover){.pg-del{opacity:0}.pg-msg:hover .pg-del,.pg-del:focus-visible{opacity:.8}.pg-del[data-armed]{opacity:1}}
.pg-msg p{margin:0 0 var(--pg-row)}.pg-msg>p:last-child,.pg-msg>ul:last-child{margin-bottom:0}.pg-msg ul{margin:0 0 var(--pg-row);padding-left:20px}
.pg-paige em{color:var(--pg-pencil)}
.pg-paige strong{color:#fff;background:linear-gradient(transparent 58%,#b583ff40 58%)}
.pg-msg code{background:#ffffff10;border-radius:4px;padding:0 5px;font-size:.92em}
.pg-msg a{color:var(--pg-violet)}
/* Your answers: a note stuck onto the page. */
.pg-user{width:fit-content;max-width:84%;margin-left:auto;background:var(--pg-note);color:var(--pg-note-ink);padding:9px 14px 11px;line-height:1.5;border-radius:2px 2px 2px 12px;white-space:pre-wrap;overflow-wrap:anywhere;box-shadow:0 2px 0 #00000055;transform:rotate(var(--pg-tilt,.5deg))}
.pg-pre{white-space:pre-wrap;overflow-wrap:anywhere;font:13px/1.6 ui-monospace,SFMono-Regular,Menlo,monospace;margin:0}
.pg-pre{background:#ffffff08;border-radius:6px;padding:0 12px;margin:0 0 var(--pg-row);line-height:var(--pg-row)}
/* A finished piece: an index card taped in. */
.pg-card{position:relative;background:var(--pg-card);border-radius:4px;border-top:3px solid var(--pg-margin);margin:6px 0 var(--pg-row);box-shadow:0 1px 0 #00000066}
.pg-card::before{content:'';position:absolute;top:-10px;left:50%;width:58px;height:16px;margin-left:-29px;background:#ffffff1c;transform:rotate(-3deg);border-radius:1px}
.pg-card summary{display:flex;gap:10px;align-items:baseline;padding:10px 14px;cursor:pointer;list-style:none;flex-wrap:wrap;line-height:1.4}
.pg-card summary::-webkit-details-marker{display:none}
.pg-card-type{font:400 15px/1.3 var(--pg-hand);color:var(--pg-violet)}
.pg-card-name{flex:1;min-width:0;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.pg-card-tag{font-size:12px;color:var(--pg-pencil)}
.pg-card summary::after{content:'›';color:var(--pg-pencil);transition:transform .15s}
.pg-card[open] summary::after{transform:rotate(90deg)}
.pg-saved{font-size:12px;line-height:1.5;color:var(--pg-pencil);margin-top:6px}
.pg-usage{font-size:11px;line-height:1.4;color:var(--pg-pencil);opacity:.7;margin-top:4px;font-variant-numeric:tabular-nums}
.pg-cut{font-size:13px;line-height:1.5;margin-top:8px;padding:8px 10px;border-radius:6px;border:1px solid #ff9a7a66;background:#ff9a7a14;color:#ffc9b8;display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.pg-cut span{flex:1;min-width:180px}
.pg-ooc{margin:10px 0;border:1px solid var(--pg-edge);border-left:3px solid var(--pg-violet);border-radius:8px;padding:8px 10px;background:#ffffff08}
.pg-ooc-head{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:12px;color:var(--pg-pencil);margin-bottom:6px}
.pg-ooc .pg-pre{margin:0;white-space:pre-wrap}
.pg-dry-chip{font-size:12px;color:var(--pg-pencil);border:1px dashed var(--pg-edge);border-radius:6px;padding:4px 8px;margin-bottom:6px;display:inline-block}
.pg-remember{font-size:13px;line-height:1.5;margin-top:8px;padding:8px 10px;border-radius:6px;border:1px dashed #b583ff66;background:#b583ff10;display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.pg-remember span{flex:1;min-width:180px}.pg-remember[data-done=true]{color:var(--pg-pencil);border-style:solid;border-color:var(--pg-edge);background:none}
.pg-about{width:100%;font:inherit;font-size:14px;line-height:1.5;resize:vertical}.pg-count{display:block;text-align:right}
.pg-unsaved{font-size:13px;line-height:1.5;white-space:pre-wrap;margin:4px 0 8px;color:var(--pg-pencil)}
.pg-unsaved[data-warn=true]{color:#ffc9b8}
.pg-working{display:flex;align-items:center;gap:8px;color:var(--pg-pencil);font:400 16px/var(--pg-row) var(--pg-hand)}
.pg-working svg{width:20px;height:20px;color:var(--pg-violet)}
/* The bottom of the page, where you write. */
.pg-compose{border-top:1px solid var(--pg-edge);padding:10px 18px max(14px,env(safe-area-inset-bottom));background:var(--pg-desk);line-height:1.4}.pg-app.pg-typing .pg-compose{padding-bottom:10px}
.pg-chips{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px;align-items:center}
.pg-chips button{border:1px dashed #a99ccc55;background:none;color:var(--pg-ink);border-radius:6px;padding:2px 10px;font:inherit;font-size:13px;cursor:pointer}
.pg-chips button:hover:not(:disabled){border-style:solid;border-color:var(--pg-violet)}
.pg-mode{margin-left:auto;display:flex;border:1px solid var(--pg-edge);border-radius:7px;overflow:hidden;font-size:12px}
.pg-app .pg-mode button{border:0;border-radius:0;padding:3px 10px;color:var(--pg-pencil)}
.pg-app .pg-mode button[aria-pressed=true]{background:var(--pg-violet);color:var(--pg-violet-ink);font-weight:600}
.pg-row{display:flex;gap:8px;align-items:flex-end;flex-wrap:wrap}
.pg-app textarea,.pg-app input[type=text],.pg-app select{width:100%;border:1px solid var(--pg-edge);border-radius:8px;background:var(--pg-paper);color:inherit;padding:10px 12px;font:inherit;line-height:1.45}
.pg-app textarea:focus,.pg-app input[type=text]:focus,.pg-app select:focus{border-color:var(--pg-violet);outline:none}
.pg-inputbar{display:flex;align-items:flex-end;gap:2px;border:1px solid var(--pg-edge);border-radius:14px;background:var(--pg-paper);padding:3px}
.pg-inputbar:focus-within{border-color:var(--pg-violet)}
.pg-app .pg-inputbar textarea{flex:1;min-width:0;resize:none;min-height:40px;max-height:180px;border:0;background:none;padding:9px 6px}
.pg-app .pg-inputbar textarea:focus{border:0}
.pg-app .pg-icon-btn{flex:none;width:40px;height:40px;padding:0;border:0;border-radius:11px;background:none;color:var(--pg-pencil);display:inline-flex;align-items:center;justify-content:center;cursor:pointer}
.pg-app .pg-icon-btn svg{width:21px;height:21px}
.pg-app .pg-icon-btn:hover:not(:disabled){color:var(--pg-ink);background:#ffffff0d}
.pg-app .pg-icon-btn.pg-send{background:var(--pg-violet);color:var(--pg-violet-ink)}
.pg-app .pg-icon-btn.pg-send:disabled{opacity:.45;cursor:default}
.pg-app .pg-icon-btn.pg-stop{background:#ffffff14;color:var(--pg-ink)}
.pg-app .pg-icon-btn[hidden]{display:none}
.pg-chips button.pg-retry{border-style:solid;border-color:var(--pg-edge);color:var(--pg-pencil)}
/* While a phone keyboard is up, the shortcuts and the fixing bar step aside so the chat and the box have room. */
.pg-app.pg-typing .pg-chips,.pg-app.pg-typing .pg-fixbar{display:none}
.pg-pending{display:flex;align-items:center;gap:10px;margin-bottom:8px;font-size:13px;color:var(--pg-pencil)}
.pg-pending img{width:56px;height:56px;object-fit:cover;border-radius:6px;border:1px solid var(--pg-edge)}
.pg-msg .pg-pic{display:block;max-width:min(240px,100%);max-height:240px;border-radius:6px;margin-bottom:6px;object-fit:contain}
.pg-msg .pg-pic:only-child{margin-bottom:0}
.pg-dropping .pg-compose{outline:2px dashed var(--pg-violet);outline-offset:-4px}
.pg-card-pics{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.pg-card-pics button{padding:3px;border:2px solid transparent;border-radius:8px;background:none;color:inherit;font:inherit;cursor:pointer}
.pg-card-pics button[aria-pressed=true]{border-color:var(--pg-violet)}
.pg-card-pics button.pg-none{padding:6px 12px;border:1px solid var(--pg-edge)}.pg-card-pics button.pg-none[aria-pressed=true]{border:2px solid var(--pg-violet)}
.pg-card-pics img{display:block;width:56px;height:56px;object-fit:cover;border-radius:5px}
.pg-app button.pg-btn{border:1px solid var(--pg-edge);border-radius:8px;background:#ffffff0a;color:inherit;padding:9px 15px;font:inherit;line-height:1.4;cursor:pointer;white-space:nowrap}
.pg-app button.pg-primary{background:var(--pg-violet);border-color:var(--pg-violet);color:var(--pg-violet-ink);font-weight:650}
.pg-app button:disabled{opacity:.45;cursor:default}
.pg-app :focus-visible{outline:2px solid var(--pg-violet);outline-offset:2px}
.pg-status{font-size:13px;line-height:1.5;color:var(--pg-pencil);min-height:20px;margin-top:6px;white-space:pre-wrap}
.pg-status:empty{min-height:0;margin:0}
.pg-status[data-error=true]{color:#ff9db1}
.pg-scroll{flex:1;min-height:0;overflow-y:auto;padding:var(--pg-row) 18px calc(var(--pg-row) * 2) calc(var(--pg-m) + 14px);line-height:1.5}
.pg-group{margin-bottom:28px}
.pg-group h3{font:400 20px/1.2 var(--pg-hand);color:var(--pg-violet);margin:0 0 14px;transform:rotate(-1deg);transform-origin:left}
.pg-card .pg-inner{padding:0 14px 14px;border-top:1px dashed var(--pg-edge)}
.pg-form{padding:12px 0 2px;line-height:1.5}
.pg-form h4{font:400 16px/1.3 var(--pg-hand);color:var(--pg-violet);margin:16px 0 6px}.pg-form h4:first-child{margin-top:2px}
.pg-field-row{display:grid;grid-template-columns:minmax(90px,150px) 1fr;gap:12px;padding:3px 0;border-bottom:1px solid var(--pg-rule)}
.pg-label{color:var(--pg-pencil);font-size:13px;padding-top:1px}
.pg-form ul{margin:4px 0;padding-left:20px}.pg-form p{margin:6px 0}
@media (max-width:480px){.pg-field-row{grid-template-columns:1fr;gap:0}.pg-label{font-size:12px}}
.pg-card .pg-inner textarea{min-height:300px;margin-top:12px;font-size:14px;line-height:1.55}
.pg-inner>.pg-row{margin-top:12px}.pg-card label{display:flex;gap:8px;align-items:center;font-size:13px;margin-right:auto}
.pg-note{font-size:12px;line-height:1.5;color:var(--pg-pencil)}
/* Make my card: the page you tear out at the end. */
.pg-make{margin-top:34px;padding-top:22px;border-top:2px dashed #a99ccc55;position:relative}
.pg-new{margin-left:auto}.pg-new~.pg-bring{margin-left:8px}.pg-new[data-armed=true]{color:#ffc9b8;border-color:#ff9a7a99}
.pg-bring~.pg-full-btn,.pg-bring~.pg-layout{margin-left:8px}
.pg-fixbar{padding:8px 18px;border-bottom:1px solid var(--pg-edge);background:var(--pg-desk);line-height:1.4}
.pg-fix-line{display:flex;gap:12px;align-items:center;flex-wrap:wrap}
.pg-fix-title{font:400 17px/1.2 var(--pg-hand);color:var(--pg-violet);margin-right:auto}
.pg-fix-read{display:flex;gap:7px;align-items:center;font-size:13px;cursor:pointer}
.pg-fix-read input{accent-color:var(--pg-violet)}
.pg-app .pg-fixbar select{width:auto;max-width:240px;padding:4px 8px;font-size:13px}
.pg-fix-note{margin-top:4px}
.pg-cards-title{font:400 24px/1.2 var(--pg-hand);color:var(--pg-violet);margin:0 0 6px;transform:rotate(-1deg);transform-origin:left}
.pg-card-list{display:flex;flex-direction:column;gap:6px;margin:14px 0 18px}
.pg-card-pick{display:flex;flex-direction:column;align-items:flex-start;gap:2px;text-align:left;background:var(--pg-card);border:1px solid var(--pg-edge);border-left:3px solid var(--pg-margin);border-radius:4px;color:var(--pg-ink);padding:9px 12px;font:inherit;cursor:pointer;line-height:1.35}
.pg-card-pick:hover{border-color:var(--pg-violet)}
.pg-confirm{display:flex;gap:8px;flex-wrap:wrap;padding:4px 0 8px 12px}
.pg-pov-found{flex:1;min-width:200px;align-self:center}
.pg-pick{border:1px dashed var(--pg-edge);border-radius:8px;padding:4px 14px 12px;margin:12px 0}
.pg-cast{margin-top:14px;border-left:3px solid var(--pg-violet);padding:4px 0 4px 14px;line-height:1.45}
.pg-cast-head{display:flex;align-items:center;gap:8px;margin-bottom:8px}
.pg-cast-clock{margin-left:auto;color:var(--pg-pencil);font-variant-numeric:tabular-nums;font-size:13px}
.pg-pulse{width:9px;height:9px;border-radius:50%;background:var(--pg-violet);flex-shrink:0}
.pg-cast-row{display:flex;gap:10px;padding:4px 0}
.pg-cast-mark{width:16px;text-align:center;flex-shrink:0}
.pg-cast-row>div{display:flex;flex-direction:column;min-width:0}
.pg-cast-name{font-weight:600}
.pg-cast-detail{font-size:13px;color:var(--pg-pencil);overflow-wrap:anywhere}
.pg-ok .pg-cast-mark{color:#8fdca2}.pg-bad .pg-cast-mark,.pg-bad .pg-cast-detail{color:#ff9db1}.pg-now .pg-cast-mark{color:var(--pg-violet)}.pg-wait{opacity:.6}
.pg-cast-warn{font-size:13px;color:#f0b866;margin:8px 0 0}
.pg-make::before{content:'✂';position:absolute;top:-15px;left:-4px;font-size:18px;color:var(--pg-pencil);background:var(--pg-paper);padding:0 6px}
.pg-make h3{font:400 24px/1.2 var(--pg-hand);color:var(--pg-violet);margin:0 0 6px;transform:rotate(-1deg);transform-origin:left}
.pg-field{display:flex;flex-direction:column;gap:6px;margin:14px 0}
.pg-field>span{font-size:13px;font-weight:600}
.pg-check{display:flex;gap:9px;align-items:flex-start;margin:14px 0;font-size:14px}
.pg-check input{margin-top:3px;accent-color:var(--pg-violet)}
.pg-empty{color:var(--pg-pencil);padding:10px 0 20px;font:400 18px/1.4 var(--pg-hand)}
.pg-app hr{border:0;border-top:1px dashed var(--pg-edge);margin:22px 0}
.pg-credit{margin-top:22px}
.pg-app [hidden]{display:none!important}
.pg-full-btn{margin-left:auto;display:flex;align-items:center;gap:6px;background:none;border:1px solid var(--pg-edge);border-radius:8px;color:var(--pg-pencil);padding:5px 10px;font:inherit;font-size:13px;line-height:1.3;cursor:pointer;flex-shrink:0}
.pg-full-btn:hover{color:var(--pg-ink);border-color:var(--pg-violet)}
.pg-full-btn svg{width:16px;height:16px}
/* Full screen: Paige over the whole window, with a comfortable reading width and a little bigger type. */
.pg-panes{flex:1;min-height:0;display:flex;flex-direction:column}
.pg-layout{display:flex;border:1px solid var(--pg-edge);border-radius:8px;overflow:hidden;font-size:13px;margin-left:auto;flex-shrink:0}
.pg-layout button{background:none;border:0;color:var(--pg-pencil);padding:5px 10px;font:inherit;cursor:pointer;line-height:1.3}
.pg-layout button[aria-pressed=true]{background:var(--pg-violet);color:var(--pg-violet-ink);font-weight:600}
.pg-layout+.pg-full-btn{margin-left:8px}
/* Side by side: chat (or settings) on the left, the notebook on the right. */
.pg-app.pg-full.pg-split,.pg-app.pg-full.pg-wide{max-width:none;border:0}
.pg-app.pg-split .pg-panes{display:grid;grid-template-columns:minmax(0,1.35fr) minmax(320px,1fr)}
.pg-app.pg-split .pg-panes>.pg-view{min-height:0}
.pg-app.pg-split #pg-sheet-view{border-left:1px solid var(--pg-edge)}
.pg-app.pg-split .pg-panes>.pg-view:not([hidden]){grid-row:1}
.pg-app.pg-full{width:100%;max-width:900px;font-size:16px;--pg-row:28px;--pg-m:56px;border-left:1px solid var(--pg-edge);border-right:1px solid var(--pg-edge)}
.pg-app.pg-full .pg-top{padding-top:18px}
.pg-app.pg-full .pg-title{font-size:40px}
.pg-app.pg-typing .pg-top{display:none}.pg-app.pg-typing .pg-tabs{padding-top:6px}
@media (max-width:759px){.pg-full-btn:not(.pg-bring):not(.pg-new){display:none}}
@media (max-width:480px){.pg-bring,.pg-new{padding:5px 8px}.pg-fixbar{padding:8px 12px}}
@media (max-width:480px){.pg-app{--pg-m:26px}.pg-top{padding:12px 14px 2px}.pg-sub{display:none}.pg-log{padding-right:14px;padding-left:calc(var(--pg-m) + 10px)}.pg-scroll{padding-right:14px;padding-left:calc(var(--pg-m) + 10px)}.pg-compose{padding:8px 12px max(12px,env(safe-area-inset-bottom))}.pg-tabs{padding:6px 10px 0}.pg-mode{margin-left:0}}
@media (prefers-reduced-motion:no-preference){.pg-pulse{animation:pg-pulse 1.2s ease-in-out infinite}@keyframes pg-pulse{50%{opacity:.25;transform:scale(.7)}}.pg-now .pg-cast-mark{display:inline-block;animation:pg-scribble 1.1s ease-in-out infinite}.pg-card.pg-new{animation:pg-pin .6s ease-out}@keyframes pg-pin{from{transform:translateY(-8px) rotate(-1deg);opacity:.3}to{transform:none;opacity:1}}.pg-working svg{animation:pg-scribble 1.1s ease-in-out infinite}@keyframes pg-scribble{0%,100%{transform:translate(0,0) rotate(0)}25%{transform:translate(3px,-1px) rotate(6deg)}50%{transform:translate(6px,1px) rotate(-3deg)}75%{transform:translate(3px,0) rotate(4deg)}}}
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
    description: "Build characters, a scenario and lore with Paige, then make the card",
    keywords: ["character", "card", "lorebook", "scenario", "creator", "persona", "writing"],
    iconSvg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M6.5 3h10a1.5 1.5 0 0 1 1.5 1.5v15a1.5 1.5 0 0 1-1.5 1.5h-10z"/><path d="M4 6.5h4M4 10.5h4M4 14.5h4M4 18.5h4"/><path d="M10.5 8l1.2-1.6 1.3 1.2 1.3-1.2 1.2 1.6v1.6h-5z"/><path d="M10.5 13.5h5M10.5 16.5h3.5"/></svg>'
  });
  const removeStyle = ctx.dom.addStyle(STYLES);
  const app = el("div", undefined, "pg-app");
  tab.root.append(app);
  let modal = null;
  let full = false;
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
    const places = [...app.querySelectorAll(".pg-log, .pg-scroll")].map((node) => [node, node.scrollTop]);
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
        box.style.background = "#100e15";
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
    if (full && e.key === "Escape" && !e.defaultPrevented) {
      e.preventDefault();
      setFull(false);
    }
  };
  document.addEventListener("keydown", onKey);
  const offActivate = typeof tab.onActivate === "function" ? tab.onActivate(() => {
    if (fullPref() && window.innerWidth >= 760)
      setFull(true, false);
  }) : () => {};
  const top = el("div", undefined, "pg-top");
  const title = el("h1", "Paige", "pg-title");
  title.insertAdjacentHTML("afterbegin", '<svg class="pg-crown" viewBox="0 0 22 16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 13 3.5 3l5 5 3-6 3 6 5-5L21 13z"/></svg>');
  const heading = el("div");
  heading.append(title);
  const sub = el("p", "Your notebook for characters, scenarios and lore. When it’s full, it becomes a card.", "pg-sub");
  const fullButton = el("button", undefined, "pg-full-btn");
  fullButton.type = "button";
  const fullLabel = el("span");
  const setFullLook = (on) => {
    fullButton.innerHTML = on ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/></svg>' : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>';
    fullLabel.textContent = on ? "Back to the side panel" : "Full screen";
    fullButton.append(fullLabel);
    fullButton.title = on ? "Put Paige back in the side panel (Esc)" : "Open Paige over the whole window";
  };
  setFullLook(false);
  fullButton.addEventListener("click", () => setFull(!full));
  let layout = (() => {
    try {
      return localStorage.getItem("paige.layout") === "wide" ? "wide" : "split";
    } catch {
      return "split";
    }
  })();
  let current = "chat";
  const layoutSwitch = el("div", undefined, "pg-layout");
  layoutSwitch.setAttribute("role", "group");
  layoutSwitch.setAttribute("aria-label", "Full screen layout");
  const layoutButtons = ["split", "wide"].map((kind) => {
    const b = el("button", kind === "split" ? "Side by side" : "One wide chat");
    b.type = "button";
    b.title = kind === "split" ? "Chat on the left, notebook on the right" : "The chat fills the whole window";
    b.addEventListener("click", () => {
      layout = kind;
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
    app.classList.toggle("pg-split", split);
    app.classList.toggle("pg-wide", full && layout === "wide");
    layoutButtons.forEach((b, i) => b.setAttribute("aria-pressed", String(["split", "wide"][i] === layout)));
    layoutSwitch.hidden = !full;
    show(current);
  }
  layoutSwitch.hidden = true;
  const bringButton = el("button", "Bring a card", "pg-full-btn pg-bring");
  bringButton.type = "button";
  bringButton.title = "Bring a card you’ve played back to Paige to fix it";
  bringButton.insertAdjacentHTML("afterbegin", '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14.5 4.5l5 5L9 20H4v-5z"/><path d="M12.5 6.5l5 5"/></svg>');
  const startOver = el("button", undefined, "pg-full-btn pg-new");
  startOver.type = "button";
  const startOverLabel = el("span", "Start over");
  startOver.title = "Clear the chat and notebook for a new card. Cards you already made stay in Lumiverse.";
  startOver.insertAdjacentHTML("afterbegin", '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12a8 8 0 1 0 2.4-5.7"/><path d="M4 4v4h4"/></svg>');
  startOver.append(startOverLabel);
  top.append(heading, sub, startOver, bringButton, layoutSwitch, fullButton);
  const tabs = el("div", undefined, "pg-tabs");
  tabs.setAttribute("role", "tablist");
  const views = { chat: el("section", undefined, "pg-view"), sheet: el("section", undefined, "pg-view"), settings: el("section", undefined, "pg-view") };
  views.sheet.id = "pg-sheet-view";
  const tabButtons = {};
  function show(name) {
    current = name;
    cardsView.hidden = true;
    tabs.hidden = false;
    const split = app.classList.contains("pg-split");
    const left = split && name === "sheet" ? "chat" : name;
    for (const [key, view] of Object.entries(views)) {
      view.hidden = key !== left && !(split && key === "sheet");
      tabButtons[key].setAttribute("aria-selected", String(key === left));
    }
    tabButtons.sheet.hidden = split;
    try {
      localStorage.setItem("paige.tab", name);
    } catch {}
    if (left === "chat" && !keepReading)
      log.scrollTop = log.scrollHeight;
    fitSoon();
  }
  for (const [key, label] of [["chat", "Chat"], ["sheet", "Notebook"], ["settings", "Settings"]]) {
    const b = el("button", label);
    b.type = "button";
    b.setAttribute("role", "tab");
    b.addEventListener("click", () => show(key));
    tabButtons[key] = b;
    tabs.append(b);
  }
  const cardsView = el("section", undefined, "pg-view pg-cards");
  cardsView.hidden = true;
  const panes = el("div", undefined, "pg-panes");
  panes.append(views.chat, views.settings, views.sheet, cardsView);
  app.append(top, tabs, panes);
  const log = el("div", undefined, "pg-log pg-page");
  log.setAttribute("aria-live", "polite");
  for (const kind of ["wheel", "touchmove"])
    log.addEventListener(kind, () => {
      if (!streaming)
        keepReading = false;
    }, { passive: true });
  const compose = el("div", undefined, "pg-compose");
  const chips = el("div", undefined, "pg-chips");
  for (const [label, command, hint] of COMMANDS) {
    const b = el("button", label);
    b.type = "button";
    b.title = hint;
    b.addEventListener("click", () => void sendText(command));
    chips.append(b);
  }
  const mode = el("div", undefined, "pg-mode");
  mode.setAttribute("role", "group");
  mode.setAttribute("aria-label", "Interview");
  const modeButtons = ["full", "quick"].map((m) => {
    const b = el("button", m === "full" ? "Full interview" : "Quick draft");
    b.type = "button";
    b.title = m === "full" ? "Paige asks one section at a time." : "Paige drafts the whole piece from your pitch, then fixes the weak spots with you.";
    b.addEventListener("click", () => {
      if (session?.mode !== m)
        act(() => rpc.request("setMode", { mode: m }).then((s) => {
          session = s;
          notify(m === "quick" ? "Quick draft is on. Paige will rough out each piece, then go after the weak spots." : "Full interview is on. Paige asks one section at a time.");
        }));
    });
    mode.append(b);
    return b;
  });
  chips.append(mode);
  const box = el("textarea");
  box.rows = 1;
  box.placeholder = "Answer Paige…";
  box.setAttribute("aria-label", "Your message");
  const sendButton = el("button", undefined, "pg-icon-btn pg-send");
  sendButton.type = "button";
  sendButton.setAttribute("aria-label", "Send");
  sendButton.title = "Send";
  sendButton.insertAdjacentHTML("afterbegin", '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5"/><path d="M6 11l6-6 6 6"/></svg>');
  const stopButton = el("button", undefined, "pg-icon-btn pg-stop");
  stopButton.type = "button";
  stopButton.setAttribute("aria-label", "Stop");
  stopButton.title = "Stop";
  stopButton.insertAdjacentHTML("afterbegin", '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="7" y="7" width="10" height="10" rx="2" fill="currentColor"/></svg>');
  const retryButton = el("button", "↻ Retry", "pg-retry");
  retryButton.type = "button";
  retryButton.title = "Take back Paige’s last reply and ask again";
  chips.insertBefore(retryButton, mode);
  const status = el("div", undefined, "pg-status");
  status.setAttribute("role", "status");
  const picButton = el("button", undefined, "pg-icon-btn pg-pic-btn");
  picButton.type = "button";
  picButton.title = "Send a picture: a character, a place or a mood";
  picButton.setAttribute("aria-label", "Add a picture");
  picButton.insertAdjacentHTML("afterbegin", '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="10" r="1.8"/><path d="M21 16l-5-5-8 8"/></svg>');
  const picFile = el("input");
  picFile.type = "file";
  picFile.accept = "image/*";
  picFile.hidden = true;
  const pending = el("div", undefined, "pg-pending");
  pending.hidden = true;
  let pendingPicture = null;
  const row = el("div", undefined, "pg-inputbar");
  row.append(picButton, box, sendButton, stopButton);
  compose.append(chips, pending, row, status, picFile);
  const showPending = () => {
    pending.replaceChildren();
    pending.hidden = !pendingPicture;
    if (!pendingPicture) {
      box.placeholder = "Answer Paige…";
      return;
    }
    const img = el("img");
    img.src = pendingPicture.url;
    img.alt = "Picture to send";
    const drop = el("button", "Remove", "pg-btn");
    drop.type = "button";
    drop.addEventListener("click", () => {
      pendingPicture = null;
      showPending();
    });
    pending.append(img, el("span", "Goes with your next message."), drop);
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
  const fixBar = el("div", undefined, "pg-fixbar");
  fixBar.hidden = true;
  const fixTitle = el("span", "", "pg-fix-title");
  const readBox = el("input");
  readBox.type = "checkbox";
  const readRow = el("label", undefined, "pg-fix-read");
  readRow.append(readBox, el("span", "Let Paige read the roleplay"));
  const chatPick = el("select");
  chatPick.setAttribute("aria-label", "Which chat Paige reads");
  chatPick.hidden = true;
  const reachPick = el("select");
  reachPick.setAttribute("aria-label", "How far back Paige reads");
  reachPick.hidden = true;
  reachPick.title = "How far back Paige reads. Further back costs more on every message.";
  for (const r of REACHES) {
    const o = el("option", REACH_NAMES[r]);
    o.value = r;
    reachPick.append(o);
  }
  const readNote = el("div", "", "pg-note pg-fix-note");
  const seeButton = el("button", "What the model sees", "pg-btn");
  seeButton.type = "button";
  seeButton.hidden = true;
  seeButton.title = "Send Paige the full prompt your main model gets for this chat: the preset, the card, the lorebook and extensions. Sent once, with your next message.";
  seeButton.addEventListener("click", () => void sendDryRun());
  askForDryRun = (what) => void sendDryRun(`Here’s another look at what my main model sees. You wanted to check: ${what}`);
  const fixLine = el("div", undefined, "pg-fix-line");
  fixLine.append(fixTitle, readRow, chatPick, reachPick, seeButton);
  fixBar.append(fixLine, readNote);
  views.chat.append(fixBar, log, compose);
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
    const top = Math.max(app.getBoundingClientRect().top, visibleTop);
    app.style.minHeight = "0";
    app.style.height = `${Math.max(260, Math.round(visibleBottom - top))}px`;
    const over = app.getBoundingClientRect().bottom - visibleBottom;
    if (over > 1)
      app.style.height = `${Math.max(260, Math.round(visibleBottom - top - over))}px`;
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
  stopButton.addEventListener("click", () => void rpc.request("stop").catch(() => {}));
  retryButton.addEventListener("click", () => void talk("retry"));
  const sheetScroll = el("div", undefined, "pg-scroll pg-page");
  const pieces = el("div");
  const make = el("section", undefined, "pg-make");
  const makeTitle = el("h3", "Make my card");
  const makeHint = el("p", "Tears this notebook out into a card. The main character goes in the description, the scenario in the scenario field, and everyone and everything else in the card’s lorebook. Kept first messages become the greetings.", "pg-note");
  const cardName = el("input");
  cardName.type = "text";
  cardName.maxLength = 120;
  const nameField = el("label", undefined, "pg-field");
  nameField.append(el("span", "Card name"), cardName);
  const looks = el("input");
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
  const looksText = el("span", "Also send everyone’s looks to LumiCast, so they show up in Lumi Studio ready to draw");
  const looksRow = el("label", undefined, "pg-check");
  looksRow.append(looks, looksText);
  const lookAgain = el("input");
  lookAgain.type = "checkbox";
  const lookAgainText = el("span", "");
  const lookAgainRow = el("label", undefined, "pg-check");
  lookAgainRow.append(lookAgain, lookAgainText);
  lookAgainRow.hidden = true;
  looks.addEventListener("change", () => {
    lookAgainRow.hidden = !looks.checked || !lookAgainText.dataset.names;
  });
  const makeButton = el("button", "Make my card", "pg-btn pg-primary");
  makeButton.type = "button";
  const resendButton = el("button", "Choose who to send", "pg-btn");
  resendButton.type = "button";
  const makeStatus = el("div", undefined, "pg-status");
  makeStatus.setAttribute("role", "status");
  const makeRow = el("div", undefined, "pg-row");
  makeRow.append(makeButton, resendButton);
  const pick = el("div", undefined, "pg-pick");
  pick.hidden = true;
  const cast = el("div", undefined, "pg-cast");
  cast.hidden = true;
  cast.setAttribute("role", "status");
  const copyBox = el("input");
  copyBox.type = "checkbox";
  const copyRow = el("label", undefined, "pg-check");
  copyRow.append(copyBox, el("span", "Save as a copy instead. The original card stays exactly as it is, for chats you don’t want changed."));
  copyRow.hidden = true;
  copyBox.addEventListener("change", () => {
    if (copyBox.checked && !cardName.value && session?.source)
      cardName.value = `${session.source.name} (fixed)`;
    renderSheet();
  });
  const unsaved = el("div", undefined, "pg-unsaved");
  unsaved.setAttribute("role", "status");
  let cardPicture = "";
  const cardPics = el("div", undefined, "pg-card-pics");
  cardPics.setAttribute("role", "group");
  cardPics.setAttribute("aria-label", "Card picture");
  const cardPicField = el("div", undefined, "pg-field");
  cardPicField.append(el("span", "Card picture"), cardPics, el("small", "Use a picture you sent as the card’s picture. Left as it is unless you pick one.", "pg-note"));
  make.append(makeTitle, makeHint, copyRow, nameField, cardPicField, looksRow, lookAgainRow, unsaved, makeRow, pick, makeStatus, cast);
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
      const none = el("button", "None", "pg-none");
      none.type = "button";
      none.dataset.id = "";
      cardPics.append(none);
      pics.forEach((id, i) => {
        const b = el("button");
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
  sheetScroll.append(pieces, make);
  views.sheet.append(sheetScroll);
  makeButton.addEventListener("click", () => void act(async () => {
    const fixing = !!session?.source, asCopy = fixing && copyBox.checked;
    makeNotify(fixing ? asCopy ? "Saving the copy…" : "Saving the fixes…" : "Making the card…");
    const result = await rpc.request("makeCard", { name: cardName.value, sendLooks: looks.checked, sendChanged: lookAgain.checked && !lookAgainRow.hidden, asCopy, ...cardPicture ? { pictureId: cardPicture } : {} });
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
      fixing ? result.changes?.length ? `${asCopy ? `Saved the copy “${result.name}”` : `Saved to “${result.name}”`}. Changed: ${result.changes.join(", ")}.` : asCopy ? `Saved the copy “${result.name}”. Nothing was changed from the original.` : "Nothing changed since the last save, so the card was left alone." : `${result.updated ? "Updated" : "Made"} “${result.name}” with ${result.entries} lorebook ${result.entries === 1 ? "entry" : "entries"} and ${result.greetings} ${result.greetings === 1 ? "greeting" : "greetings"}.`,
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
    pick.replaceChildren(el("p", "Who should LumiCast send to Lumi Studio? Anyone already there gets a copy marked “needs a new name”, so only tick the ones that are missing or that you changed.", "pg-note"));
    if (!people.length) {
      pick.append(el("p", "No one in the notebook has a look section yet.", "pg-note"));
      pick.hidden = false;
      return;
    }
    const boxes = people.map((person) => {
      const box = el("input");
      box.type = "checkbox";
      box.checked = failedLast.has(person.name.toLowerCase());
      const row = el("label", undefined, "pg-check");
      row.append(box, el("span", `${person.name}${person.kind === "persona" ? " (your persona)" : ""}${failedLast.has(person.name.toLowerCase()) ? " — didn’t make it last time" : ""}`));
      pick.append(row);
      return [person.name, box];
    });
    const go = el("button", "Send these", "pg-btn pg-primary");
    go.type = "button";
    const cancel = el("button", "Cancel", "pg-btn");
    cancel.type = "button";
    const row = el("div", undefined, "pg-row");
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
  const settingsScroll = el("div", undefined, "pg-scroll pg-page");
  const connection = el("select");
  const thinking = el("select");
  for (const [value, label] of [["light", "Light (quick think, the default)"], ["off", "Off"], ["inherit", "Use the connection’s own setting"]]) {
    const o = el("option", label);
    o.value = value;
    thinking.append(o);
  }
  const saveSettings = el("button", "Save settings", "pg-btn pg-primary");
  saveSettings.type = "button";
  const settingsStatus = el("div", undefined, "pg-status");
  const field = (label, input, hint) => {
    const w = el("label", undefined, "pg-field");
    w.append(el("span", label), input, el("small", hint, "pg-note"));
    return w;
  };
  const aboutMe = el("textarea", undefined, "pg-about");
  aboutMe.maxLength = ABOUT_MAX;
  aboutMe.rows = 6;
  aboutMe.placeholder = `- I like slow-burn romance
- I’d rather the world bring things to me than steer the story`;
  const aboutCount = el("small", "", "pg-note pg-count");
  const countAbout = () => {
    aboutCount.textContent = `${aboutMe.value.length} / ${ABOUT_MAX}`;
  };
  aboutMe.addEventListener("input", countAbout);
  const aboutField = field("What Paige knows about you", aboutMe, "Your tastes, one per line. Paige starts from these on every card, so she asks less about them. When she learns something new, she asks before adding it. Keep card details out of here, or every card starts to look alike.");
  aboutField.append(aboutCount);
  const saveBackup = el("button", "Save a backup", "pg-btn");
  saveBackup.type = "button";
  const loadBackup = el("button", "Load a backup", "pg-btn");
  loadBackup.type = "button";
  const picker = el("input");
  picker.type = "file";
  picker.accept = ".json,application/json";
  picker.hidden = true;
  const backupStatus = el("div", undefined, "pg-status");
  backupStatus.setAttribute("role", "status");
  const confirmRow = el("div", undefined, "pg-row");
  confirmRow.hidden = true;
  const confirmLoad = el("button", "Load it", "pg-btn pg-primary");
  confirmLoad.type = "button";
  const cancelLoad = el("button", "Cancel", "pg-btn");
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
    const link = el("a");
    link.href = url;
    link.download = name;
    link.hidden = true;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    const pieces = backup.session.blocks.filter((b) => b.type !== "First message").length;
    backupNotify(`Saved “${name}”: ${backup.session.turns.length} messages and ${pieces} ${pieces === 1 ? "piece" : "pieces"}. It goes wherever your downloads go.`);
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
      const pieces = (backup.session.blocks ?? []).filter((b) => b.type !== "First message").length;
      backupNotify(`“${file.name}” has ${backup.session.turns?.length ?? 0} messages and ${pieces} ${pieces === 1 ? "piece" : "pieces"}. Loading it replaces what’s open now. What’s open now is kept in Paige’s storage.`);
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
  const copyBrief = el("button", "Copy planning brief", "pg-btn");
  copyBrief.type = "button";
  copyBrief.title = "Copies where the card gets played and the plan format Paige reads, ready to paste into a planning chat";
  const briefStatus = el("div", undefined, "pg-status");
  briefStatus.setAttribute("role", "status");
  const briefText = el("textarea", undefined, "pg-about");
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
  settingsScroll.append(field("Model connection", connection, "The model Paige talks with. It doesn’t have to be your story model."), field("Thinking", thinking, "How long the model thinks before each reply. Light keeps Paige quick."), aboutField, el("div", undefined, "pg-row"), settingsStatus, el("hr"), el("p", "Planning a card in a cheaper chat first? Copy this brief into it. It says where the card gets played and asks for the plan in the shape Paige reads. Paste the plan back here, starting “PLAN FOR PAIGE”.", "pg-note"), el("div", undefined, "pg-row pg-brief"), briefText, briefStatus, el("hr"), el("p", "Save the whole chat and notebook as a file, so a long session is never lost, even if you reinstall Paige. Load it back in any time to pick up where you left off.", "pg-note"), el("div", undefined, "pg-row pg-backup"), confirmRow, backupStatus, picker, el("p", "Paige and her interview are by Deiomo (deiomo.github.io), used with permission.", "pg-note pg-credit"));
  settingsScroll.children[2].append(saveSettings);
  settingsScroll.querySelector(".pg-brief")?.append(copyBrief);
  const pov = el("select");
  {
    const o = el("option", "Match my main chat preset");
    o.value = "preset";
    pov.append(o);
  }
  for (const p of POVS) {
    const o = el("option", POV_NAMES[p][0].toUpperCase() + POV_NAMES[p].slice(1));
    o.value = p;
    pov.append(o);
  }
  const presetPick = el("select");
  const povFound = el("div", "", "pg-note pg-pov-found");
  const checkAgain = el("button", "Read it again", "pg-btn");
  checkAgain.type = "button";
  const presetField = field("Main chat preset", presetPick, "The preset you play with. Paige reads it once to see how it writes, and again only when it changes.");
  const povRow = el("div", undefined, "pg-row");
  povRow.append(povFound, checkAgain);
  settingsScroll.children[2].before(field("First messages are written in", pov, "How Paige narrates the first messages she writes. Third person from the outside never shows the main character’s private thoughts."), presetField, povRow);
  const showPov = () => {
    const matching = pov.value === "preset";
    presetField.hidden = !matching;
    povRow.hidden = !matching;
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
    const saved = await rpc.request("saveSettings", { connectionId: connection.value, thinking: thinking.value, perspective: pov.value, presetId: presetPick.value, aboutMe: aboutMe.value });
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
  async function talk(action, text, dryRun = false) {
    if (busy || closed || remoteBusy)
      return;
    busy = true;
    const picture = action === "send" ? pendingPicture : null;
    if (action === "send" && session) {
      const local = picture ? { id: `local-${Date.now()}`, mime: picture.mime } : undefined;
      if (local && picture)
        pictureUrls.set(local.id, picture.url);
      session.turns.push({ role: "user", content: text.trim(), at: Date.now(), ...local ? { picture: local } : {}, ...dryRun ? { dryRun: { id: "local", tokens: 0, chatName: session.roleplay?.chatName ?? "" } } : {} });
      box.value = "";
      grow();
      pendingPicture = null;
      showPending();
    }
    if (action === "retry" && session && session.turns[session.turns.length - 1]?.role === "assistant" && session.turns.length > 1)
      session.turns.pop();
    renderLog();
    const node = el("div", undefined, "pg-msg pg-paige");
    const working = el("p", "Paige is writing…", "pg-working");
    working.insertAdjacentHTML("afterbegin", '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20l1-4L16 5l3 3L8 19z"/><path d="M14 7l3 3"/></svg>');
    node.append(working);
    const room = el("div");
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
      const result = await rpc.request(action, action === "send" ? { text, ...picture ? { picture: { data: picture.data, mime: picture.mime } } : {}, ...dryRun ? { dryRun: true } : {} } : {}, (partial) => {
        if (!streaming)
          return;
        const keep = log.scrollTop;
        streaming.text = partial;
        streaming.node.replaceChildren();
        message(streaming.node, partial, true);
        log.scrollTop = keep;
      });
      session = result.session;
      if (picture) {
        const saved = [...session.turns].reverse().find((t) => t.role === "user")?.picture;
        if (saved)
          pictureUrls.set(saved.id, picture.url);
      }
      if (result.cutOff)
        notify("Paige got cut off before she finished. Ask her to finish, or press Retry.");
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
      streaming = null;
      busy = false;
      if (!closed)
        render();
    }
  }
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
      const head = el("div", undefined, "pg-cast-head");
      if (running)
        head.append(el("span", undefined, "pg-pulse"));
      head.append(el("strong", running ? `LumiCast is working: ${s?.done ?? 0} of ${s?.total ?? names.length} done` : `LumiCast finished ${s.done} of ${s.total}`), el("span", minutes((s?.updatedAt && !running ? s.updatedAt : Date.now()) - (s?.startedAt ?? began)), "pg-cast-clock"));
      cast.append(head);
      for (const name of names) {
        const f = done.get(name.toLowerCase()), current = running && s?.current?.toLowerCase() === name.toLowerCase();
        const row = el("div", undefined, `pg-cast-row ${f ? f.ok ? "pg-ok" : "pg-bad" : current ? "pg-now" : "pg-wait"}`);
        row.append(el("span", f ? f.ok ? "✓" : "✗" : current ? "✎" : "○", "pg-cast-mark"));
        const text = el("div");
        text.append(el("span", name, "pg-cast-name"));
        const clash = f?.ok && /^saved as /.test(f.message);
        const detail = f ? f.ok ? clash ? f.message : "in Lumi Studio" : f.message : current ? s?.stage || "working…" : "waiting";
        text.append(el("span", detail, "pg-cast-detail"));
        row.append(text);
        cast.append(row);
      }
      if (running && lastWord > 150000)
        cast.append(el("p", `LumiCast hasn’t said anything for ${minutes(lastWord)}. It may be stuck. Reloading Lumiverse stops it, and nothing already in Lumi Studio is lost.`, "pg-cast-warn"));
      if (!running) {
        const failed = (s?.finished ?? []).filter((f) => !f.ok), clashes = (s?.finished ?? []).filter((f) => f.ok && /^saved as /.test(f.message));
        if (failed.length)
          cast.append(el("p", `Press Choose who to send to try ${failed.length === 1 ? failed[0].name : "the ones that didn’t make it"} again. ${failed.length === 1 ? "It’s" : "They’re"} ticked for you.`, "pg-cast-warn"));
        if (clashes.length)
          cast.append(el("p", `${clashes.length === 1 ? "One name was" : `${clashes.length} names were`} already taken in Lumi Studio, so nothing was replaced. Rename the ones marked “needs a new name” there.`, "pg-cast-warn"));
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
          cast.append(el("p", "Lost track of LumiCast. Check Lumi Studio to see who arrived.", "pg-cast-warn"));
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
      const node = el("div", undefined, `pg-msg ${turn.role === "user" ? "pg-user" : "pg-paige"}`);
      if (turn.role === "user") {
        if (turn.picture)
          node.append(pictureImg(turn.picture.id, "pg-pic", "Your picture"));
        if (turn.dryRun)
          node.append(el("div", turn.dryRun.tokens ? `What the model sees: “${turn.dryRun.chatName}”, about ${turn.dryRun.tokens.toLocaleString()} tokens` : "What the model sees: building it…", "pg-dry-chip"));
        if (turn.content)
          node.append(document.createTextNode(turn.content));
        node.style.setProperty("--pg-tilt", [".6deg", "-.5deg", ".3deg"][index % 3]);
      } else {
        message(node, turn.content);
        if (turn.saved?.length)
          node.append(el("div", turn.saved.join(", ") + (session.card && turn.at > session.card.savedAt ? ". It’s in your notebook, not on the card yet." : ". It’s in your notebook."), "pg-saved"));
        if (turn.usage)
          node.append(el("div", usageLine(turn.usage), "pg-usage"));
        if (turn.cut)
          node.append(cutNote(turn.cut, index === lastSaved));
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
    const button = el("button", undefined, "pg-del");
    button.type = "button";
    button.title = "Delete this message. Paige won’t see it anymore; your notebook keeps its pieces.";
    button.setAttribute("aria-label", "Delete this message");
    button.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
    let armed = null;
    button.addEventListener("click", () => {
      if (!armed) {
        button.dataset.armed = "true";
        button.textContent = "Delete?";
        armed = setTimeout(() => {
          armed = null;
          delete button.dataset.armed;
          button.replaceChildren();
          button.insertAdjacentHTML("afterbegin", '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>');
        }, 4000);
        return;
      }
      clearTimeout(armed);
      armed = null;
      act(() => rpc.request("deleteTurn", { at: turn.at, role: turn.role }).then((s) => {
        session = s;
      }));
    });
    return button;
  }
  const pictureUrls = new Map;
  function pictureImg(id, cls, alt) {
    const img = el("img", undefined, cls);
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
    const note = el("div", undefined, "pg-cut");
    note.setAttribute("role", "note");
    const lost = cut.lost ? ` “${cut.lost}” never made it into your notebook.` : "";
    note.append(el("span", cut.why === "stopped" ? `You stopped this reply, so it isn’t finished.${lost}` : `Paige got cut off here before she finished${cut.why === "length" ? " (the reply hit the length limit)" : ""}.${lost} Don’t save the card yet.`));
    if (latest) {
      const finish = el("button", "Ask her to finish", "pg-btn");
      finish.type = "button";
      finish.addEventListener("click", () => void sendText("You got cut off. Pick up where you stopped and finish the rest, writing out any piece that didn’t make it in full."));
      note.append(finish);
    }
    return note;
  }
  function rememberNote(at, index, line) {
    const note = el("div", undefined, "pg-remember");
    if (line.state === "added") {
      note.append(el("span", `Paige will remember: “${line.text}”`));
      note.dataset.done = "true";
      return note;
    }
    note.append(el("span", `Remember this for next time? “${line.text}”`));
    const add = el("button", "Add", "pg-btn pg-primary");
    add.type = "button";
    const no = el("button", "No thanks", "pg-btn");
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
  function piece(block) {
    const box = el("details", undefined, "pg-card");
    const head = el("summary");
    head.append(el("span", block.name || block.type, "pg-card-name"));
    if (block.edited)
      head.append(el("span", "edited by you", "pg-card-tag"));
    const inner = el("div", undefined, "pg-inner");
    const pre = el("div");
    sheetBody(pre, block.body);
    const edit = el("button", "Edit", "pg-btn");
    edit.type = "button";
    const del = el("button", "Delete", "pg-btn");
    del.type = "button";
    const actions = el("div", undefined, "pg-row");
    actions.append(edit, del);
    if (block.type === "First message") {
      const keep = el("input");
      keep.type = "checkbox";
      keep.checked = block.keep !== false;
      const keepRow = el("label");
      keepRow.append(keep, el("span", "Use on the card"));
      keep.addEventListener("change", () => void act(() => rpc.request("keepFirst", { id: block.id, keep: keep.checked }).then((s) => {
        session = s;
      })));
      actions.prepend(keepRow);
    }
    inner.append(pre, el("div"), actions);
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
      const area = el("textarea");
      area.value = block.body;
      area.setAttribute("aria-label", `Edit ${block.name}`);
      const save = el("button", "Save", "pg-btn pg-primary");
      save.type = "button";
      const cancel = el("button", "Cancel", "pg-btn");
      cancel.type = "button";
      const editRow = el("div", undefined, "pg-row");
      editRow.append(save, cancel);
      inner.replaceChildren(area, el("p", "Paige will use your version from now on.", "pg-note"), editRow);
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
    for (const view of Object.values(views))
      view.hidden = true;
    tabs.hidden = true;
    cardsView.hidden = false;
    cardsView.replaceChildren();
    const scroll = el("div", undefined, "pg-scroll pg-page");
    const head = el("h3", "Bring a card to Paige", "pg-cards-title");
    const note = el("p", "Pick a card you’ve been playing. Paige reads the whole card and its lorebook into a fresh notebook, then you tell her what went wrong. What’s open now is kept in Paige’s storage.", "pg-note");
    const search = el("input");
    search.type = "text";
    search.placeholder = "Find a card…";
    search.setAttribute("aria-label", "Find a card");
    const list = el("div", undefined, "pg-card-list");
    list.append(el("p", "Loading your cards…", "pg-note"));
    const cancel = el("button", "Cancel", "pg-btn");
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
        list.append(el("p", cardList.length ? "No card matches that." : "You don’t have any cards yet.", "pg-note"));
      for (const card of shown) {
        const b = el("button", undefined, "pg-card-pick");
        b.type = "button";
        b.append(el("span", card.name, "pg-card-name"), el("span", [card.paige ? "made with Paige" : "", card.updatedAt ? `changed ${new Date(card.updatedAt * (card.updatedAt < 1000000000000 ? 1000 : 1)).toLocaleDateString()}` : ""].filter(Boolean).join(", "), "pg-card-tag"));
        b.addEventListener("click", () => {
          list.querySelectorAll(".pg-confirm").forEach((n) => n.remove());
          const confirm = el("div", undefined, "pg-confirm");
          const yes = el("button", `Bring “${card.name}”`, "pg-btn pg-primary");
          yes.type = "button";
          const no = el("button", "Not this one", "pg-btn");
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
      list.replaceChildren(el("p", e instanceof Error ? e.message : "Couldn’t load your cards.", "pg-note"));
    }
  }
  let chats = [];
  function renderFixBar() {
    const source = session?.source;
    fixBar.hidden = !source;
    if (!source)
      return;
    fixTitle.textContent = `Fixing “${source.name}”`;
    const rp = session?.roleplay;
    readBox.checked = !!rp?.on;
    chatPick.hidden = !rp?.on;
    reachPick.hidden = !rp?.on;
    seeButton.hidden = !rp?.on;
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
      const o = el("option", `${c.name} · ${new Date(c.updatedAt * (c.updatedAt < 1000000000000 ? 1000 : 1)).toLocaleDateString()}`);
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
  function renderSheet() {
    const open = new Set([...pieces.querySelectorAll("details[open]")].map((d) => d.dataset.id));
    pieces.replaceChildren();
    const blocks = session?.blocks ?? [];
    if (!blocks.length)
      pieces.append(el("p", "Nothing here yet. Every piece Paige finishes gets taped in here.", "pg-empty"));
    for (const type of TYPE_ORDER) {
      const group = blocks.filter((b) => b.type === type);
      if (!group.length)
        continue;
      const section = el("div", undefined, "pg-group");
      section.append(el("h3", type === "First message" ? "First messages" : type === "History" ? "History" : type === "Persona" ? "Your persona" : `${type}${group.length > 1 ? "s" : ""}`));
      for (const block of group) {
        const node = piece(block);
        node.dataset.id = block.id;
        if (open.has(block.id))
          node.open = true;
        section.append(node);
      }
      pieces.append(section);
    }
    const main = blocks.find((b) => b.type === "Narrator") ?? blocks.find((b) => b.type === "Main character");
    cardName.placeholder = main?.name || "Name the card";
    if (!cardName.value && session?.card?.name)
      cardName.value = session.card.name;
    const fixing = session?.source;
    copyRow.hidden = !fixing;
    const lookNow = lookStatus(blocks, session?.sentLooks);
    const firstTime = !fixing && !session?.card;
    looksText.textContent = firstTime ? "Also send everyone’s looks to LumiCast, so they show up in Lumi Studio ready to draw" : lookNow.added.length ? `Also send new looks to LumiCast: ${lookNow.added.join(", ")}` : "Also send new looks to LumiCast (none right now)";
    lookAgainText.dataset.names = firstTime ? "" : lookNow.changed.join(", ");
    lookAgainText.textContent = `Also re-send changed looks: ${lookNow.changed.join(", ")}. LumiCast makes a new profile for each and leaves the old one alone.`;
    lookAgainRow.hidden = !looks.checked || !lookAgainText.dataset.names;
    if (!fixing)
      copyBox.checked = false;
    nameField.hidden = !!fixing && !copyBox.checked;
    makeTitle.textContent = fixing ? "Save my fixes" : session?.card ? "Update my card" : "Make my card";
    makeHint.textContent = fixing ? "Puts the fixes back into the card. Only pieces that changed are saved; everything else stays as it is. A piece you delete here is switched off in the lorebook, not deleted, in case another card shares it." : "Tears this notebook out into a card. The main character goes in the description, the scenario in the scenario field, and everyone and everything else in the card’s lorebook. Kept first messages become the greetings.";
    makeButton.textContent = fixing ? copyBox.checked ? "Save the copy" : `Update “${fixing.name}”` : session?.card ? `Update “${session.card.name}”` : "Make my card";
    renderFixBar();
    renderUnsaved(blocks);
    renderCardPics();
    resendButton.hidden = !session?.card;
    const count = blocks.filter((b) => b.type !== "First message").length;
    tabButtons.sheet.textContent = count ? `Notebook (${count})` : "Notebook";
  }
  function renderUnsaved(blocks) {
    const lines = [];
    const last = [...session?.turns ?? []].reverse().find((t) => t.role === "assistant");
    const warn = !!last?.cut && last.cut.why !== "stopped";
    if (warn)
      lines.push("Paige’s last reply was cut off, so the notebook may be missing pieces. Ask her to finish in the chat first.");
    const cardPieces = blocks.filter((b) => !NOTE_TYPES.includes(b.type));
    const pending = session?.source ? cardPieces.filter(changed) : session?.card ? cardPieces.filter((b) => b.updatedAt > session.card.savedAt) : [];
    if (pending.length)
      lines.push(`Not on the card yet: ${pending.map((b) => b.name || b.type).join(", ")}.`);
    else if (session?.card || session?.source)
      lines.push("Everything in the notebook is on the card.");
    if (cardPieces.some((b) => b.type !== "First message"))
      lines.push(`Size: ${sizeLine(cardSize(blocks))}.`);
    const cast = castCheck(blocks);
    if (cast)
      lines.push(castLine(cast));
    unsaved.textContent = lines.join(`
`);
    unsaved.hidden = !lines.length;
    unsaved.dataset.warn = String(warn);
  }
  function update() {
    const working = busy || remoteBusy;
    sendButton.hidden = working && !!streaming;
    stopButton.hidden = !(working && (streaming || remoteBusy));
    sendButton.disabled = working;
    box.disabled = false;
    for (const b of chips.querySelectorAll("button"))
      b.disabled = working;
    retryButton.disabled = working || !session || session.turns.length < 2;
    modeButtons.forEach((b, i) => b.setAttribute("aria-pressed", String((session?.mode ?? "full") === ["full", "quick"][i])));
    makeButton.disabled = working || !session?.source && !session?.blocks.some((b) => b.type !== "First message");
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
    connection.replaceChildren(el("option", "Pick a connection"));
    connection.firstChild.value = "";
    for (const c of snapshot.connections) {
      const o = el("option", `${c.name} · ${c.model}`);
      o.value = c.id;
      connection.append(o);
    }
    connection.value = snapshot.settings.connectionId;
    thinking.value = snapshot.settings.thinking;
    presetPick.replaceChildren(el("option", snapshot.defaultPreset ? `${snapshot.defaultPreset.name || "Unnamed"} (on my default connection)` : "The one on my default connection"));
    presetPick.firstChild.value = "";
    for (const p of snapshot.presets) {
      const o = el("option", p.name);
      o.value = p.id;
      presetPick.append(o);
    }
    pov.value = snapshot.settings.perspective;
    presetPick.value = snapshot.settings.presetId;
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
    if (saved === "sheet" || saved === "settings")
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
