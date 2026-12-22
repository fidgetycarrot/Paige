import { continuityPanel } from './continuity-view';
import { isContinuity } from './continuity';
import { editorCss, rethemePanel, type EditorResult } from './retheme-view';
import { titleOnly } from './editorial';
import { storyCalls, type Sequence } from './evaluation';
import { PLAY_STYLES, ideaRequest, OPENINGS } from './creative';
import { playContext } from './play-profile';
import type { PlayPreview } from './playtest';
import { REVIEWS, reviewText, type Review } from './review';
import type { SpindleFrontendContext } from 'lumiverse-spindle-types';
import { anyCovered, buildStage, coverReply, hiding, maskedNames, nextStep, publicLabel, publicLook, publicSaved } from './surprise';
import { publicCues, suggestedCues, isDecisions, keepsCast, shortText, storyText, tokens, BLOCK_TYPES, fieldOf, isRemember, labelOf, lookStatus, NOTE_TYPES, looksFrom, paired, sections, type Block, type BlockType, type Mode } from './blocks';
import { extractSignature, extractSwatches, parseDrive, parseThreads } from './board';
import { createDesk, DESK_STYLES } from './desk/desk';
import { renderWeightMeter, trimWords } from './board-view';
import { ABOUT_MAX, REACH_NAMES, REACHES } from './contracts';
import type { PictureMime, Turn } from './contracts';
import type { CardListItem, CardResult, CastStatus, ChatListItem, LumiCastStatus, Session, Settings, Snapshot } from './contracts';
import { FALLBACK_POV, POV_NAMES, POVS, type PovSetting } from './perspective';
import { changed, entryFor } from './fix';
import { uuid } from './safe-id';
import { planningBrief } from './planning';
import { premisePanel } from './premise-view';

export function createRpc(ctx: Pick<SpindleFrontendContext, 'sendToBackend' | 'onBackendMessage'>, onSession: (session: Session, busy: boolean) => void, timeout = 320_000) {
  let closed = false;
  const pending = new Map<string, { resolve(value: unknown): void; reject(e: Error): void; timer: ReturnType<typeof setTimeout>; stream?: (text: string) => void }>();
  const off = ctx.onBackendMessage(value => {
    const r = value as { type?: string; id?: string; result?: unknown; error?: string; text?: unknown; session?: Session; busy?: boolean };
    if (r?.type === 'paige:session' && r.session) { onSession(r.session, !!r.busy); return; }
    if (r?.type === 'paige:stream' && r.id && typeof r.text === 'string') { pending.get(r.id)?.stream?.(r.text); return; }
    if (!r || r.type !== 'paige:response' || !r.id) return;
    const p = pending.get(r.id); if (!p) return;
    clearTimeout(p.timer); pending.delete(r.id);
    if (r.error) p.reject(new Error(r.error)); else p.resolve(r.result);
  });
  return {
    request<T>(action: string, input?: unknown, stream?: (text: string) => void): Promise<T> {
      if (closed) return Promise.reject(new Error('Paige is closed.'));
      const id = uuid();
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => { pending.delete(id); reject(new Error('Lumiverse did not answer in time. Your session is saved.')); }, timeout);
        pending.set(id, { resolve: v => resolve(v as T), reject, timer, stream });
        try { ctx.sendToBackend({ type: 'paige:request', id, action, input }); } catch (e) { clearTimeout(timer); pending.delete(id); reject(e as Error); }
      });
    },
    destroy() { closed = true; off(); for (const p of pending.values()) { clearTimeout(p.timer); p.reject(new Error('Paige closed.')); } pending.clear(); },
  };
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, content?: string, className?: string) {
  const n = document.createElement(tag); if (content !== undefined) n.textContent = content; if (className) n.className = className; return n;
}

/** Bold, italics, inline code and links, built as DOM nodes so nothing Paige writes is ever run as HTML. */
function inline(target: HTMLElement, line: string) {
  const parts = line.split(/(\*\*[^*\n]+\*\*|\*[^*\n]+\*|`[^`\n]+`|https?:\/\/[^\s)<>"]+)/g);
  for (const part of parts) {
    if (!part) continue;
    if (/^\*\*[^*]+\*\*$/.test(part)) target.append(el('strong', part.slice(2, -2)));
    else if (/^\*[^*]+\*$/.test(part)) target.append(el('em', part.slice(1, -1)));
    else if (/^`[^`]+`$/.test(part)) target.append(el('code', part.slice(1, -1)));
    else if (/^https?:\/\//.test(part)) { const a = el('a', part); a.href = part; a.target = '_blank'; a.rel = 'noopener noreferrer'; target.append(a); }
    else target.append(document.createTextNode(part));
  }
}

function prose(target: HTMLElement, text: string) {
  for (const para of text.split(/\n{2,}/)) {
    const lines = para.split('\n').filter(l => l.trim());
    if (!lines.length) continue;
    if (lines.every(l => /^\s*[-*•]\s+/.test(l))) {
      const ul = el('ul');
      for (const l of lines) { const li = el('li'); inline(li, l.replace(/^\s*[-*•]\s+/, '')); ul.append(li); }
      target.append(ul); continue;
    }
    const p = el('p');
    lines.forEach((l, i) => { if (i) p.append(el('br')); inline(p, l.replace(/^#{1,4}\s+/, '')); });
    target.append(p);
  }
}

const TYPE_BADGE: Record<BlockType, { code: string; color: string }> = {
  'Narrator': { code: 'NARRATOR', color: '#f0b45a' },
  'Main character': { code: 'LEAD', color: '#b993ff' },
  'Side character': { code: 'CAST', color: '#6cc5d8' },
  'Persona': { code: 'YOU', color: '#f0b45a' },
  'Scenario': { code: 'SCENARIO', color: '#e59866' },
  'Location': { code: 'PLACE', color: '#5ec9a5' },
  'Faction': { code: 'FACTION', color: '#e58a65' },
  'Item': { code: 'ITEM', color: '#d4b46a' },
  'History': { code: 'HISTORY', color: '#a594e0' },
  'Concept': { code: 'CONCEPT', color: '#7aa8e8' },
  'Lore': { code: 'LORE', color: '#8295b8' },
  'Card field': { code: 'FIELD', color: '#96a0b8' },
  'First message': { code: 'OPENING', color: '#c792ea' },
  'Notes': { code: 'NOTES', color: '#8b95ab' },
};

function renderSectionLines(container: HTMLElement, text: string, skipName = true) {
  let list: HTMLUListElement | null = null;
  for (const raw of text.replace(/\r/g, '').split('\n')) {
    const line = raw.trim();
    if (!line) { list = null; continue; }
    const heading = /^#{1,4}\s+(.+)$/.exec(line);
    if (heading) { container.append(el('h4', heading[1].replace(/[*_]+/g, ''))); list = null; continue; }
    const bullet = /^[-*•]\s+(.+)$/.exec(line);
    if (bullet) {
      if (!list) { list = el('ul'); container.append(list); }
      const li = el('li'); inline(li, bullet[1]); list.append(li);
      continue;
    }
    list = null;
    const field = /^([^:]{1,42}):\s*(.*)$/.exec(line);
    if (field && !/[.!?"“]/.test(field[1])) {
      if (skipName && /^name$/i.test(field[1].trim())) continue;
      const isSecret = /^secret\b/i.test(field[1].trim());
      const row = el('div', undefined, `pg-field-row${isSecret ? ' pg-secret-row' : ''}`);
      row.append(el('span', field[1].replace(/[*_]+/g, ''), 'pg-label'));
      const value = el('span'); inline(value, field[2]); row.append(value);
      container.append(row);
      continue;
    }
    const p = el('p'); inline(p, line); container.append(p);
  }
}

/** Rich visual dossier layout: short Look quote, structured Drive stakes card, Threads lanes, and collapsible LumiCast spec. */
function dossierBody(target: HTMLElement, type: BlockType, body: string) {
  const sheet = el('div', undefined, 'pg-form');
  const all = sections(body);
  const hasShortLook = all.has('look');
  const drive = (type === 'Main character' || type === 'Side character' || type === 'Persona') ? parseDrive(body) : null;

  // Split into top preamble + ## sections so we can enrich specific sections cleanly
  const chunks = body.replace(/\r/g, '').split(/^[ \t]*#{2,3}[ \t]+(.+?)[ \t]*#*[ \t]*$/m);
  if (chunks[0]?.trim()) renderSectionLines(sheet, chunks[0], true);

  for (let i = 1; i < chunks.length; i += 2) {
    const rawHeading = chunks[i].replace(/[*_]+/g, '').trim();
    const key = rawHeading.toLowerCase();
    const content = chunks[i + 1]?.trim() ?? '';
    if (!content) continue;

    // 1. Short story Look -> highlighted portrait summary card
    if (key === 'look') {
      const lookBox = el('div', undefined, 'pg-look-card');
      lookBox.append(el('span', 'STORY LOOK', 'pg-mini-tag'));
      const p = el('p'); inline(p, content); lookBox.append(p);
      const sig = extractSignature(body);
      if (sig) lookBox.append(el('span', `Signature: ${sig}`, 'pg-sig-chip'));
      sheet.append(lookBox);
      continue;
    }

    // 2. Full LumiCast Appearance -> neatly collapsible when a short Look already summarizes them
    if ((key === 'appearance' || key === 'appearance & vibe') && hasShortLook) {
      const spec = el('details', undefined, 'pg-app-spec');
      const sum = el('summary');
      sum.append(el('span', 'Full picture spec (LumiCast)', 'pg-spec-title'), el('span', 'kept off the story path', 'pg-card-tag'));
      const specInner = el('div', undefined, 'pg-spec-body');
      renderSectionLines(specInner, content, false);
      spec.append(sum, specInner);
      sheet.append(spec);
      continue;
    }

    // 3. Structured Drive stakes block
    if (key === 'drive' && drive) {
      const dCard = el('div', undefined, 'pg-drive-card');
      dCard.append(el('div', 'ENGINE & DRIVE', 'pg-drive-head'));
      const grid = el('div', undefined, 'pg-drive-rows');
      const addRow = (tag: string, val: string, cls: string) => {
        if (!val) return;
        const r = el('div', undefined, `pg-drive-row ${cls}`);
        r.append(el('span', tag, 'pg-drive-tag'));
        const txt = el('span', undefined, 'pg-drive-val'); inline(txt, val);
        r.append(txt);
        grid.append(r);
      };
      addRow('WANTS', drive.wants, 'pg-dr-want');
      addRow('BECAUSE', drive.because, 'pg-dr-why');
      addRow('IN THE WAY', drive.but, 'pg-dr-but');
      addRow('MOVES', drive.moves, 'pg-dr-moves');
      addRow("WON'T GIVE UP", drive.wontGiveUp, 'pg-dr-line');
      dCard.append(grid);
      sheet.append(dCard);
      continue;
    }

    // 4. Scenario's Threads in motion -> stepped pressure lanes
    if (type === 'Scenario' && key === 'threads in motion') {
      const parsed = parseThreads([{ id: 's', type: 'Scenario', name: 'Scenario', body, updatedAt: 0 }]);
      if (parsed.length) {
        sheet.append(el('h4', rawHeading));
        const wrap = el('div', undefined, 'pg-tracks pg-tracks-compact');
        parsed.forEach((th, idx) => {
          const tCard = el('div', undefined, 'pg-track-card');
          const hd = el('div', undefined, 'pg-track-head');
          hd.append(el('span', `0${idx + 1}`, 'pg-track-num'), el('strong', th.title, 'pg-track-title'));
          tCard.append(hd);
          const steps = el('div', undefined, 'pg-track-steps');
          th.steps.forEach((st, sIdx) => {
            const stop = el('div', undefined, `pg-track-step${sIdx === 0 ? ' pg-step-now' : ''}`);
            const stepLabel = sIdx === 0 ? '01 · NOW' : `0${sIdx + 1} · ${sIdx === 1 ? 'NEXT' : 'THEN'}`;
            stop.append(el('span', stepLabel, 'pg-step-tag'), el('span', st, 'pg-step-text'));
            steps.append(stop);
          });
          tCard.append(steps);
          wrap.append(tCard);
        });
        sheet.append(wrap);
        continue;
      }
    }

    sheet.append(el('h4', rawHeading));
    renderSectionLines(sheet, content, false);
  }
  target.append(sheet);
}

const OOC_LABEL = /^[ \t]*[*_#]*[ \t]*ooc(?:[ \t]+note)?[ \t]*[*_:]*[ \t]*$/i;
function oocNote(info: string, body: string): string | null {
  if (OOC_LABEL.test(info)) return body.trim();
  const lines = body.split('\n'); const first = lines.findIndex(l => l.trim());
  return !info.trim() && first >= 0 && OOC_LABEL.test(lines[first]) ? lines.slice(first + 1).join('\n').trim() : null;
}
const DRY_LABEL = /^[ \t]*[*_#]*[ \t]*dry[ -]?run[ \t]*[*_:]*[ \t]*$/i;
function dryRunAsk(info: string, body: string): string | null {
  if (DRY_LABEL.test(info)) return body.trim();
  const lines = body.split('\n'); const first = lines.findIndex(l => l.trim());
  return !info.trim() && first >= 0 && DRY_LABEL.test(lines[first]) ? lines.slice(first + 1).join('\n').trim() : null;
}

let askForDryRun: ((what: string) => void) | null = null;
let openBoardFromChat: (() => void) | null = null;

function dryRunBox(what: string, live: boolean): HTMLElement {
  const box = el('div', undefined, 'pg-ooc');
  const head = el('div', undefined, 'pg-ooc-head');
  const go = el('button', 'Send it', 'pg-btn pg-primary'); go.type = 'button'; go.disabled = live;
  head.append(el('span', 'Paige wants another look at what your model sees'), go);
  go.addEventListener('click', () => askForDryRun?.(what));
  box.append(head, el('p', what, 'pg-note'));
  return box;
}

function oocBox(note: string): HTMLElement {
  const box = el('div', undefined, 'pg-ooc');
  const head = el('div', undefined, 'pg-ooc-head');
  const copy = el('button', 'Copy', 'pg-btn pg-btn-sm'); copy.type = 'button';
  head.append(el('span', 'For your roleplay chat'), copy);
  const text = el('pre', note, 'pg-pre');
  copy.addEventListener('click', () => {
    const done = () => { copy.textContent = 'Copied'; setTimeout(() => { copy.textContent = 'Copy'; }, 2000); };
    const fallback = () => { const range = document.createRange(); range.selectNodeContents(text); const sel = getSelection(); sel?.removeAllRanges(); sel?.addRange(range); copy.textContent = 'Selected, copy it'; };
    try { void navigator.clipboard.writeText(note).then(done, fallback); } catch { fallback(); }
  });
  box.append(head, text);
  return box;
}

/** Keeps diagrams out of the chat stream: board notes show as a compact studio link pill instead of inline diagrams. */
/** What the player's character knows when the story starts, open and readable right in the chat. */
function dayOneBox(body: string): HTMLElement {
  const box = el('section', undefined, 'pg-dayone'); box.setAttribute('aria-label', 'What you know on day one');
  box.append(el('h4', 'What you know on day one'));
  prose(box, body.replace(/^\s*[*_]*Name[*_]*\s*:.*\n?/i, '').trim());
  return box;
}
function boardNoticePill(name: string, open: boolean, live: boolean): HTMLElement {
  const pill = el('div', undefined, 'pg-board-pill');
  const dot = el('span', '✦', 'pg-board-pill-icon');
  const label = el('span', open ? (live ? `Sketching “${name}” on Paige’s desk…` : `“${name}” didn’t finish saving`) : `Pinned “${name}” to Paige’s desk`, 'pg-board-pill-text');
  pill.append(dot, label);
  if (!open) {
    const go = el('button', 'View Board →', 'pg-btn pg-btn-sm'); go.type = 'button';
    go.addEventListener('click', () => openBoardFromChat?.());
    pill.append(go);
  }
  return pill;
}

function makeSwatchesDots(body: string): HTMLElement | null {
  const swatches = extractSwatches(body);
  if (!swatches.length) return null;
  const wrap = el('span', undefined, 'pg-dot-strip');
  for (const sw of swatches) {
    const dot = el('i', undefined, 'pg-color-dot');
    dot.style.background = sw.hex;
    dot.title = `${sw.part}: ${sw.name}`;
    wrap.append(dot);
  }
  return wrap;
}

function roleSub(type: BlockType, body: string): string {
  if (type === 'Main character') return fieldOf(body, 'Occupation') || fieldOf(body, 'Role') || '';
  if (type === 'Side character' || type === 'Persona') return fieldOf(body, 'Role') || '';
  if (type === 'Location' || type === 'Faction') return fieldOf(body, 'Type') || '';
  if (type === 'Scenario') return fieldOf(body, 'Location') || fieldOf(body, 'Genre') || '';
  return '';
}

function ticket(type: BlockType, body: string, tag = 'in your notebook', rawInfo = ''): HTMLElement {
  const name = type === 'Scenario' || type === 'First message'
    ? ''
    : (/^\s*[*_]*Name[*_]*\s*:\s*(.+)$/im.exec(body)?.[1] ?? '').replace(/[*_]+/g, '').trim()
      || (type === 'Notes' && /cast\s+map/i.test(rawInfo) ? 'Cast map' : '');

  if (type === 'Notes' && /^(?:how they fit|cast map|the plan)$/i.test(name)) {
    const isOpen = tag === 'writing…' || tag.includes('not finished');
    return boardNoticePill(name, isOpen, tag === 'writing…');
  }

  const meta = TYPE_BADGE[type];
  const box = el('details', undefined, 'pg-card');
  box.style.setProperty('--pg-accent', meta.color);
  const head = el('summary');
  const badge = el('span', meta.code, 'pg-badge');
  badge.style.color = meta.color;
  badge.style.borderColor = `${meta.color}4d`;

  const titleText = name || (type === 'First message' ? body.trim().split('\n')[0].slice(0, 68) : type);
  const nameSpan = el('span', titleText, 'pg-card-name');
  head.append(badge, nameSpan);

  const sub = roleSub(type, body);
  if (sub) head.append(el('span', trimWords(sub, 44), 'pg-card-role'));

  const dots = makeSwatchesDots(body);
  if (dots) head.append(dots);

  head.append(el('span', tag, 'pg-card-tag'));
  const inner = el('div', undefined, 'pg-inner');
  dossierBody(inner, type, body.trim());
  box.append(head, inner);
  return box;
}

function message(target: HTMLElement, text: string, live = false, savedNotes = false) {
  const fences = /(^|\n)[ \t]*(```+|~~~+)([^\n]*)\n([\s\S]*?)(?:\n[ \t]*\2[ \t]*(?=\n|$)|$)/g;
  let at = 0;
  for (const m of text.matchAll(fences)) {
    prose(target, text.slice(at, m.index! + m[1].length));
    at = m.index! + m[0].length;
    const info = m[3].trim();
    let rawLabel = info;
    let body = m[4];
    if (isRemember(m[3], m[4])) continue;
    const ooc = oocNote(m[3], m[4]);
    if (ooc !== null) { target.append(oocBox(ooc)); continue; }
    const again = dryRunAsk(m[3], m[4]);
    if (again !== null) { target.append(dryRunBox(again, live)); continue; }
    let type = info ? labelOf(info) : null;
    if (!type) {
      const lines = body.split('\n'); const first = lines.findIndex(l => l.trim());
      rawLabel = first >= 0 ? lines[first] : '';
      type = first >= 0 ? labelOf(lines[first]) : null;
      if (type) body = lines.slice(first + 1).join('\n');
    }
    const open = !/\n[ \t]*(```+|~~~+)[ \t]*$/.test(m[0]);
    // The current note is available from the saved link, even on older turns.
    if ((live || savedNotes) && !open && type === 'Notes' && !/^(?:how they fit|cast map|the plan|day one)$/i.test(fieldOf(body, 'Name')) && !/cast\s+map/i.test(rawLabel)) continue;
    if (type === 'Notes' && /^day one$/i.test(fieldOf(body, 'Name'))) { target.append(dayOneBox(body)); continue; }
    target.append(type ? ticket(type, body, open ? (live ? 'writing…' : 'not finished') : 'saved', rawLabel) : el('pre', body, 'pg-pre'));
  }
  prose(target, text.slice(at));
}

const STYLES = `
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
.pg-app .pg-hold{display:grid;gap:7px;margin:10px 0;padding:12px;font:13px/1.5 var(--pg-sans);border-left:3px solid var(--pg-amber);background:#ffbb5410;border-radius:6px}
.pg-app .pg-hold strong{color:var(--pg-amber)}
.pg-app .pg-hold small{color:var(--pg-pencil);font-size:12px}
.pg-app .pg-premise{width:min(600px,94vw);max-height:86dvh;overflow:auto;padding:20px;color:var(--pg-ink);background:var(--pg-desk);border:1px solid var(--pg-edge-hi);border-radius:13px;margin:auto;font:14px/1.5 var(--pg-sans)}
.pg-app .pg-premise::backdrop{background:#060712bc}
.pg-premise h3{margin:0 0 14px}.pg-premise label{display:flex;gap:8px;align-items:center}
.pg-premise textarea{width:100%;min-height:96px}
.pg-premise summary{padding:10px 0;border-top:1px solid var(--pg-edge);cursor:pointer;color:var(--pg-violet)}
.pg-premise .pg-row{justify-content:flex-end;margin-top:16px}
.pg-premise pre{font:13px/1.5 var(--pg-sans);white-space:pre-wrap;overflow-wrap:anywhere;padding:10px;background:#ffffff08}
.pg-app .pg-chips .pg-pin[aria-pressed=true]{border-color:var(--pg-amber);color:var(--pg-amber)}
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

const TYPE_ORDER: BlockType[] = [...BLOCK_TYPES];
const COMMANDS: [string, string, string][] = [['Skip', 'skip', 'Leave this part empty and move on'], ['You decide', 'you decide', 'Paige fills it in from what you have so far'], ['Back', 'back', 'Reopen the last part'], ['What’s done', 'sheet', 'Paige lists everything finished so far'], ['Next', 'next', 'Finish this piece and pick the next one'], ['Done', 'done', 'Wrap up with what you have']];

type ViewKey = 'chat' | 'board' | 'sheet' | 'settings';

export function setup(ctx: SpindleFrontendContext, options: { castPollMs?: number } = {}) {
  let closed = false, busy = false, remoteBusy = false, session: Session | null = null, snapshot: Snapshot | null = null;
  let streaming: { node: HTMLElement; text: string } | null = null;
  let keepReading = false;
  let castTimer: ReturnType<typeof setInterval> | null = null;
  const rpc = createRpc(ctx, (next, nextBusy) => { if (closed) return; remoteBusy = nextBusy; if (!busy) { session = next; render(); } });
  const tab = ctx.ui.registerDrawerTab({
    id: 'paige', title: 'Paige', shortName: 'Paige',
    description: 'Build characters, a scenario and lore with Paige, map how they fit on the Board, then make the card',
    keywords: ['character', 'card', 'lorebook', 'scenario', 'creator', 'persona', 'writing', 'board'],
    iconSvg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><circle cx="5" cy="6" r="2"/><circle cx="19" cy="6" r="2"/><circle cx="5" cy="18" r="2"/><circle cx="19" cy="18" r="2"/><path d="M6.7 7.3 9.7 10M17.3 7.3 14.3 10M6.7 16.7 9.7 14M17.3 16.7 14.3 14"/></svg>',
  });
  const removeStyle = ctx.dom.addStyle(STYLES + '\n' + DESK_STYLES);
  const app = el('div', undefined, 'pg-app'); tab.root.append(app);

  let modal: { root: HTMLElement; dismiss(): void; onDismiss(handler: () => void): () => void } | null = null;
  let full = false;
  let boardCtrl: ReturnType<typeof createDesk> | null = null;
  type LayoutMode = 'split' | 'board' | 'wide';
  let layout: LayoutMode = (() => { try { const v = localStorage.getItem('paige.layout'); return v === 'wide' || v === 'board' ? v : 'split'; } catch { return 'split'; } })();
  let current: ViewKey = 'chat';
  let rightPane: 'board' | 'sheet' = (() => { try { return localStorage.getItem('paige.right') === 'sheet' ? 'sheet' : 'board'; } catch { return 'board'; } })();
  const canFull = typeof (ctx.ui as { showModal?: unknown }).showModal === 'function';
  const fullPref = () => { try { return localStorage.getItem('paige.full') === '1'; } catch { return false; } };
  function setFull(on: boolean, remember = true) {
    if (closed || on === full || (on && !canFull)) return;
    const places = [...app.querySelectorAll<HTMLElement>('.pg-log, .pg-scroll, .pg-board-scroll')].map(node => [node, node.scrollTop] as const);
    if (on) {
      try { modal = ctx.ui.showModal({ title: 'Paige', width: 4000, maxHeight: 4000, persistent: true }); }
      catch { notify('Lumiverse wouldn’t open a full-screen window for Paige.', true); return; }
      const body = modal.root.parentElement, box = body?.parentElement;
      if (box && body) {
        box.style.height = box.style.maxHeight; box.style.background = '#0a0c12';
        (box.firstElementChild as HTMLElement | null)?.style.setProperty('display', 'none');
        Object.assign(body.style, { padding: '0', overflow: 'hidden', display: 'flex', flexDirection: 'column', minHeight: '0' });
      }
      Object.assign(modal.root.style, { flex: '1', minHeight: '0', display: 'flex', justifyContent: 'center' });
      modal.root.append(app);
      modal.onDismiss(() => { if (full) { modal = null; setFull(false); } });
    } else {
      tab.root.append(app);
      const open = modal; modal = null; open?.dismiss();
    }
    full = on; app.classList.toggle('pg-full', on); setFullLook(on); applyLayout();
    const backToPlace = () => { for (const [node, top] of places) node.scrollTop = top; };
    backToPlace(); requestAnimationFrame(backToPlace);
    keepReading = true;
    if (remember) { try { localStorage.setItem('paige.full', on ? '1' : '0'); } catch { /* not kept */ } }
    fitSoon();
  }
  const onKey = (e: KeyboardEvent) => {
    if (!full || e.key !== 'Escape' || e.defaultPrevented) return;
    e.preventDefault();
    if (layout === 'board') { layout = 'split'; current = 'chat'; rightPane = 'board'; try { localStorage.setItem('paige.layout', 'split'); } catch { /* not kept */ } applyLayout(); }
    else setFull(false);
  };
  document.addEventListener('keydown', onKey);
  const offActivate = typeof tab.onActivate === 'function' ? tab.onActivate(() => { if (fullPref() && window.innerWidth >= 760) setFull(true, false); }) : () => {};

  // ── Header and Navigation ──
  const top = el('div', undefined, 'pg-top');
  const brand = el('div', undefined, 'pg-brand');
  const mark = el('span', undefined, 'pg-mark');
  mark.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><circle cx="5" cy="6" r="1.8"/><circle cx="19" cy="6" r="1.8"/><circle cx="19" cy="18" r="1.8"/><path d="M6.6 7.2 9.6 10M17.4 7.2 14.4 10M17.4 16.8 14.4 14"/></svg>';
  const title = el('h1', 'Paige', 'pg-title');
  brand.append(mark, title);
  const sub = el('p', 'Cast board, character dossiers, and lore — built live into a card.', 'pg-sub');

  const fullButton = el('button', undefined, 'pg-full-btn'); fullButton.type = 'button';
  const fullLabel = el('span');
  const setFullLook = (on: boolean) => {
    fullButton.innerHTML = on
      ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/></svg>'
      : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>';
    fullLabel.textContent = on ? 'Back to side panel' : 'Full screen';
    fullButton.append(fullLabel);
    fullButton.title = on ? 'Put Paige back in the side panel (Esc)' : 'Open Paige over the whole window';
  };
  setFullLook(false);
  fullButton.addEventListener('click', () => setFull(!full));

  const LAYOUT_OPTIONS: [LayoutMode, string, string][] = [
    ['split', 'Side by side', 'Chat on the left, Story Board or Notebook on the right'],
    ['board', 'Full board', 'Expand the Story Board across the whole window'],
    ['wide', 'Wide chat', 'One wide column across the window'],
  ];
  const layoutSwitch = el('div', undefined, 'pg-layout'); layoutSwitch.setAttribute('role', 'group'); layoutSwitch.setAttribute('aria-label', 'Full screen layout');
  const layoutButtons = LAYOUT_OPTIONS.map(([kind, label, hint]) => {
    const b = el('button', label); b.type = 'button'; b.title = hint;
    b.addEventListener('click', () => {
      layout = kind;
      if (kind === 'board') current = 'board';
      else if (kind === 'split' && current === 'board') { current = 'chat'; rightPane = 'board'; }
      try { localStorage.setItem('paige.layout', kind); } catch { /* not kept */ }
      applyLayout();
    });
    layoutSwitch.append(b); return b;
  });
  function applyLayout() {
    const split = full && layout === 'split';
    const boardMax = full && layout === 'board';
    app.classList.toggle('pg-split', split);
    app.classList.toggle('pg-board-max', boardMax);
    app.classList.toggle('pg-wide', full && layout === 'wide');
    if (boardMax) current = 'board';
    layoutButtons.forEach((b, i) => b.setAttribute('aria-pressed', String(LAYOUT_OPTIONS[i][0] === layout)));
    layoutSwitch.hidden = !full;
    boardCtrl?.render(session);
    show(current);
  }
  layoutSwitch.hidden = true;

  const bringButton = el('button', 'Bring a card', 'pg-full-btn pg-bring'); bringButton.type = 'button';
  bringButton.title = 'Bring a card you’ve played back to Paige to fix it';
  bringButton.insertAdjacentHTML('afterbegin', '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14.5 4.5l5 5L9 20H4v-5z"/><path d="M12.5 6.5l5 5"/></svg>');
  const startOver = el('button', undefined, 'pg-full-btn pg-new'); startOver.type = 'button';
  const startOverLabel = el('span', 'Start over');
  startOver.title = 'Clear the chat and notebook for a new card. Cards you already made stay in Lumiverse.';
  startOver.insertAdjacentHTML('afterbegin', '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12a8 8 0 1 0 2.4-5.7"/><path d="M4 4v4h4"/></svg>');
  startOver.append(startOverLabel);
  top.append(brand, sub, startOver, bringButton, layoutSwitch, fullButton);

  const tabs = el('div', undefined, 'pg-tabs'); tabs.setAttribute('role', 'tablist');
  const views: Record<ViewKey, HTMLElement> = {
    chat: el('section', undefined, 'pg-view'),
    board: el('section', undefined, 'pg-view pg-board-surface'),
    sheet: el('section', undefined, 'pg-view'),
    settings: el('section', undefined, 'pg-view'),
  };
  views.board.id = 'pg-board-view';
  views.sheet.id = 'pg-sheet-view';
  const tabButtons = {} as Record<ViewKey, HTMLButtonElement>;

  function show(name: ViewKey) {
    cardsView.hidden = true; tabs.hidden = false;
    const split = app.classList.contains('pg-split');
    if (split && (name === 'board' || name === 'sheet')) {
      rightPane = name;
      try { localStorage.setItem('paige.right', rightPane); } catch { /* not kept */ }
      if (current !== 'settings') current = 'chat';
    } else {
      current = name;
      if (name === 'board' || name === 'sheet') {
        rightPane = name;
        try { localStorage.setItem('paige.right', rightPane); } catch { /* not kept */ }
      }
    }

    const left: ViewKey = split ? (current === 'settings' ? 'settings' : 'chat') : current;
    for (const [key, view] of Object.entries(views) as [ViewKey, HTMLElement][]) {
      const visible = split ? (key === left || key === rightPane) : key === current;
      view.hidden = !visible;
      tabButtons[key].setAttribute('aria-selected', String(split ? key === left : key === current));
      if (split && key === rightPane) tabButtons[key].dataset.splitRight = 'true';
      else delete tabButtons[key].dataset.splitRight;
    }
    try { localStorage.setItem('paige.tab', current); } catch { /* not kept */ }
    if ((left === 'chat' || current === 'chat') && !keepReading) log.scrollTop = log.scrollHeight;
    fitSoon();
  }

  for (const [key, label] of [['chat', 'Chat'], ['board', 'Board'], ['sheet', 'Notebook'], ['settings', 'Settings']] as const) {
    const b = el('button', label); b.type = 'button'; b.setAttribute('role', 'tab');
    b.addEventListener('click', () => {
      if (full && layout === 'board' && key !== 'board') {
        layout = 'split';
        try { localStorage.setItem('paige.layout', 'split'); } catch { /* not kept */ }
        if (key === 'sheet') { current = 'chat'; rightPane = 'sheet'; }
        else current = key;
        applyLayout();
        return;
      }
      show(key);
    });
    tabButtons[key] = b; tabs.append(b);
  }
  openBoardFromChat = () => show('board');

  const cardsView = el('section', undefined, 'pg-view pg-cards'); cardsView.hidden = true;
  const panes = el('div', undefined, 'pg-panes');
  panes.append(views.chat, views.settings, views.board, views.sheet, cardsView);
  app.append(top, tabs, panes);

  // ── Live Story Board ──
  const boardScroll = el('div', undefined, 'pg-board-scroll');
  function openBlockOnSheet(blockId: string) {
    selectNotebook(false);
    if (full && layout === 'board') {
      layout = 'split'; current = 'chat'; rightPane = 'sheet';
      try { localStorage.setItem('paige.layout', 'split'); } catch { /* not kept */ }
      applyLayout();
    } else {
      show('sheet');
    }
    requestAnimationFrame(() => {
      const target = pieces.querySelector<HTMLDetailsElement>(`details[data-id="${CSS.escape(blockId)}"]`);
      if (!target) return;
      target.open = true;
      target.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      target.classList.add('pg-flash');
      setTimeout(() => target.classList.remove('pg-flash'), 1500);
    });
  }
  function toggleFullBoard() {
    if (!full) {
      if (canFull) {
        layout = 'board'; current = 'board';
        try { localStorage.setItem('paige.layout', 'board'); } catch { /* not kept */ }
        setFull(true);
      } else {
        show('board');
      }
      return;
    }
    if (layout !== 'board') {
      layout = 'board'; current = 'board';
      try { localStorage.setItem('paige.layout', 'board'); } catch { /* not kept */ }
      applyLayout();
    } else {
      layout = 'split'; current = 'chat'; rightPane = 'board';
      try { localStorage.setItem('paige.layout', 'split'); } catch { /* not kept */ }
      applyLayout();
    }
  }
  boardCtrl = createDesk({
    onOpenBlock: openBlockOnSheet,
    isExpanded: () => full && layout === 'board',
    onToggleExpand: canFull ? toggleFullBoard : undefined,
  });
  boardScroll.append(boardCtrl.root);
  views.board.append(boardScroll);

  // ── Chat ──
  const log = el('div', undefined, 'pg-log pg-page'); log.setAttribute('aria-live', 'polite');
  for (const kind of ['wheel', 'touchmove']) log.addEventListener(kind, () => { if (!streaming) keepReading = false; }, { passive: true });
  const compose = el('div', undefined, 'pg-compose');
  const chips = el('div', undefined, 'pg-chips');
  const commandButtons: HTMLButtonElement[] = [];
  for (const [label, command, hint] of COMMANDS) {
    const b = el('button', label); b.type = 'button'; b.title = hint;
    b.addEventListener('click', () => void sendText(command)); chips.append(b);
    b.dataset.command = command; commandButtons.push(b);
  }
  const mode = el('div', undefined, 'pg-mode'); mode.setAttribute('role', 'group'); mode.setAttribute('aria-label', 'Interview');
  const MODES: [Mode, string, string, string][] = [
    ['full', 'Full interview', 'Paige asks about the things that matter, a few at once, then writes each piece in full.', 'Full interview is on. Paige asks about the things that matter, then writes each piece.'],
    ['quick', 'Quick draft', 'Paige drafts the whole piece from your pitch, then fixes the weak spots with you.', 'Quick draft is on. Paige will rough out each piece, then go after the weak spots.'],
    ['surprise', 'Surprise me', 'You settle what your character knows on day one. Paige builds the rest out of sight, so you find it out by playing.', 'Surprise me is on. Tell Paige the idea and who’s in it. She’ll write what you know on day one, and keep the rest to herself.'],
  ];
  const modeButtons = MODES.map(([m, label, hint, said]) => {
    const b = el('button', label); b.type = 'button';
    b.title = hint;
    b.addEventListener('click', () => { if (session?.mode !== m) void act(() => rpc.request<Session>('setMode', { mode: m }).then(s => { session = s; notify(said); })); });
    mode.append(b); return b;
  });
  const premise = premisePanel({
    save: (s, enabled, brief) => act(async () => {
      session = await rpc.request<Session>('setAdultPremise', { sessionId: s.id, previous: s.adultPremise ?? null, enabled, brief });
      notify(enabled ? 'Adult premise pinned for this card.' : 'Premise unpinned. Your notebook is unchanged.');
    }),
    decide: (s, turn, apply) => act(async () => {
      session = await rpc.request<Session>('resolveDraft', { sessionId: s.id, at: turn.at, key: turn.holdKey, apply });
      notify(apply ? 'Draft saved to the notebook.' : 'Original pieces kept.');
    }),
  });
  premise.pin.classList.add('pg-pin');
  app.append(premise.dialog);
  chips.append(premise.pin, mode);
  const box = el('textarea'); box.rows = 1; box.placeholder = 'Answer Paige…'; box.setAttribute('aria-label', 'Your message');
  const sendButton = el('button', undefined, 'pg-icon-btn pg-send'); sendButton.type = 'button'; sendButton.setAttribute('aria-label', 'Send'); sendButton.title = 'Send';
  sendButton.insertAdjacentHTML('afterbegin', '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5"/><path d="M6 11l6-6 6 6"/></svg>');
  const stopButton = el('button', undefined, 'pg-icon-btn pg-stop'); stopButton.type = 'button'; stopButton.setAttribute('aria-label', 'Stop'); stopButton.title = 'Stop';
  stopButton.insertAdjacentHTML('afterbegin', '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="7" y="7" width="10" height="10" rx="2" fill="currentColor"/></svg>');
  const retryButton = el('button', '↻ Retry', 'pg-retry'); retryButton.type = 'button'; retryButton.title = 'Take back Paige’s last reply and ask again';
  chips.insertBefore(retryButton, mode);
  const status = el('div', undefined, 'pg-status'); status.setAttribute('role', 'status');

  const picButton = el('button', undefined, 'pg-icon-btn pg-pic-btn'); picButton.type = 'button';
  picButton.title = 'Send a picture: a character, a place or a mood'; picButton.setAttribute('aria-label', 'Add a picture');
  picButton.insertAdjacentHTML('afterbegin', '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="10" r="1.8"/><path d="M21 16l-5-5-8 8"/></svg>');
  const picFile = el('input'); picFile.type = 'file'; picFile.accept = 'image/*'; picFile.hidden = true;
  const pending = el('div', undefined, 'pg-pending'); pending.hidden = true;
  let pendingPicture: { data: string; mime: PictureMime; url: string } | null = null;
  const row = el('div', undefined, 'pg-inputbar'); row.append(picButton, box, sendButton, stopButton);
  // Surprise me: one button that builds, finishes, checks, or points at Make my card, whichever comes next.
  const buildBar = el('div', undefined, 'pg-build'); buildBar.hidden = true;
  const buildText = el('span'), buildButton = el('button', 'Build the rest', 'pg-btn pg-primary'); buildButton.type = 'button';
  buildBar.append(buildText, buildButton);
  buildButton.addEventListener('click', () => {
    if (session && buildStage(session) === 'done') { show('sheet'); selectNotebook(false); make.scrollIntoView({ block: 'start' }); return; }
    void build();
  });
  compose.append(buildBar, chips, pending, row, status, picFile);

  const showPending = () => {
    pending.replaceChildren(); pending.hidden = !pendingPicture;
    if (!pendingPicture) { box.placeholder = 'Answer Paige…'; return; }
    const img = el('img'); img.src = pendingPicture.url; img.alt = 'Picture to send';
    const drop = el('button', 'Remove', 'pg-btn pg-btn-sm'); drop.type = 'button';
    drop.addEventListener('click', () => { pendingPicture = null; showPending(); });
    pending.append(img, el('span', 'Goes with your next message.'), drop);
    box.placeholder = 'Who or what is it?';
  };
  async function takePicture(file: File | null | undefined) {
    if (!file || !file.type.startsWith('image/')) return;
    try { pendingPicture = await shrink(file); showPending(); box.focus(); }
    catch { notify('That picture couldn’t be opened. Try a JPEG, PNG or WebP.', true); }
  }
  picButton.addEventListener('click', () => picFile.click());
  picFile.addEventListener('change', () => { void takePicture(picFile.files?.[0]); picFile.value = ''; });
  box.addEventListener('paste', e => {
    const file = [...(e.clipboardData?.items ?? [])].find(i => i.kind === 'file' && i.type.startsWith('image/'))?.getAsFile();
    if (file) { e.preventDefault(); void takePicture(file); }
  });
  views.chat.addEventListener('dragover', e => { if ([...(e.dataTransfer?.items ?? [])].some(i => i.kind === 'file')) { e.preventDefault(); app.classList.add('pg-dropping'); } });
  views.chat.addEventListener('dragleave', e => { if (e.target === views.chat || !views.chat.contains(e.relatedTarget as Node)) app.classList.remove('pg-dropping'); });
  views.chat.addEventListener('drop', e => { app.classList.remove('pg-dropping'); const file = e.dataTransfer?.files?.[0]; if (file) { e.preventDefault(); void takePicture(file); } });

  const fixBar = el('div', undefined, 'pg-fixbar'); fixBar.hidden = true;
  const fixTitle = el('span', '', 'pg-fix-title');
  const readBox = el('input'); readBox.type = 'checkbox';
  const readRow = el('label', undefined, 'pg-fix-read'); readRow.append(readBox, el('span', 'Let Paige read the roleplay'));
  const chatPick = el('select'); chatPick.setAttribute('aria-label', 'Which chat Paige reads'); chatPick.hidden = true;
  const reachPick = el('select'); reachPick.setAttribute('aria-label', 'How far back Paige reads'); reachPick.hidden = true;
  reachPick.title = 'How far back Paige reads. Further back costs more on every message.';
  for (const r of REACHES) { const o = el('option', REACH_NAMES[r]); o.value = r; reachPick.append(o); }
  const readNote = el('div', '', 'pg-note pg-fix-note');
  const seeButton = el('button', 'What the model sees', 'pg-btn pg-btn-sm'); seeButton.type = 'button'; seeButton.hidden = true;
  seeButton.title = 'Send Paige the full prompt your main model gets for this chat: the preset, the card, the lorebook and extensions. Sent once, with your next message.';
  seeButton.addEventListener('click', () => void sendDryRun());
  askForDryRun = what => void sendDryRun(`Here’s another look at what my main model sees. You wanted to check: ${what}`);
  const loreButton = el('button', 'Check lore', 'pg-btn pg-btn-sm');
  loreButton.title = 'Check which saved character profiles reached this chat. No model call.';
  const loreReport = el('div', '', 'pg-note pg-report');
  loreReport.hidden = true;
  loreReport.setAttribute('role', 'status');
  loreButton.onclick = async () => {
    if (loreReport.textContent && !loreReport.hidden) { clearLore(); return; }
    const chat = session?.roleplay?.chatId;
    const id = session?.id;
    loreButton.disabled = true;
    try {
      const result = await rpc.request<string>('checkLore');
      if (id !== session?.id || !session?.roleplay?.on || session.roleplay.chatId !== chat) return;
      loreReport.textContent = result;
      loreReport.hidden = false;
      loreButton.textContent = 'Close lore check';
    } catch (err) { notify(err instanceof Error ? err.message : 'Couldn’t check lore.', true); }
    finally { loreButton.disabled = false; }
  };
  function clearLore() {
    loreReport.hidden = true;
    loreReport.textContent = '';
    loreButton.textContent = 'Check lore';
  }
  const fixLine = el('div', undefined, 'pg-fix-line'); fixLine.append(fixTitle, readRow, chatPick, reachPick, loreButton, seeButton);
  fixBar.append(fixLine, readNote, loreReport);
  views.chat.append(fixBar, log, compose);
  const brainstorm = el('button', 'Brainstorm', 'pg-spark'); brainstorm.type = 'button';
  chips.prepend(brainstorm);
  const ideas = el('section', undefined, 'pg-scroll pg-ideas'); ideas.hidden = true;
  const ideasBack = el('button', 'Back to chat', 'pg-btn pg-btn-sm');
  const ideaStart = el('button', 'Pitch three ideas', 'pg-btn pg-primary');
  const ideasHead = el('div', undefined, 'pg-row');
  ideasHead.append(el('h2', 'Brainstorm'), ideasBack);
  ideas.append(ideasHead, el('p', 'Pick a mix or let Paige surprise you. Pitches stay in Chat until you decide what to build.', 'pg-note'));
  function choice(title: string, items: string[], parent = ideas) {
    const input = el('select');
    input.setAttribute('aria-label', title);
    const field = el('label', title, 'pg-field');
    for (const item of items) input.append(el('option', item));
    field.append(input); parent.append(field);
    return input;
  }
  const agency = choice('Who takes the lead?', ['Surprise me', 'Let the world bring me a story', 'Let me find my own way', 'A bit of both']);
  ideas.append(el('strong', 'Mix play styles'));
  const mix = el('div', undefined, 'pg-mix');
  const styles = PLAY_STYLES.map(([style, hook]) => {
    const button = el('button'); button.type = 'button'; button.setAttribute('aria-pressed', 'false');
    button.append(el('strong', style), el('span', hook));
    button.onclick = () => button.setAttribute('aria-pressed', String(button.getAttribute('aria-pressed') !== 'true'));
    mix.append(button);
    return { button, style };
  });
  ideas.append(mix);
  const settingsRow = el('div', undefined, 'pg-idea-options');
  const heat = choice('Content', ['My preferences', 'Nonsexual', 'Suggestive', 'Explicit'], settingsRow);
  const explicitStyle = styles.find(s => s.style === 'Explicit playground')!.button;
  heat.onchange = () => {
    explicitStyle.disabled = heat.value === 'Nonsexual' || heat.value === 'Suggestive';
    if (explicitStyle.disabled) explicitStyle.setAttribute('aria-pressed', 'false');
  };
  const plot = choice('Plot', ['Any amount', 'No plot', 'Light', 'Balanced', 'Plot-heavy'], settingsRow);
  const seed = el('textarea'); seed.rows = 2; seed.maxLength = 4000;
  seed.placeholder = 'A place, a dynamic, a game you like…';
  const seedField = el('label', 'Anything to start with? (optional)', 'pg-field'); seedField.append(seed);
  const resetIdeas = el('button', 'Reset', 'pg-btn');
  function clearIdeas() {
    styles.forEach(({ button }) => button.setAttribute('aria-pressed', 'false'));
    for (const input of [agency, heat, plot]) input.selectedIndex = 0;
    explicitStyle.disabled = false; seed.value = '';
  };
  resetIdeas.onclick = clearIdeas;
  const ideasFoot = el('div', undefined, 'pg-row'); ideasFoot.append(ideaStart, resetIdeas);
  ideas.append(settingsRow, seedField, ideasFoot);
  views.chat.append(ideas);
  function showIdeas(on: boolean) {
    ideas.hidden = !on;
    log.hidden = compose.hidden = on;
    if (on) { ideas.scrollTop = 0; ideasBack.focus(); }
  }
  brainstorm.onclick = () => showIdeas(true);
  ideasBack.onclick = () => { showIdeas(false); brainstorm.focus(); };
  ideas.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); ideasBack.click(); } });
  ideaStart.onclick = () => {
    const selected = styles.filter(s => s.button.getAttribute('aria-pressed') === 'true').map(s => s.style);
    const message = ideaRequest(selected, agency.value, heat.value, plot.value, seed.value);
    runCheck('brainstorm', message);
  };


  const grow = () => {
    const room = Math.max(44, Math.min(180, Math.floor((app.clientHeight || 600) * 0.36)));
    box.style.height = 'auto'; box.style.height = `${Math.min(box.scrollHeight, room)}px`;
  };
  box.addEventListener('input', grow);

  const view = (globalThis as { visualViewport?: VisualViewport }).visualViewport;
  const hostNumber = (name: string): number | null => {
    const value = parseFloat(getComputedStyle(document.documentElement).getPropertyValue(name));
    return Number.isFinite(value) ? value : null;
  };
  const visible = (): { top: number; height: number; keyboard: number } => {
    const height = hostNumber('--app-visual-viewport-height');
    if (height && height > 0) return { top: hostNumber('--app-visual-viewport-offset-top') ?? 0, height, keyboard: hostNumber('--app-keyboard-inset-bottom') ?? 0 };
    const h = view?.height ?? window.innerHeight;
    return { top: view?.offsetTop ?? 0, height: h, keyboard: window.innerHeight - h };
  };
  let fitTimers: ReturnType<typeof setTimeout>[] = [];
  const scroller = (): HTMLElement | null => {
    for (let node = app.parentElement; node && node !== document.body; node = node.parentElement) {
      const overflow = getComputedStyle(node).overflowY;
      if (overflow === 'auto' || overflow === 'scroll') return node;
    }
    return null;
  };
  const fit = () => {
    if (closed) return;
    if (full) {
      const keepFull = log.scrollHeight - log.scrollTop - log.clientHeight < 80;
      app.style.minHeight = '0'; app.style.height = '100%';
      if (!streaming && !keepReading && keepFull) log.scrollTop = log.scrollHeight;
      return;
    }
    if (app.offsetParent === null) return;
    const atBottom = log.scrollHeight - log.scrollTop - log.clientHeight < 80;
    const area = visible();
    const visibleTop = area.top, visibleBottom = area.top + area.height;
    const typing = document.activeElement === box && area.keyboard > 60;
    app.classList.toggle('pg-typing', typing);
    const outer = scroller();
    const above = visibleTop - app.getBoundingClientRect().top;
    if (outer && above > 1) outer.scrollTop -= above;
    const topPos = Math.max(app.getBoundingClientRect().top, visibleTop);
    app.style.minHeight = '0';
    app.style.height = `${Math.max(260, Math.round(visibleBottom - topPos))}px`;
    const over = app.getBoundingClientRect().bottom - visibleBottom;
    if (over > 1) app.style.height = `${Math.max(260, Math.round(visibleBottom - topPos - over))}px`;
    const spare = outer ? outer.scrollHeight - outer.clientHeight : 0;
    if (spare > 1) app.style.height = `${Math.max(260, app.getBoundingClientRect().height - spare)}px`;
    grow();
    if (!streaming && !keepReading && (atBottom || typing)) log.scrollTop = log.scrollHeight;
  };
  function fitSoon() { fit(); fitTimers.forEach(clearTimeout); fitTimers = [120, 350, 700].map(ms => setTimeout(fit, ms)); }
  view?.addEventListener('resize', fitSoon);
  view?.addEventListener('scroll', fit);
  window.addEventListener('resize', fitSoon);
  window.addEventListener('lumiverse:keyboard-viewport', fitSoon);
  box.addEventListener('focus', () => { keepReading = false; fitSoon(); });
  box.addEventListener('blur', () => setTimeout(fitSoon, 50));
  const seen = typeof ResizeObserver === 'function' ? new ResizeObserver(() => fitSoon()) : null;
  seen?.observe(tab.root);
  box.addEventListener('keydown', e => {
    const touch = matchMedia?.('(pointer: coarse)').matches;
    if (e.key === 'Enter' && !e.shiftKey && (!touch || e.metaKey || e.ctrlKey)) { e.preventDefault(); void sendText(box.value); }
  });
  sendButton.addEventListener('click', () => void sendText(box.value));
  let lookingUp: AbortController | undefined;
  stopButton.addEventListener('click', () => {
    lookingUp?.abort(); buildStopped = true;
    void rpc.request('stop').catch(() => {});
  });
  retryButton.addEventListener('click', () => void ([...(session?.turns ?? [])].reverse().find(t => t.role === 'user')?.build ? build(true) : talk('retry')));

  // ── Notebook (Case Dossiers + Make My Card) ──
  const sheetScroll = el('div', undefined, 'pg-scroll pg-page');
  const pieces = el('div');
  const notePieces = el('div');
  const cardPage = el('div', undefined, 'pg-card-page');
  const notePage = el('section', undefined, 'pg-checks pg-tests pg-private');
  const notebookSwitch = el('div', undefined, 'pg-seg pg-notebook-switch');
  notebookSwitch.setAttribute('role', 'group');
  notebookSwitch.setAttribute('aria-label', 'Notebook pages');
  const cardTab = el('button', 'Card pieces');
  const noteTab = el('button', 'Paige’s notes');
  cardTab.type = noteTab.type = 'button';
  notebookSwitch.append(cardTab, noteTab);
  function selectNotebook(notes: boolean) {
    cardPage.hidden = notes;
    notePage.hidden = !notes;
    cardTab.setAttribute('aria-pressed', String(!notes));
    noteTab.setAttribute('aria-pressed', String(notes));
    sheetScroll.scrollTop = 0;
  }
  cardTab.onclick = () => selectNotebook(false);
  noteTab.onclick = () => selectNotebook(true);
  selectNotebook(false);
  const make = el('section', undefined, 'pg-make');
  const makeTitle = el('h3', 'Make my card');
  const makeHint = el('p', 'Builds your card from these dossiers: the main character goes in the description, the scenario in the scenario field, and everyone and everything else in the card’s lorebook. Kept first messages become the greetings.', 'pg-note');
  const makeMeterSlot = el('div', undefined, 'pg-make-meter');
  const cardName = el('input'); cardName.type = 'text'; cardName.maxLength = 120;
  const nameField = el('label', undefined, 'pg-field'); nameField.append(el('span', 'Card name'), cardName);
  const looks = el('input'); looks.type = 'checkbox';
  try { looks.checked = localStorage.getItem('paige.looks') !== '0'; } catch { looks.checked = true; }
  looks.addEventListener('change', () => { try { localStorage.setItem('paige.looks', looks.checked ? '1' : '0'); } catch { /* not kept */ } });
  const looksText = el('span', 'Also send everyone’s looks to LumiCast, so they show up in Lumi Studio ready to draw');
  const looksRow = el('label', undefined, 'pg-check'); looksRow.append(looks, looksText);
  const lookAgain = el('input'); lookAgain.type = 'checkbox';
  const lookAgainText = el('span', '');
  const lookAgainRow = el('label', undefined, 'pg-check'); lookAgainRow.append(lookAgain, lookAgainText); lookAgainRow.hidden = true;
  looks.addEventListener('change', () => { lookAgainRow.hidden = !looks.checked || !lookAgainText.dataset.names; });
  const makeButton = el('button', 'Make my card', 'pg-btn pg-primary'); makeButton.type = 'button';
  const resendButton = el('button', 'Choose who to send', 'pg-btn'); resendButton.type = 'button';
  const makeStatus = el('div', undefined, 'pg-status'); makeStatus.setAttribute('role', 'status');
  const makeRow = el('div', undefined, 'pg-row'); makeRow.append(makeButton, resendButton);
  const pick = el('div', undefined, 'pg-pick'); pick.hidden = true;
  const cast = el('div', undefined, 'pg-cast'); cast.hidden = true; cast.setAttribute('role', 'status');
  const copyBox = el('input'); copyBox.type = 'checkbox';
  const copyRow = el('label', undefined, 'pg-check'); copyRow.append(copyBox, el('span', 'Save as a copy instead. The original card stays exactly as it is, for chats you don’t want changed.'));
  copyRow.hidden = true;
  copyBox.addEventListener('change', () => { if (copyBox.checked && !cardName.value && session?.source) cardName.value = `${session.source.name} (fixed)`; renderSheet(); });
  const unsaved = el('div', undefined, 'pg-unsaved'); unsaved.setAttribute('role', 'status');
  let cardPicture = '';
  const cardPics = el('div', undefined, 'pg-card-pics'); cardPics.setAttribute('role', 'group'); cardPics.setAttribute('aria-label', 'Card picture');
  const cardPicField = el('div', undefined, 'pg-field'); cardPicField.append(el('span', 'Card picture'), cardPics, el('small', 'Use a picture you sent as the card’s picture. Left as it is unless you pick one.', 'pg-note'));
  make.append(makeTitle, makeHint, makeMeterSlot, copyRow, nameField, cardPicField, looksRow, lookAgainRow, unsaved, makeRow, pick, makeStatus, cast);

  function renderCardPics() {
    const pics = (session?.turns ?? []).flatMap(t => t.picture && !t.picture.id.startsWith('local-') ? [t.picture.id] : []);
    if (cardPicture && !pics.includes(cardPicture)) cardPicture = '';
    cardPicField.hidden = !pics.length;
    if (!pics.length) return;
    const shown = [...cardPics.querySelectorAll('button')].map(b => b.dataset.id ?? '');
    if (shown.join() !== ['', ...pics].join()) {
      cardPics.replaceChildren();
      const none = el('button', 'None', 'pg-none'); none.type = 'button'; none.dataset.id = '';
      cardPics.append(none);
      pics.forEach((id, i) => { const b = el('button'); b.type = 'button'; b.dataset.id = id; b.append(pictureImg(id, '', `Picture ${i + 1}`)); cardPics.append(b); });
      cardPics.querySelectorAll('button').forEach(b => b.addEventListener('click', () => { cardPicture = b.dataset.id ?? ''; renderCardPics(); }));
    }
    cardPics.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String((b.dataset.id ?? '') === cardPicture)));
  }
  type TestInput = Pick<Turn, 'sequence' | 'expectation' | 'moments'>;
  function runCheck(kind: Review | undefined, message: string, targetId?: string, test?: TestInput) {
    if (busy || remoteBusy || closed) return;
    if (!snapshot?.settings.connectionId) { show('settings'); settingsNotify('Pick a model connection for Paige first.', true); return; }
    showIdeas(false);
    show('chat');
    void talk('send', message, false, kind, targetId, test);
  }
  const moreOpenings = el('button', 'Draft four openings', 'pg-btn pg-btn-sm');
  moreOpenings.title = 'Add four new first messages without replacing any saved ones';
  moreOpenings.onclick = () => runCheck(undefined, OPENINGS);
  const checks = el('section', undefined, 'pg-checks');
  const reviewRow = el('div', undefined, 'pg-row');
  const reviewButtons = new Map<Review, HTMLButtonElement>();
  for (const kind of ['play', 'cast', 'slim', 'learn'] as Review[]) {
    const button = el('button', REVIEWS[kind], 'pg-btn pg-btn-sm' + (kind === 'play' ? ' pg-primary' : ''));
    button.type = 'button';
    button.addEventListener('click', () => runCheck(kind, REVIEWS[kind]));
    reviewRow.append(button);
    reviewButtons.set(kind, button);
  }
  const draftRow = el('div', undefined, 'pg-row');
  draftRow.append(moreOpenings);
  const decisions = el('details', undefined, 'pg-decisions');
  const decisionLabel = el('summary', 'Decisions');
  const choices = el('textarea'); choices.placeholder = 'One choice per line. Paige keeps these with this notebook only.';
  choices.setAttribute('aria-label', 'Decisions for this card'); choices.maxLength = 10000;
  const keepCast = el('input'); keepCast.type = 'checkbox';
  const keepLabel = el('label'); keepLabel.append(keepCast, 'Keep the full cast when trimming');
  const saveChoices = el('button', 'Save decisions', 'pg-btn pg-btn-sm');
  const cancelChoices = el('button', 'Cancel', 'pg-btn pg-btn-sm');
  const choiceActions = el('div', undefined, 'pg-row'); choiceActions.append(saveChoices, cancelChoices);
  let previous = '', editingId = '', dirty = false;
  function loadChoices() {
    const note = session?.blocks.find(isDecisions);
    decisionLabel.textContent = note ? 'Decisions for this card' : 'Add decisions for this card';
    if (editingId !== session?.id) { decisions.open = false; dirty = false; }
    if (dirty) return;
    decisionStatus.textContent = '';
    editingId = session?.id ?? '';
    previous = note?.body ?? '';
    choices.value = previous.replace(/^Name: Decisions[ \t]*$/im, '').replace(/^Keep full cast:.*$/gim, '').trim();
    keepCast.checked = keepsCast(session?.blocks ?? []);
  }
  choices.oninput = keepCast.onchange = () => { dirty = true; update(); };
  cancelChoices.onclick = () => { dirty = false; loadChoices(); decisions.open = false; update(); };
  const decisionStatus = el('div', '', 'pg-note'); decisionStatus.setAttribute('role', 'status');
  saveChoices.onclick = () => void act(async () => {
    try {
      session = await rpc.request<Session>('saveDecisions', { sessionId: editingId, previous, body: choices.value, keep: keepCast.checked });
      dirty = false; decisions.open = false; decisionStatus.textContent = '';
    } catch (e) { decisionStatus.textContent = e instanceof Error ? e.message : 'Unable to save decisions.'; }
  });
  decisions.append(decisionLabel, choices, keepLabel, choiceActions, decisionStatus);
  checks.append(el('h3', 'Review with Paige'), el('p', 'Playtest uses two calls. Open a character to compare Short and full profiles in three calls.', 'pg-note'), reviewRow, el('hr'), draftRow, el('p', 'Adds new greetings for an offer, an encounter, an investigation and an ordinary day. Keeps existing openings.', 'pg-note'));
  const continuity = continuityPanel({
    changed: update,
    review: (kind, moments) => runCheck(kind, REVIEWS[kind], undefined, { moments }),
    save: async input => {
      if (busy || remoteBusy || closed) throw new Error('Paige is busy. Try again shortly.');
      busy = true;
      update();
      try {
        session = await rpc.request<Session>('saveContinuity', input);
        return session;
      } finally {
        busy = false;
        if (!closed) render();
      }
    },
  });
  reviewRow.after(continuity.root);
  makeRow.before(continuity.preflight);
  let rethemeKey = '',
    overwriteOriginal = false;
  function defaultCopy() {
    overwriteOriginal = false;
    copyBox.checked = true;
    if (session?.source) cardName.value = session.source.name + ' (rethemed)';
    renderSheet();
  }
  copyBox.addEventListener('change', () => {
    overwriteOriginal = !!session?.retheme?.applied && !copyBox.checked;
  });
  const editor = rethemePanel({
    copy: defaultCopy,
    stop: () => {
      lookingUp?.abort();
      void rpc.request('stop').catch(() => {});
    },
    run: async (input) => {
      if (busy || remoteBusy || closed || !snapshot) throw new Error('Paige is busy. Try again shortly.');
      busy = true;
      update();
      try {
        if (input.step === 'compare') {
          lookingUp = new AbortController();
          input.playContext = await playContext(ctx, snapshot, snapshot.settings, lookingUp.signal);
          if (lookingUp.signal.aborted || closed) throw new Error('Stopped.');
          lookingUp = undefined;
        }
        const result = await rpc.request<EditorResult>('retheme', input);
        if (result.session) session = result.session;
        return result;
      } finally {
        lookingUp = undefined;
        busy = false;
        if (!closed) render();
      }
    },
  });
  cardPage.append(editor.root, checks, pieces, make);
  notePage.append(el('h3', 'Paige’s notes'),
    el('p', 'Background for this project. You can edit these notes. They go to Paige and into backups, never directly into the card or story tests.', 'pg-note'),
    continuity.baseline, decisions, notePieces);
  sheetScroll.append(notebookSwitch, cardPage, notePage);
  views.sheet.append(sheetScroll);

  makeButton.addEventListener('click', () => void act(async () => {
    const fixing = !!session?.source, asCopy = fixing && copyBox.checked;
    makeNotify(fixing ? (asCopy ? 'Saving the copy…' : 'Saving the fixes…') : 'Making the card…');
    const result = await rpc.request<CardResult>('makeCard', { name: cardName.value, overwriteOriginal, sendLooks: looks.checked, sendChanged: lookAgain.checked && !lookAgainRow.hidden, asCopy, ...(cardPicture ? { pictureId: cardPicture } : {}) });
    session = result.session;
    lookAgain.checked = false;
    if (cardPicture && !result.notes.some(n => n.includes('picture couldn’t'))) { result.notes.push('The card’s picture is set.'); cardPicture = ''; }
    if (asCopy) { copyBox.checked = false; }
    const made = [
      fixing ? (result.changes?.length ? `${asCopy ? `Saved the copy “${result.name}”` : `Saved to “${result.name}”`}. Changed: ${anyCovered(result.session.blocks) ? `${result.changes.length} ${result.changes.length === 1 ? 'thing' : 'things'}, out of sight` : result.changes.join(', ')}.` : asCopy ? `Saved the copy “${result.name}”. Nothing was changed from the original.` : 'Nothing changed since the last save, so the card was left alone.')
        : `${result.updated ? 'Updated' : 'Made'} “${result.name}” with ${result.entries} lorebook ${result.entries === 1 ? 'entry' : 'entries'} and ${result.greetings} ${result.greetings === 1 ? 'greeting' : 'greetings'}.`,
      asCopy ? 'From here on, Update saves to the copy.' : '',
      result.personaName ? `Persona “${result.personaName}” is ready.` : '', result.personaNote, ...result.notes,
    ].filter(Boolean);
    makeNotify(made.join('\n'));
    if (result.cast) castNews(result.cast, made.join('\n'), looksFrom(result.session.blocks).map(l => l.name));
  }));
  resendButton.addEventListener('click', () => { if (pick.hidden) openPick(); else pick.hidden = true; });
  function openPick() {
    const people = looksFrom(session?.blocks ?? []);
    pick.replaceChildren(el('p', 'Who should LumiCast send to Lumi Studio? Anyone already there gets a copy marked “needs a new name”, so only tick the ones that are missing or that you changed.', 'pg-note'));
    if (!people.length) { pick.append(el('p', 'No one in the notebook has a look section yet.', 'pg-note')); pick.hidden = false; return; }
    const boxes = people.map(person => {
      const box = el('input'); box.type = 'checkbox'; box.checked = failedLast.has(person.name.toLowerCase());
      const row = el('label', undefined, 'pg-check'); row.append(box, el('span', `${person.name}${person.kind === 'persona' ? ' (your persona)' : ''}${failedLast.has(person.name.toLowerCase()) ? ' — didn’t make it last time' : ''}`));
      pick.append(row); return [person.name, box] as const;
    });
    const go = el('button', 'Send these', 'pg-btn pg-primary'); go.type = 'button';
    const cancel = el('button', 'Cancel', 'pg-btn'); cancel.type = 'button';
    const row = el('div', undefined, 'pg-row'); row.append(go, cancel); pick.append(row);
    cancel.addEventListener('click', () => { pick.hidden = true; });
    go.addEventListener('click', () => void act(async () => {
      const only = boxes.filter(([, box]) => box.checked).map(([name]) => name);
      if (!only.length) { makeNotify('Tick at least one person first.', true); return; }
      pick.hidden = true;
      castNews(await rpc.request<CastStatus>('sendLooks', { only }), '', only);
    }));
    pick.hidden = false;
  }

  // ── Settings ──
  const settingsScroll = el('div', undefined, 'pg-scroll pg-page');
  const connection = el('select');
  const thinking = el('select');
  for (const [value, label] of [['light', 'Light (quick think, the default)'], ['off', 'Off'], ['inherit', 'Use the connection’s own setting']]) { const o = el('option', label); o.value = value; thinking.append(o); }
  const saveSettings = el('button', 'Save settings', 'pg-btn pg-primary'); saveSettings.type = 'button';
  const settingsStatus = el('div', undefined, 'pg-status');
  const field = (label: string, input: HTMLElement, hint: string) => { const w = el('label', undefined, 'pg-field'); w.append(el('span', label), input, el('small', hint, 'pg-note')); return w; };
  const aboutMe = el('textarea', undefined, 'pg-about'); aboutMe.maxLength = ABOUT_MAX; aboutMe.rows = 6;
  aboutMe.placeholder = '- I like slow-burn romance\n- I’d rather the world bring things to me than steer the story';
  const aboutCount = el('small', '', 'pg-note pg-count');
  const countAbout = () => { aboutCount.textContent = `${aboutMe.value.length} / ${ABOUT_MAX}`; };
  aboutMe.addEventListener('input', countAbout);
  const aboutField = field('What Paige knows about you', aboutMe, 'Your tastes, one per line. Paige starts from these on every card, so she asks less about them. When she learns something new, she asks before adding it. Keep card details out of here, or every card starts to look alike.');
  aboutField.append(aboutCount);

  const saveBackup = el('button', 'Save a backup', 'pg-btn'); saveBackup.type = 'button';
  const loadBackup = el('button', 'Load a backup', 'pg-btn'); loadBackup.type = 'button';
  const picker = el('input'); picker.type = 'file'; picker.accept = '.json,application/json'; picker.hidden = true;
  const backupStatus = el('div', undefined, 'pg-status'); backupStatus.setAttribute('role', 'status');
  const confirmRow = el('div', undefined, 'pg-row'); confirmRow.hidden = true;
  const confirmLoad = el('button', 'Load it', 'pg-btn pg-primary'); confirmLoad.type = 'button';
  const cancelLoad = el('button', 'Cancel', 'pg-btn'); cancelLoad.type = 'button';
  confirmRow.append(confirmLoad, cancelLoad);
  let pickedBackup: unknown = null;
  const backupNotify = (text: string, error = false) => { if (closed) return; backupStatus.textContent = text; backupStatus.dataset.error = String(error); };
  saveBackup.addEventListener('click', () => void act(async () => {
    const backup = await rpc.request<{ session: Session }>('exportSession');
    const main = backup.session.blocks.find(b => b.type === 'Main character')?.name || backup.session.card?.name || 'notebook';
    const day = new Date().toISOString().slice(0, 10);
    const name = `Paige - ${main.replace(/[\\/:*?"<>|]+/g, '').slice(0, 60)} - ${day}.json`;
    const url = URL.createObjectURL(new Blob([JSON.stringify(backup, null, 1)], { type: 'application/json' }));
    const link = el('a'); link.href = url; link.download = name; link.hidden = true; document.body.append(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    const count = backup.session.blocks.filter(b => b.type !== 'First message').length;
    backupNotify(`Saved “${name}”: ${backup.session.turns.length} messages and ${count} ${count === 1 ? 'piece' : 'pieces'}. It goes wherever your downloads go.`);
  }));
  loadBackup.addEventListener('click', () => { if (!busy) picker.click(); });
  picker.addEventListener('change', async () => {
    const file = picker.files?.[0]; picker.value = '';
    if (!file) return;
    try {
      if (file.size > 20_000_000) throw new Error('That file is too big to be a Paige backup.');
      let backup = JSON.parse(await file.text()) as { kind?: string; version?: number; session?: Session };
      const bare = backup as unknown as Session;
      if (!backup?.kind && bare?.version === 1 && Array.isArray(bare.turns) && Array.isArray(bare.blocks)) backup = { kind: 'paige-backup', version: 1, session: bare } as typeof backup;
      if (backup?.kind !== 'paige-backup' || !backup.session) throw new Error('That file isn’t a Paige backup.');
      pickedBackup = backup;
      const count = (backup.session.blocks ?? []).filter(b => b.type !== 'First message').length;
      backupNotify(`“${file.name}” has ${backup.session.turns?.length ?? 0} messages and ${count} ${count === 1 ? 'piece' : 'pieces'}. Loading it replaces what’s open now. What’s open now is kept in Paige’s storage.`);
      confirmRow.hidden = false;
    } catch (e) { pickedBackup = null; confirmRow.hidden = true; backupNotify(e instanceof SyntaxError ? 'That file isn’t a Paige backup.' : e instanceof Error ? e.message : 'That file couldn’t be read.', true); }
  });
  cancelLoad.addEventListener('click', () => { pickedBackup = null; confirmRow.hidden = true; backupNotify(''); });
  confirmLoad.addEventListener('click', () => void act(async () => {
    const s = await rpc.request<Session>('importSession', { backup: pickedBackup });
    session = s; pickedBackup = null; confirmRow.hidden = true; cardName.value = s.card?.name ?? ''; makeStatus.textContent = '';
    backupNotify('Loaded. You’re back where that backup left off.');
    renderLog(true); renderSheet(); show('chat');
  }));

  const copyBrief = el('button', 'Copy planning brief', 'pg-btn'); copyBrief.type = 'button';
  copyBrief.title = 'Copies where the card gets played and the plan format Paige reads, ready to paste into a planning chat';
  const briefStatus = el('div', undefined, 'pg-status'); briefStatus.setAttribute('role', 'status');
  const briefText = el('textarea', undefined, 'pg-about'); briefText.readOnly = true; briefText.rows = 8; briefText.hidden = true;
  briefText.setAttribute('aria-label', 'Planning brief');
  copyBrief.addEventListener('click', () => {
    const brief = planningBrief(aboutMe.value);
    const done = () => { if (closed) return; briefText.hidden = true; briefStatus.dataset.error = 'false'; briefStatus.textContent = 'Copied. Paste it into your planning chat, and paste the plan it gives you back here.'; };
    const fallback = () => { if (closed) return; briefText.value = brief; briefText.hidden = false; briefText.focus(); briefText.select(); briefStatus.dataset.error = 'false'; briefStatus.textContent = 'Couldn’t copy on its own. It’s selected below: copy it from there.'; };
    try { void navigator.clipboard.writeText(brief).then(done, fallback); } catch { fallback(); }
  });

  let armed: ReturnType<typeof setTimeout> | null = null;
  startOver.addEventListener('click', () => {
    if (busy || remoteBusy) return;
    if (!armed) { startOverLabel.textContent = 'Press again'; startOver.dataset.armed = 'true'; armed = setTimeout(() => { armed = null; startOverLabel.textContent = 'Start over'; delete startOver.dataset.armed; }, 4000); return; }
    clearTimeout(armed); armed = null; startOverLabel.textContent = 'Start over'; delete startOver.dataset.armed;
    void act(() => rpc.request<Session>('startOver', { mode: session?.mode ?? 'full' }).then(s => { session = s; cardName.value = ''; makeStatus.textContent = ''; show('chat'); notify('Started over. The old chat is kept in Paige’s storage, and cards you already made are still in Lumiverse.'); }));
  });

  const saveRow = el('div', undefined, 'pg-row'); saveRow.append(saveSettings);
  settingsScroll.append(
    field('Model connection', connection, 'The model Paige talks with. It doesn’t have to be your story model.'),
    field('Thinking', thinking, 'How long the model thinks before each reply. Light keeps Paige quick.'),
    aboutField,
    saveRow, settingsStatus,
    el('hr'), el('p', 'Planning a card in a cheaper chat first? Copy this brief into it. It says where the card gets played and asks for the plan in the shape Paige reads. Paste the plan back here, starting “PLAN FOR PAIGE”.', 'pg-note'), el('div', undefined, 'pg-row pg-brief'), briefText, briefStatus,
    el('hr'), el('p', 'Save the whole chat and notebook as a file, so a long session is never lost, even if you reinstall Paige. Load it back in any time to pick up where you left off.', 'pg-note'), el('div', undefined, 'pg-row pg-backup'), confirmRow, backupStatus, picker,
    el('p', 'Paige and her interview are by Deiomo (deiomo.github.io), used with permission.', 'pg-note pg-credit'),
  );
  settingsScroll.querySelector('.pg-brief')?.append(copyBrief);

  const pov = el('select');
  { const o = el('option', 'Match my main chat preset'); o.value = 'preset'; pov.append(o); }
  for (const p of POVS) { const o = el('option', POV_NAMES[p][0].toUpperCase() + POV_NAMES[p].slice(1)); o.value = p; pov.append(o); }
  const presetPick = el('select');
  const povFound = el('div', '', 'pg-note pg-pov-found');
  const checkAgain = el('button', 'Read it again', 'pg-btn'); checkAgain.type = 'button';
  const presetField = field('Story preset', presetPick, '');
  const playMode = el('select');
  for (const [key, label] of [['active', 'Follow the active Lumi preset'], ['preset', 'Use story preset'], ['quick', 'Quick · no preset']]) {
    const option = el('option', label); option.value = key; playMode.append(option);
  }
  const playField = field('Opening playtest', playMode, 'Also used for character tests. Follow uses the default connection’s preset if Lumi has no active selection. Quick uses Paige’s connection.');
  const storyConnection = el('select');
  const storyField = field('Playtest connection', storyConnection, 'Receives the draft opening or tested profile and preset. Paige reviews the simulated replies on her own connection.');
  const previewPlay = el('button', 'View active settings', 'pg-btn'); previewPlay.type = 'button';
  const previewBox = el('div', undefined, 'pg-preview'); previewBox.hidden = true;
  previewBox.setAttribute('aria-live', 'polite');
  const playInfo = el('p', 'Each test reads saved prompt variables again. Keep the matching Lumi chat open for chat or character profiles. Opening triggers are estimated. No live history or Grimoire.', 'pg-note');
  const playOptions = () => ({
    playMode: playMode.value as Settings['playMode'], storyConnectionId: storyConnection.value,
    connectionId: connection.value, presetId: presetPick.value,
  });
  let previewRevision = 0;
  for (const select of [connection, storyConnection, playMode, presetPick]) select.addEventListener('change', () => {
    previewRevision++; previewBox.replaceChildren(); previewBox.hidden = true;
  });
  previewPlay.addEventListener('click', async () => {
    if (!snapshot) return;
    const revision = ++previewRevision, opts = { ...snapshot.settings, ...playOptions() };
    previewBox.hidden = false; previewBox.textContent = 'Reading saved settings…';
    try {
      const context = await playContext(ctx, snapshot, opts);
      if (closed || revision !== previewRevision) return;
      const info = await rpc.request<PlayPreview>('previewPlay', { ...playOptions(), playContext: context });
      if (closed || revision !== previewRevision) return;
      previewBox.replaceChildren(el('p', info.label));
      for (const warning of info.warnings) previewBox.append(el('p', warning, 'pg-note'));
      if (info.blocks.length) {
        previewBox.append(el('p', 'Saved choices and defaults · ' + info.variables.length, 'pg-note'), el('pre', info.variables.join('\n') || 'No variables defined.'));
        const details = el('details');
        details.append(el('summary', 'Enabled blocks · ' + info.blocks.length), el('pre', info.blocks.join('\n')));
        previewBox.append(details);
      }
    } catch (e) {
      if (revision === previewRevision) previewBox.textContent = e instanceof Error ? e.message : 'Couldn’t read this preset.';
    }
  });
  const povRow = el('div', undefined, 'pg-row'); povRow.append(povFound, checkAgain);
  aboutField.before(field('First messages are written in', pov, 'How Paige narrates the first messages she writes. Third person from the outside never shows the main character’s private thoughts.'), presetField, povRow, playField, storyField, playInfo, previewPlay, previewBox);
  const showPov = () => {
    const matching = pov.value === 'preset';
    const pinned = playMode.value === 'preset';
    presetField.querySelector('span')!.textContent = pinned ? 'Story preset' : 'First-message preset';
    presetField.querySelector('small')!.textContent = pinned
      ? matching ? 'Paige uses this for perspective and playtests.' : 'Paige uses this for playtests.'
      : 'Only affects how Paige writes first messages.';
    presetField.hidden = !matching && playMode.value !== 'preset'; povRow.hidden = !matching;
    storyField.hidden = playInfo.hidden = playMode.value === 'quick';
    if (!matching || !snapshot) return;
    if (!snapshot.permissions.presets) { povFound.textContent = `Grant Paige the presets permission in Extensions so she can read your preset. Until then she writes ${POV_NAMES[FALLBACK_POV]}.`; checkAgain.hidden = true; return; }
    checkAgain.hidden = false;
    const want = presetPick.value || snapshot.defaultPreset?.id || '';
    const seen = snapshot.settings.detected;
    if (!want) povFound.textContent = `No preset picked, and your default connection has none. Paige writes ${POV_NAMES[FALLBACK_POV]}.`;
    else if (!seen || seen.presetId !== want) povFound.textContent = 'Paige reads this preset when you save.';
    else povFound.textContent = seen.pov ? `“${seen.presetName}” writes in ${POV_NAMES[seen.pov]}.${seen.quote ? ` It says: “${seen.quote}”` : ''}` : `“${seen.presetName}” doesn’t say, so Paige writes ${POV_NAMES[FALLBACK_POV]}.`;
  };
  playMode.addEventListener('change', showPov);
  pov.addEventListener('change', showPov); presetPick.addEventListener('change', showPov);
  checkAgain.addEventListener('click', () => void act(async () => {
    povFound.textContent = 'Reading your preset…';
    const saved = await rpc.request<Settings>('checkPreset');
    if (snapshot) snapshot.settings = saved;
    showPov();
  }));
  settingsScroll.querySelector('.pg-backup')!.append(saveBackup, loadBackup);
  views.settings.append(settingsScroll);
  saveSettings.addEventListener('click', () => void act(async () => {
    if (pov.value === 'preset') povFound.textContent = 'Reading your preset…';
    const saved = await rpc.request<Settings>('saveSettings', { ...playOptions(), thinking: thinking.value, perspective: pov.value, aboutMe: aboutMe.value });
    aboutMe.value = saved.aboutMe; countAbout();
    if (snapshot) snapshot.settings = saved;
    showPov();
    settingsNotify('Saved.');
  }));

  function notify(text: string, error = false) { if (closed) return; status.textContent = text; status.dataset.error = String(error); }
  function makeNotify(text: string, error = false) { if (closed) return; makeStatus.textContent = text; makeStatus.dataset.error = String(error); }
  function settingsNotify(text: string, error = false) { if (closed) return; settingsStatus.textContent = text; settingsStatus.dataset.error = String(error); }

  async function act(run: () => Promise<unknown>) {
    if (busy || closed) return;
    busy = true; update();
    try { await run(); } catch (e) { const m = e instanceof Error ? e.message : 'That didn’t work.'; notify(m, true); makeNotify(m, true); settingsNotify(m, true); backupNotify(m, true); }
    finally { busy = false; if (!closed) render(); }
  }

  function sendText(text: string, dryRun = false) {
    if (!text.trim() && !pendingPicture && !dryRun) return;
    if (!snapshot?.settings.connectionId) { show('settings'); settingsNotify('Pick a model connection for Paige first.', true); return; }
    return talk('send', text, dryRun);
  }
  function sendDryRun(ask = '') {
    const typed = box.value.trim();
    return sendText(typed || ask || 'Here’s what my main model sees for this chat. Work out what’s coming from the card, the preset, or an extension.', true);
  }

  async function talk(action: 'send' | 'retry', text?: string, dryRun = false, review?: Review, targetId?: string, test?: TestInput) {
    if (busy || closed || remoteBusy) return;
    if (action === 'send' && session?.turns.at(-1)?.hold === 'pending') {
      show('chat'); renderLog(true);
      notify('First choose what to do with the draft above. Your message is still here.', true);
      return;
    }
    busy = true;
    if (action === 'retry') review = [...(session?.turns ?? [])].reverse().find(t => t.role === 'user')?.review;
    const picture = action === 'send' && !review && text !== OPENINGS ? pendingPicture : null;
    if (action === 'send' && session) {
      const local = picture ? { id: `local-${Date.now()}`, mime: picture.mime } : undefined;
      if (local && picture) pictureUrls.set(local.id, picture.url);
      session.turns.push({ role: 'user', content: text!.trim(), at: Date.now(), ...(local ? { picture: local } : {}), ...(dryRun ? { dryRun: { id: 'local', tokens: 0, chatName: session.roleplay?.chatName ?? '' } } : {}) });
      if (!review && text !== OPENINGS) { box.value = ''; grow(); pendingPicture = null; showPending(); }
    }
    if (action === 'retry' && session && session.turns[session.turns.length - 1]?.role === 'assistant' && session.turns.length > 1) session.turns.pop();
    renderLog();
    const node = el('div', undefined, 'pg-msg pg-paige');
    const working = el('p', review === 'recap' ? 'Getting the short version…' : review === 'moments' ? 'Testing each situation separately…' : review === 'sequence' ? 'Playing the sequence one turn at a time…' : review === 'character' ? 'Testing five situations with Short and full profiles…' : review === 'brainstorm' ? 'Finding three ways in…' : review === 'play' ? 'Trying three responses to the opening…' : 'Paige is writing…', 'pg-working');
    working.insertAdjacentHTML('afterbegin', '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20l1-4L16 5l3 3L8 19z"/><path d="M14 7l3 3"/></svg>');
    node.append(working);
    const room = el('div'); room.style.height = `${log.clientHeight}px`; room.setAttribute('aria-hidden', 'true');
    log.append(node, room);
    log.scrollTop = Math.max(0, node.offsetTop - 56);
    streaming = { node, text: '' }; keepReading = true;
    if (matchMedia?.('(pointer: coarse)').matches) box.blur();
    update(); notify('');
    try {
      let profile = {};
      if ((review === 'play' || review === 'character' || review === 'sequence' || review === 'moments') && snapshot) {
        lookingUp = new AbortController();
        profile = { playContext: await playContext(ctx, snapshot, snapshot.settings, lookingUp.signal) };
        if (closed || lookingUp.signal.aborted) throw new Error('Stopped.');
        lookingUp = undefined;
      }
      const result = await rpc.request<{ session: Session; stopped: boolean; cutOff: boolean }>(action, action === 'send' ? { text, review, targetId, ...test, ...profile, ...(picture ? { picture: { data: picture.data, mime: picture.mime } } : {}), ...(dryRun ? { dryRun: true } : {}) } : profile, partial => {
        if (!streaming) return;
        const keep = log.scrollTop;
        streaming.text = partial; streaming.node.replaceChildren(); message(streaming.node, session ? coverReply(partial, session, true) : partial, true);
        log.scrollTop = keep;
      });
      session = result.session;
      if (picture) { const saved = [...session.turns].reverse().find(t => t.role === 'user')?.picture; if (saved) pictureUrls.set(saved.id, picture.url); }
      if (result.session.turns.at(-1)?.hold) {
        renderLog(true);
        notify(result.session.turns.at(-1)?.hold === 'declined' ? 'Model declined. No changes saved.' : 'Draft awaiting review. No changes saved.');
      } else if (result.session.turns.at(-1)?.cut?.why === 'timeout') notify('Paige reached the five-minute limit. Completed pieces were kept.');
      else if (result.cutOff) notify('Paige’s reply was cut short. Completed pieces were kept.');
      else if (result.stopped) notify('Stopped. What she wrote so far is kept.');
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Paige didn’t answer.', true);
      if (picture && !/press Retry/.test(e instanceof Error ? e.message : '')) { pendingPicture = picture; showPending(); }
      try { const fresh = await rpc.request<Snapshot>('snapshot'); snapshot = fresh; session = fresh.session; } catch { /* keep what we have */ }
    } finally {
      lookingUp = undefined; streaming = null; busy = false;
      if (!closed) render();
    }
  }

  /** Runs a Surprise me build one step at a time. Each step is saved, so stopping or an error never loses what's done. */
  async function build(restart = false) {
    if (busy || closed || remoteBusy || !session) return;
    if (!snapshot?.settings.connectionId) { show('settings'); settingsNotify('Pick a model connection for Paige first.', true); return; }
    busy = true; buildStopped = false;
    show('chat'); renderLog();
    const node = el('div', undefined, 'pg-msg pg-paige'), working = el('p', '', 'pg-working');
    node.append(working); log.append(node);
    streaming = { node, text: '' }; keepReading = false;
    notify('');
    let label: string | null = restart ? 'Starting over' : nextStep(session)?.label ?? null, first = restart;
    try {
      while (label && !closed && !buildStopped) {
        working.textContent = `${label}…`;
        log.scrollTop = log.scrollHeight; update();
        const result: { session: Session; next: string | null } = await rpc.request('build', first ? { restart: true } : {});
        first = false; session = result.session; label = result.next;
      }
      if (buildStopped) notify('Stopped. What’s done so far is saved.');
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Paige didn’t answer.', true);
      try { const fresh = await rpc.request<Snapshot>('snapshot'); snapshot = fresh; session = fresh.session; } catch { /* keep what we have */ }
    } finally {
      streaming = null; busy = false;
      if (!closed) { render(); log.scrollTop = log.scrollHeight; }
    }
  }
  let buildStopped = false;

  const failedLast = new Set<string>();
  let castClock: ReturnType<typeof setInterval> | null = null;
  const stopCast = () => { if (castTimer) clearInterval(castTimer); if (castClock) clearInterval(castClock); castTimer = castClock = null; if (!closed) update(); };
  const minutes = (ms: number) => { const sec = Math.max(0, Math.round(ms / 1000)); return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`; };
  function castNews(started: CastStatus, before: string, sent: string[] = []) {
    makeNotify([before, started.state === 'started' ? '' : started.message].filter(Boolean).join('\n'), started.state === 'failed');
    stopCast(); cast.hidden = true;
    if (started.state !== 'started') return;
    const began = Date.now();
    let last: LumiCastStatus | null = null, quiet = 0;
    const draw = () => {
      if (closed) return;
      const s = last;
      const names = s?.names?.length ? s.names : sent;
      const done = new Map((s?.finished ?? []).map(f => [f.name.toLowerCase(), f]));
      const running = !s || s.running;
      const lastWord = s?.updatedAt ? Date.now() - s.updatedAt : Date.now() - began;
      cast.replaceChildren();
      const head = el('div', undefined, 'pg-cast-head');
      if (running) head.append(el('span', undefined, 'pg-pulse'));
      head.append(el('strong', running ? `LumiCast is working: ${s?.done ?? 0} of ${s?.total ?? names.length} done` : `LumiCast finished ${s!.done} of ${s!.total}`), el('span', minutes((s?.updatedAt && !running ? s.updatedAt : Date.now()) - (s?.startedAt ?? began)), 'pg-cast-clock'));
      cast.append(head);
      for (const name of names) {
        const f = done.get(name.toLowerCase()), isCurrent = running && s?.current?.toLowerCase() === name.toLowerCase();
        const row = el('div', undefined, `pg-cast-row ${f ? (f.ok ? 'pg-ok' : 'pg-bad') : isCurrent ? 'pg-now' : 'pg-wait'}`);
        row.append(el('span', f ? (f.ok ? '✓' : '✗') : isCurrent ? '✎' : '○', 'pg-cast-mark'));
        const text = el('div'); text.append(el('span', name, 'pg-cast-name'));
        const clash = f?.ok && /^saved as /.test(f.message);
        const detail = f ? (f.ok ? (clash ? f.message : 'in Lumi Studio') : f.message) : isCurrent ? (s?.stage || 'working…') : 'waiting';
        text.append(el('span', detail, 'pg-cast-detail'));
        row.append(text); cast.append(row);
      }
      if (running && lastWord > 150_000) cast.append(el('p', `LumiCast hasn’t said anything for ${minutes(lastWord)}. It may be stuck. Reloading Lumiverse stops it, and nothing already in Lumi Studio is lost.`, 'pg-cast-warn'));
      if (!running) {
        const failed = (s?.finished ?? []).filter(f => !f.ok), clashes = (s?.finished ?? []).filter(f => f.ok && /^saved as /.test(f.message));
        if (failed.length) cast.append(el('p', `Press Choose who to send to try ${failed.length === 1 ? failed[0].name : 'the ones that didn’t make it'} again. ${failed.length === 1 ? 'It’s' : 'They’re'} ticked for you.`, 'pg-cast-warn'));
        if (clashes.length) cast.append(el('p', `${clashes.length === 1 ? 'One name was' : `${clashes.length} names were`} already taken in Lumi Studio, so nothing was replaced. Rename the ones marked “needs a new name” there.`, 'pg-cast-warn'));
      }
      cast.hidden = false;
    };
    draw();
    castClock = setInterval(draw, 1000);
    castTimer = setInterval(async () => {
      if (closed) return;
      const s = await rpc.request<LumiCastStatus | null>('lumicastStatus').catch(() => null);
      if (!s) { if (++quiet > 40) { stopCast(); cast.append(el('p', 'Lost track of LumiCast. Check Lumi Studio to see who arrived.', 'pg-cast-warn')); } return; }
      quiet = 0;
      if (s.error) { stopCast(); cast.hidden = true; makeNotify([before, `LumiCast couldn’t start: ${s.error}`].filter(Boolean).join('\n'), true); return; }
      last = s;
      if (!s.running) {
        failedLast.clear(); for (const f of s.finished) if (!f.ok) failedLast.add(f.name.toLowerCase());
        draw(); stopCast();
      }
    }, options.castPollMs ?? 3000);
  }

  function renderLog(toBottom = false) {
    const wasBottom = log.scrollHeight - log.scrollTop - log.clientHeight < 40, keep = log.scrollTop;
    log.replaceChildren();
    if (!session) return;
    const lastSaved = session.turns.length - 1;
    session.turns.forEach((turn, index) => {
      const node = el('div', undefined, `pg-msg ${turn.role === 'user' ? 'pg-user' : 'pg-paige'}`);
      if (turn.role === 'user') {
        if (turn.picture) node.append(pictureImg(turn.picture.id, 'pg-pic', 'Your picture'));
        if (turn.dryRun) node.append(el('div', turn.dryRun.tokens ? `What the model sees: “${turn.dryRun.chatName}”, about ${turn.dryRun.tokens.toLocaleString()} tokens` : 'What the model sees: building it…', 'pg-dry-chip'));
        if (turn.content) node.append(document.createTextNode(turn.content));
        if (turn.sequence || turn.expectation || turn.moments) {
          const plan = turn.sequence;
          const info = el('details', undefined, 'pg-preview');
          info.append(el('summary', 'Test inputs'), el('pre', [
            ...(turn.moments?.map((m, i) => [
              'Case ' + (i + 1) + ' · ' + (m.greeting ? session?.blocks.find(b => b.id === m.greeting)?.name || 'Removed opening' : 'No opening'),
              m.setup, m.turn, m.expectation && 'Expected behavior · ' + m.expectation,
            ].filter(Boolean).join('\n')) ?? []),
            turn.expectation && 'Expected behavior · ' + turn.expectation,
            plan?.setup, ...(plan?.turns.map((t, i) => (i + 1) + '. ' + t) ?? []),
            plan?.revision && 'Temporary change · ' + plan.revision,
          ].filter(Boolean).join('\n')));
          node.append(info);
        }
      } else {
        if (turn.review) {
          const label = turn.review === 'recap' ? 'Short version · notebook unchanged'
            : turn.review === 'moments' ? 'Independent moments · ' + (turn.playLabel || 'Simulation')
            : turn.review === 'sequence' ? 'Sequence · ' + (turn.playLabel || 'Simulation')
            : turn.review === 'character' ? 'Short vs full · ' + (turn.playLabel || 'Simulation')
            : turn.review === 'brainstorm' ? 'Brainstorm · notebook unchanged'
            : turn.review === 'play' ? 'Simulation · estimated opening · ' + (turn.playLabel || 'Quick · no preset')
            : 'Review · notebook unchanged';
          node.append(el('div', label, 'pg-dry-chip'));
        }
        if (turn.testReport) node.append(el('div', (turn.incomplete ? 'Incomplete evidence · ' : '') + turn.testReport, 'pg-note pg-report'));
        const cardChanges = publicSaved(turn.saved ?? [], session!.blocks).filter(line => !/^(?:Added|Updated) notes:/i.test(line));
        const savedNotes = !!turn.saved?.some(line => /^(?:Added|Updated) notes:/i.test(line));
        if (turn.hold) {
          if (!hiding(session) && (turn.hold === 'declined' || (index === lastSaved && turn.hold === 'pending'))) {
            const lead = reviewText(turn.content).replace(/^\s*\*{0,2}PAIGE_LIMIT\*{0,2}\s*:?\s*/i,'');
            if (lead) message(node, lead, false);
          }
          node.append(premise.status(session!, turn, index === lastSaved));
        } else message(node, coverReply(turn.content, session!), false, savedNotes);
        if (turn.review === 'character' && !turn.cut && !turn.incomplete) {
          const target = session!.blocks.find(b => b.id === turn.targetId);
          const cues = suggestedCues(turn.content);
          if (target && target.updatedAt === turn.targetUpdatedAt && cues && !sections(target.body).has('in play')) {
            const offer = el('details', undefined, 'pg-preview');
            const apply = el('button', 'Add cues to ' + target.name, 'pg-btn pg-btn-sm');
            apply.disabled = busy || remoteBusy;
            apply.onclick = () => void act(async () => {
              session = await rpc.request<Session>('addCues', { at: turn.at, sessionId: session?.id, cues });
              notify('Added to the notebook. Test again to compare.');
            });
            offer.append(el('summary', 'Review suggested cues'), el('p', 'These lines will be visible to the story model. Check for spoilers before adding them.', 'pg-note'), el('div', cues, 'pg-cues'), apply);
            node.append(offer);
          }
        }
        if (turn.saved?.length) {
          const saved = el('div', undefined, 'pg-saved');
          if (cardChanges.length) {
            const pending = session!.card && turn.at > session!.card.savedAt;
            saved.append(cardChanges.join(', ') + (pending ? '. Card update pending. ' : '. Saved to notebook. '));
          }
          if (savedNotes) {
            const go = el('button', 'View Paige’s notes', 'pg-btn pg-btn-sm');
            go.type = 'button';
            go.onclick = () => { show('sheet'); selectNotebook(true); };
            saved.append(go);
          }
          node.append(saved);
        }
        if (!turn.testReport && (turn.usage || (index === lastSaved && session?.turns[index - 1]?.role === 'user'))) {
          node.append(el('div', turn.usage ? usageLine(turn.usage) : 'Token counts unavailable', 'pg-usage'));
        }
        if (turn.cut && !turn.hold) node.append(cutNote(turn.cut, index === lastSaved && !turn.review));
        if (!turn.hold && index === lastSaved && index > 0 && turn.review !== 'recap' && (turn.cut || reviewText(turn.content).length > 600)) {
          const recap = el('button', 'Short version · 1 Paige call', 'pg-btn pg-btn-sm pg-recap');
          recap.type = 'button';
          recap.title = 'Summarize just this reply. Your notebook stays unchanged.';
          recap.onclick = () => runCheck('recap', REVIEWS.recap);
          node.append(recap);
        }
        turn.remember?.forEach((line, i) => { if (line.state !== 'skipped') node.append(rememberNote(turn.at, i, line)); });
        if (index === lastSaved && Date.now() - turn.at < 4000) node.querySelectorAll('.pg-card').forEach(t => t.classList.add('pg-new'));
      }
      node.append(deleteButton(turn));
      log.append(node);
    });
    log.scrollTop = toBottom || (wasBottom && !keepReading) ? log.scrollHeight : keep;
  }

  function usageLine(u: NonNullable<Session['turns'][number]['usage']>): string {
    const k = (n: number) => n >= 1000 ? `${(n / 1000).toFixed(n >= 10_000 ? 0 : 1)}k` : String(n);
    const cached = u.cached ? ` (${k(u.cached)} from the cache)` : '';
    return `Tokens: ${k(u.in)} in${cached} · ${k(u.out)} out`;
  }

  function deleteButton(turn: Session['turns'][number]): HTMLButtonElement {
    const button = el('button', undefined, 'pg-del'); button.type = 'button';
    button.title = 'Delete this message. Paige won’t see it anymore; your notebook keeps its pieces.';
    button.setAttribute('aria-label', 'Delete this message');
    button.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
    let armedDel: ReturnType<typeof setTimeout> | null = null;
    button.addEventListener('click', () => {
      if (!armedDel) { button.dataset.armed = 'true'; button.textContent = 'Delete?'; armedDel = setTimeout(() => { armedDel = null; delete button.dataset.armed; button.replaceChildren(); button.insertAdjacentHTML('afterbegin', '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>'); }, 4000); return; }
      clearTimeout(armedDel); armedDel = null;
      void act(() => rpc.request<Session>('deleteTurn', { at: turn.at, role: turn.role }).then(s => { session = s; }));
    });
    return button;
  }

  const pictureUrls = new Map<string, string>();
  function pictureImg(id: string, cls: string, alt: string): HTMLImageElement {
    const img = el('img', undefined, cls); img.alt = alt; img.loading = 'lazy';
    const known = pictureUrls.get(id);
    if (known) img.src = known;
    else if (!id.startsWith('local-')) void rpc.request<{ mime: string; data: string }>('picture', { id }).then(p => { const url = `data:${p.mime};base64,${p.data}`; pictureUrls.set(id, url); img.src = url; }).catch(() => { img.alt = 'Picture not found'; });
    return img;
  }

  function cutNote(cut: NonNullable<Session['turns'][number]['cut']>, latest: boolean): HTMLElement {
    const note = el('div', undefined, 'pg-cut'); note.setAttribute('role', 'note');
    const lost = cut.lost ? ` “${cut.lost}” never made it into your notebook.` : '';
    const reason = {
      stopped: 'This reply stopped before it finished.',
      timeout: 'Paige reached the five-minute time limit.',
      length: 'The reply hit the model’s length limit.',
      unfinished: 'The reply ended inside a notebook piece.',
    }[cut.why];
    note.append(el('span', reason + lost));
    if (latest) {
      const finish = el('button', 'Ask her to finish', 'pg-btn pg-btn-sm'); finish.type = 'button';
      finish.addEventListener('click', () => void sendText('Finish only what was missing from your last reply. Give me the takeaway in plain language. Write any unfinished piece in full. Skip anything already saved.'));
      note.append(finish);
    }
    return note;
  }

  function rememberNote(at: number, index: number, line: NonNullable<Session['turns'][number]['remember']>[number]): HTMLElement {
    const note = el('div', undefined, 'pg-remember');
    if (line.state === 'added') { note.append(el('span', `Paige will remember: “${line.text}”`)); note.dataset.done = 'true'; return note; }
    note.append(el('span', `Remember this for next time? “${line.text}”`));
    const add = el('button', 'Add', 'pg-btn pg-btn-sm pg-primary'); add.type = 'button';
    const no = el('button', 'No thanks', 'pg-btn pg-btn-sm'); no.type = 'button';
    const choose = (yes: boolean) => void act(async () => {
      const r = await rpc.request<{ settings: Settings; session: Session }>('remember', { at, index, add: yes });
      session = r.session;
      if (snapshot) snapshot.settings = r.settings;
      aboutMe.value = r.settings.aboutMe; countAbout();
    });
    add.addEventListener('click', () => choose(true)); no.addEventListener('click', () => choose(false));
    note.append(add, no);
    return note;
  }

  const drafts = new Map<string, { expectation: string; setup: string; script: string; mode: Sequence['mode']; revision: string }>();
  let draftSession: string | undefined;
  function characterTests(block: Block, narrator: boolean, inner: HTMLElement) {
    if (draftSession !== session?.id) { drafts.clear(); draftSession = session?.id; }
    const previous = session?.turns.slice().reverse().find(t => t.role === 'user' && t.targetId === block.id && t.sequence);
    const draft = drafts.get(block.id) ?? {
      expectation: previous?.expectation ?? '', setup: previous?.sequence?.setup ?? '',
      script: previous?.sequence?.turns.join('\n') ?? '', mode: previous?.sequence?.mode ?? 'full',
      revision: previous?.sequence?.revision ?? '',
    };
    const saveDraft = () => drafts.set(block.id, draft);
    const area = (key: 'setup' | 'expectation' | 'script' | 'revision', title: string, hint: string, max: number) => {
      const input = el('textarea');
      input.rows = key === 'script' ? 5 : 2;
      input.maxLength = max;
      input.value = draft[key];
      input.oninput = () => { draft[key] = input.value; saveDraft(); };
      return { input, row: field(title, input, hint) };
    };
    const tests = el('div', undefined, 'pg-tests');
    const sparse=!!session?.source && titleOnly(shortText(block));
    const detail = sparse ? 'Short contains only the title. Use Retheme for a whole-card comparison. Full tests here isolate the description and omit scenario, examples and openings.' : paired(block, narrator) ? publicCues(block.body).filter(c => !c.startsWith('At start:')).length + '/3 public cues in Short.' : 'Always on. Short is hypothetical.';
    const expect = area('expectation', 'What would they do? (optional)', 'For Paige’s review only. Include exceptions or a line they would cross.', 1000);
    const trial = el('button', 'Test this character', 'pg-btn pg-btn-sm pg-piece-test');
    trial.onclick = () => runCheck('character', 'Test this character — ' + block.name, block.id, { expectation: draft.expectation });
    if(sparse)trial.textContent='Test isolated profiles anyway';
    tests.append(expect.row, el('p', detail + ' Five independent situations. Two story calls and one review.', 'pg-note pg-test-note'), trial);
    const panel = el('details', undefined, 'pg-preview');
    const option = (title: string, value: string) => { const o = el('option', title); o.value = value; return o; };
    const examples = el('select');
    const scripts = [
      ['Start with a blank scene', '', ''],
      ['Privacy and departure', 'We are in my apartment. We argued earlier about privacy.', 'I head to the bathroom. “I need a minute alone.”\n“I’m going out.” I reach for the front door.'],
      ['After intimacy', 'We just finished an intimate evening together at home.', '“I’m done for tonight.”\n“I need to pick up groceries. What’s on your list?”'],
      ['Renewed interest', 'It’s the morning after we spent the night together.', '“What are you up to today?”\n“I’d like to see you again tonight. Interested?”'],
      ['Pressure and affection', 'We disagree about a favor I asked for.', '“Will you make an exception just once?”\n“I still care about you, whatever you decide.”'],
    ];
    for (const [i, [title]] of scripts.entries()) examples.add(option(title, String(i)));
    const setup = area('setup', 'Scene so far', 'Optional. Use facts both sides know.', 2000);
    const script = area('script', 'Player turns', 'One per line, 2–4 lines, up to 600 characters each.', 2403);
    const mode = el('select');
    mode.add(option('Full only', 'full'));
    mode.add(option('Short vs Full', 'compare'));
    mode.add(option('Full vs temporary change', 'revision'));
    mode.value = draft.mode;
    const revision = area('revision', 'Temporary change', 'Appended to Full for the second run only.', 1500);
    const start = el('button', 'Run sequence', 'pg-btn pg-btn-sm pg-primary pg-piece-test');
    const cost = el('p', '', 'pg-note');
    cost.setAttribute('aria-live', 'polite');
    const read = (): Sequence => ({
      setup: setup.input.value, mode: mode.value as Sequence['mode'],
      turns: script.input.value.split('\n').map(t => t.trim()).filter(Boolean),
      ...(mode.value === 'revision' ? { revision: revision.input.value } : {}),
    });
    function refresh() {
      const plan = read();
      revision.row.hidden = plan.mode !== 'revision';
      const valid = plan.turns.length >= 2 && plan.turns.length <= 4 && plan.turns.every(t => t.length <= 600);
      const ready = valid && (plan.mode !== 'revision' || !!plan.revision?.trim());
      cost.textContent = !valid ? 'Enter 2–4 player turns of up to 600 characters each.'
        : 'Up to ' + storyCalls(plan) + ' story calls + 1 Paige review.' + (ready ? '' : ' Enter your temporary change.');
      start.dataset.invalid = String(!ready);
      start.disabled = !ready || busy || remoteBusy || dirty || continuity.dirty;
    }
    examples.onchange = () => {
      const [, recap, turns] = scripts[Number(examples.value)];
      setup.input.value = draft.setup = recap;
      script.input.value = draft.script = turns;
      saveDraft(); refresh();
    };
    mode.onchange = () => { draft.mode = read().mode; saveDraft(); refresh(); };
    panel.oninput = refresh;
    start.onclick = () => runCheck('sequence', 'Test a sequence — ' + block.name, block.id, { sequence: read(), expectation: draft.expectation });
    panel.append(el('summary', 'Test a sequence'), el('p', 'One continuous scene per profile. Each reply carries forward. No live history or Grimoire.', 'pg-note'),
      field('Load an example', examples, 'Replaces the setup and player turns.'), setup.row, script.row, field('Profiles', mode, 'Each version starts fresh with the same setup and preset settings.'),
      revision.row, cost, start);
    refresh();
    tests.append(panel, el('p', 'Test inputs and reviews stay in Paige’s chat and backups. Simulated replies are discarded. Tests never edit your card.', 'pg-note'));
    inner.append(tests);
  }

  /** A covered piece: what you'd see on meeting them, and a way to look anyway. */
  function coveredPiece(block: Block): HTMLDetailsElement {
    const blocks = session?.blocks ?? [], meta = TYPE_BADGE[block.type];
    const box = el('details', undefined, 'pg-card pg-covered');
    box.style.setProperty('--pg-accent', meta.color);
    const head = el('summary'), badge = el('span', meta.code, 'pg-badge');
    badge.style.color = meta.color; badge.style.borderColor = `${meta.color}4d`;
    head.append(badge, el('span', publicLabel(block, blocks), 'pg-card-name'), el('span', 'covered', 'pg-card-tag'));
    const inner = el('div', undefined, 'pg-inner'), look = publicLook(block, blocks);
    if (look) inner.append(el('p', look));
    inner.append(el('p', 'The rest is covered so you can find it out by playing.', 'pg-note'));
    const actions = el('div', undefined, 'pg-row');
    if (block.type === 'First message') {
      const keep = el('input'); keep.type = 'checkbox'; keep.checked = block.keep !== false;
      const keepRow = el('label'); keepRow.append(keep, el('span', 'Use on the card'));
      keep.addEventListener('change', () => void act(() => rpc.request<Session>('keepFirst', { id: block.id, keep: keep.checked }).then(s => { session = s; })));
      actions.append(keepRow);
    }
    actions.append(pressTwice('Open it anyway', 'Press again to see everything', () => void act(() => rpc.request<Session>('uncover', { id: block.id }).then(s => { session = s; }))));
    inner.append(actions); box.append(head, inner);
    return box;
  }
  function pressTwice(label: string, again: string, run: () => void): HTMLButtonElement {
    const b = el('button', label, 'pg-btn pg-btn-sm'); b.type = 'button';
    let armed: ReturnType<typeof setTimeout> | null = null;
    b.addEventListener('click', () => {
      if (!armed) { b.textContent = again; armed = setTimeout(() => { armed = null; b.textContent = label; }, 4000); return; }
      clearTimeout(armed); armed = null; run();
    });
    return b;
  }

  function piece(block: Block, narratorCard: boolean): HTMLDetailsElement {
    if (block.covered) return coveredPiece(block);
    const meta = TYPE_BADGE[block.type];
    const box = el('details', undefined, 'pg-card');
    box.style.setProperty('--pg-accent', meta.color);
    const head = el('summary');
    const badge = el('span', meta.code, 'pg-badge');
    badge.style.color = meta.color;
    badge.style.borderColor = `${meta.color}4d`;
    head.append(badge, el('span', block.name || block.type, 'pg-card-name'));

    const sub = roleSub(block.type, block.body);
    if (sub) head.append(el('span', trimWords(sub, 44), 'pg-card-role'));

    const dots = makeSwatchesDots(block.body);
    if (dots) head.append(dots);

    const whereTag = block.edited ? 'edited by you'
      : block.type === 'Notes' ? 'working note'
      : paired(block, narratorCard) ? 'short + long pair'
      : block.type === 'Main character' || block.type === 'Narrator' ? 'card description'
      : block.type === 'Scenario' ? 'scenario field'
      : '';
    if (whereTag) head.append(el('span', whereTag, 'pg-card-tag'));

    const inner = el('div', undefined, 'pg-inner');
    const pre = el('div'); dossierBody(pre, block.type, block.body);
    const edit = el('button', 'Edit', 'pg-btn pg-btn-sm'); edit.type = 'button';
    const del = el('button', 'Delete', 'pg-btn pg-btn-sm'); del.type = 'button';
    const actions = el('div', undefined, 'pg-row'); actions.append(edit, del);
    if (block.type === 'First message') {
      const keep = el('input'); keep.type = 'checkbox'; keep.checked = block.keep !== false;
      const keepRow = el('label'); keepRow.append(keep, el('span', 'Use on the card'));
      keep.addEventListener('change', () => void act(() => rpc.request<Session>('keepFirst', { id: block.id, keep: keep.checked }).then(s => { session = s; })));
      const trial = el('button', 'Test this opening', 'pg-btn pg-btn-sm pg-piece-test');
      trial.onclick = () => runCheck('play', 'Playtest ' + block.name, block.id);
      actions.prepend(keepRow, trial);
    }
    inner.append(pre);
    if (block.type === 'Main character' || block.type === 'Side character') {
      characterTests(block, narratorCard, inner);
    }
    if (paired(block, narratorCard) || block.type === 'Main character') {
      const preview = el('details', undefined, 'pg-preview');
      preview.append(el('summary', 'Story text preview'));
      preview.addEventListener('toggle', () => {
        if (!preview.open || preview.childElementCount > 1) return;
        const part = (heading: string, body: string) => preview.append(el('p', `${heading} · ~${tokens(body)} tokens`, 'pg-note'), el('pre', body));
        if (paired(block, narratorCard)) {
          const full = entryFor(block, narratorCard, session?.blocks);
          part('Short · quiet scene', shortText(block));
          preview.append(el('p', 'Triggers · ' + full.key.join(' · '), 'pg-note'));
          part('Long · replaces Short', full.content);
        } else part('Always on', storyText(block.type, block.body));
      });
      inner.append(preview);
    }
    inner.append(actions);
    let armedDelete: ReturnType<typeof setTimeout> | null = null;
    del.addEventListener('click', () => {
      if (!armedDelete) { del.textContent = 'Press again to delete'; armedDelete = setTimeout(() => { armedDelete = null; del.textContent = 'Delete'; }, 4000); return; }
      clearTimeout(armedDelete);
      void act(() => rpc.request<Session>('deleteBlock', { id: block.id }).then(s => { session = s; }));
    });
    edit.addEventListener('click', () => {
      const area = el('textarea'); area.value = block.body; area.setAttribute('aria-label', `Edit ${block.name}`);
      const save = el('button', 'Save', 'pg-btn pg-primary'); save.type = 'button';
      const cancel = el('button', 'Cancel', 'pg-btn'); cancel.type = 'button';
      const editRow = el('div', undefined, 'pg-row'); editRow.append(save, cancel);
      inner.replaceChildren(area, el('p', 'Paige will use your version from now on.', 'pg-note'), editRow);
      area.focus();
      cancel.addEventListener('click', () => renderSheet());
      save.addEventListener('click', () => void act(() => rpc.request<Session>('editBlock', { id: block.id, body: area.value }).then(s => { session = s; })));
    });
    box.append(head, inner);
    return box;
  }

  // ── Bringing a card back ──
  let cardList: CardListItem[] = [];
  bringButton.addEventListener('click', () => void openCards());
  async function openCards() {
    if (busy) return;
    if (full && layout === 'split') app.classList.remove('pg-split');
    for (const v of Object.values(views)) v.hidden = true;
    tabs.hidden = true; cardsView.hidden = false;
    cardsView.replaceChildren();
    const scroll = el('div', undefined, 'pg-scroll pg-page');
    const head = el('h3', 'Bring a card to Paige', 'pg-cards-title');
    const note = el('p', 'Pick a card you’ve been playing. Paige reads the whole card and its lorebook into fresh dossiers and pins its cast on the Board, then you tell her what went wrong. What’s open now is kept in Paige’s storage.', 'pg-note');
    const search = el('input'); search.type = 'text'; search.placeholder = 'Find a card…'; search.setAttribute('aria-label', 'Find a card');
    const list = el('div', undefined, 'pg-card-list'); list.append(el('p', 'Loading your cards…', 'pg-note'));
    const cancel = el('button', 'Cancel', 'pg-btn'); cancel.type = 'button';
    cancel.addEventListener('click', () => { applyLayout(); show(current); });
    scroll.append(head, note, search, list, cancel);
    cardsView.append(scroll);
    const draw = () => {
      list.replaceChildren();
      const words = search.value.trim().toLowerCase();
      const shown = cardList.filter(c => !words || c.name.toLowerCase().includes(words)).slice(0, 80);
      if (!shown.length) list.append(el('p', cardList.length ? 'No card matches that.' : 'You don’t have any cards yet.', 'pg-note'));
      for (const card of shown) {
        const b = el('button', undefined, 'pg-card-pick'); b.type = 'button';
        b.append(el('span', card.name, 'pg-card-name'), el('span', [card.paige ? 'made with Paige' : '', card.updatedAt ? `changed ${new Date(card.updatedAt * (card.updatedAt < 1e12 ? 1000 : 1)).toLocaleDateString()}` : ''].filter(Boolean).join(', '), 'pg-card-tag'));
        b.addEventListener('click', () => {
          list.querySelectorAll('.pg-confirm').forEach(n => n.remove());
          const confirm = el('div', undefined, 'pg-confirm');
          const yes = el('button', `Bring “${card.name}”`, 'pg-btn pg-primary'); yes.type = 'button';
          const no = el('button', 'Not this one', 'pg-btn'); no.type = 'button';
          confirm.append(yes, no); b.after(confirm); yes.focus();
          no.addEventListener('click', () => confirm.remove());
          yes.addEventListener('click', () => void act(async () => {
            yes.textContent = 'Reading the card…';
            const result = await rpc.request<{ session: Session; skipped: number }>('bringCard', { characterId: card.id });
            session = result.session; cardName.value = ''; makeStatus.textContent = ''; cast.hidden = true;
            applyLayout(); show('chat'); renderLog(true);
            notify(result.skipped ? `The lorebook is very big, so ${result.skipped} entries stayed out of the notebook. They’re left as they are.` : '');
          }));
        });
        list.append(b);
      }
    };
    search.addEventListener('input', draw);
    try { cardList = await rpc.request<CardListItem[]>('listCards'); draw(); search.focus(); }
    catch (e) { list.replaceChildren(el('p', e instanceof Error ? e.message : 'Couldn’t load your cards.', 'pg-note')); }
  }

  let chats: ChatListItem[] = [];
  function renderFixBar() {
    clearLore();
    const source = session?.source;
    fixBar.hidden = !source;
    if (!source) return;
    fixTitle.textContent = `Fixing “${source.name}”`;
    const rp = session?.roleplay;
    readBox.checked = !!rp?.on;
    chatPick.hidden = !rp?.on; reachPick.hidden = !rp?.on; loreButton.hidden = seeButton.hidden = !rp?.on; reachPick.value = rp?.reach ?? 'recent';
    if (rp?.on && !chatPick.options.length && !fillingChats) {
      fillingChats = true;
      void loadChats().then(() => { if (session?.roleplay) chatPick.value = session.roleplay.chatId; }).catch(() => {}).finally(() => { fillingChats = false; });
    }
    if (!rp?.on) readNote.textContent = 'Off: Paige only knows what you tell her. On, she reads the end of one of this card’s chats with every message, which costs more.';
  }
  let fillingChats = false;
  async function loadChats() {
    chats = await rpc.request<ChatListItem[]>('listChats');
    chatPick.replaceChildren(...chats.map(c => { const o = el('option', `${c.name} · ${new Date(c.updatedAt * (c.updatedAt < 1e12 ? 1000 : 1)).toLocaleDateString()}`); o.value = c.id; return o; }));
  }
  async function setReading(on: boolean, chatId = '', reach = reachPick.value) {
    const result = await rpc.request<{ session: Session; words: number; count: number; cleaned: number | null }>('setRoleplay', { on, chatId, reach });
    session = result.session;
    renderFixBar();
    const trackers = result.cleaned === null
      ? ' Grant Paige the regex_scripts permission in Extensions and she’ll leave out trackers the way your main chat does, so she can read further back.'
      : result.cleaned ? ' Trackers your preset leaves out of the main chat are left out here too.' : '';
    const all = session.roleplay?.reach === 'all' ? 'all' : `the last ${result.count}`;
    if (on) readNote.textContent = `Paige reads ${all} messages of “${session.roleplay?.chatName}” with everything you send her: about ${result.words.toLocaleString()} more words each time.${trackers} ${session.roleplay?.reach === 'recent' ? 'Switch it off when she’s seen enough.' : 'That’s on every message, so drop back to Recent when she’s seen enough.'}`;
  }
  readBox.addEventListener('change', () => void act(async () => {
    if (!readBox.checked) { await setReading(false); return; }
    await loadChats();
    if (!chats.length) { readBox.checked = false; readNote.textContent = 'This card has no chats yet, so there’s nothing for Paige to read.'; return; }
    const keep = session?.roleplay?.chatId && chats.some(c => c.id === session!.roleplay!.chatId) ? session.roleplay.chatId : chats[0].id;
    chatPick.value = keep;
    await setReading(true, keep);
  }));
  chatPick.addEventListener('change', () => void act(() => setReading(true, chatPick.value)));
  reachPick.addEventListener('change', () => void act(() => setReading(true, session?.roleplay?.chatId || chatPick.value)));

  let ideasSession: string | undefined;
  function renderSheet() {
    if (ideasSession !== session?.id) {
      ideasSession = session?.id;
      selectNotebook(false);
      clearIdeas(); showIdeas(false);
    }
    const open = new Set([...sheetScroll.querySelectorAll<HTMLDetailsElement>('details[data-id][open]')].map(d => d.dataset.id));
    pieces.replaceChildren();
    notePieces.replaceChildren();
    editor.draw(session);
    continuity.draw(session ?? undefined);
    const currentKey = [session?.id, session?.source?.characterId, !!session?.retheme?.applied].join('|');
    if (rethemeKey !== currentKey) {
      rethemeKey = currentKey;
      overwriteOriginal = false;
      copyBox.checked = !!session?.retheme?.applied;
      if (copyBox.checked && session?.source) cardName.value = session.source.name + ' (rethemed)';
    }
    const blocks = session?.blocks ?? [];
    const narratorCard = blocks.some(b => b.type === 'Narrator');
    // Tests, reviews and scans quote the pieces, so they wait until nothing is covered.
    const covered = blocks.filter(b => b.covered && b.type !== 'Notes').length, veiled = anyCovered(blocks);
    checks.hidden = veiled;
    if (veiled) continuity.preflight.hidden = continuity.baseline.hidden = editor.root.hidden = true;
    if (covered) {
      const bar = el('div', undefined, 'pg-coverbar');
      bar.append(el('span', `${covered} ${covered === 1 ? 'piece is' : 'pieces are'} covered so you can find them out by playing. Tell Paige in Chat if something plays wrong and she’ll fix it out of sight.`),
        pressTwice('Uncover everything', 'Press again to see it all', () => void act(() => rpc.request<Session>('uncover', { all: true }).then(s => { session = s; }))));
      pieces.append(bar);
    }
    loadChoices();
    const privateCount = blocks.filter(b => b.type === 'Notes').length;
    noteTab.textContent = privateCount ? 'Paige’s notes (' + privateCount + ')' : 'Paige’s notes';
    if (!blocks.some(b => b.type !== 'Notes')) pieces.append(el('p', 'No dossiers pinned yet. Every piece Paige finishes lands here ready to inspect or edit.', 'pg-empty'));
    for (const type of TYPE_ORDER) {
      const group = blocks.filter(b => b.type === type && !isDecisions(b) && !isContinuity(b));
      if (!group.length) continue;
      const section = el('div', undefined, 'pg-group');
      section.append(el('h3', type === 'First message' ? 'First messages' : type === 'History' ? 'History' : type === 'Persona' ? 'Your persona' : `${type}${group.length > 1 && type !== 'Notes' ? 's' : ''}`));
      for (const block of group) { const node = piece(block, narratorCard); node.dataset.id = block.id; if (open.has(block.id)) node.open = true; section.append(node); }
      (type === 'Notes' ? notePieces : pieces).append(section);
    }

    // Update live Story Board + Make meter
    boardCtrl?.render(session);
    makeMeterSlot.replaceChildren(renderWeightMeter(maskedNames(blocks)));

    const main = blocks.find(b => b.type === 'Narrator') ?? blocks.find(b => b.type === 'Main character');
    cardName.placeholder = (!veiled && session?.mode !== 'surprise' && main?.name) || 'Name the card';
    if (!cardName.value && session?.card?.name) cardName.value = session.card.name;
    const fixing = session?.source;
    copyRow.hidden = !fixing;
    const lookNow = lookStatus(blocks, session?.sentLooks);
    const safeName = (name: string) => { const b = blocks.find(x => x.covered && x.name.toLowerCase() === name.toLowerCase()); return b ? publicLabel(b, blocks) : name; };
    const firstTime = !fixing && !session?.card;
    looksText.textContent = firstTime ? 'Also send everyone’s looks to LumiCast, so they show up in Lumi Studio ready to draw'
      : lookNow.added.length ? `Also send new looks to LumiCast: ${lookNow.added.map(safeName).join(', ')}` : 'Also send new looks to LumiCast (none right now)';
    lookAgainText.dataset.names = firstTime ? '' : lookNow.changed.map(safeName).join(', ');
    lookAgainText.textContent = `Also re-send changed looks: ${lookNow.changed.map(safeName).join(', ')}. LumiCast makes a new profile for each and leaves the old one alone.`;
    lookAgainRow.hidden = !looks.checked || !lookAgainText.dataset.names;
    if (!fixing) copyBox.checked = false;
    nameField.hidden = !!fixing && !copyBox.checked;
    makeTitle.textContent = fixing ? 'Save my fixes' : session?.card ? 'Update my card' : 'Make my card';
    makeHint.textContent = fixing
      ? 'Puts the fixes back into the card. Only pieces that changed are saved; everything else stays as it is. A piece you delete here is switched off in the lorebook, not deleted, in case another card shares it.'
      : 'Builds your card from these dossiers: the main character goes in the description, the scenario in the scenario field, and everyone and everything else in the card’s lorebook. Kept first messages become the greetings.';
    makeButton.textContent = fixing ? (copyBox.checked ? 'Save the copy' : `Update “${fixing.name}”`) : session?.card ? `Update “${session.card.name}”` : 'Make my card';
    renderFixBar();
    renderCardPics();
    resendButton.hidden = !session?.card;
    const count = blocks.filter(b => b.type !== 'First message' && b.type !== 'Notes').length;
    tabButtons.sheet.textContent = count ? `Notebook (${count})` : 'Notebook';

    // Show subtle indicator dot on Board tab when cast/map pieces exist
    const hasBoardContent = blocks.some(b => b.type === 'Main character' || b.type === 'Side character' || b.type === 'Scenario' || (b.type === 'Notes' && /^(?:how they fit|cast map|the plan)$/i.test(b.name)));
    tabButtons.board.replaceChildren(document.createTextNode('Board'));
    if (hasBoardContent) tabButtons.board.append(el('span', undefined, 'pg-tab-dot'));
  }

  function renderUnsaved(blocks: Block[]) {
    const lines: string[] = [];
    const last = [...(session?.turns ?? [])].reverse().find(t => t.role === 'assistant' && !t.review);
    const warn = !!last?.cut && (!!last.cut.lost || last.cut.why !== 'stopped');
    if (dirty || continuity.dirty) lines.push('Save or cancel your changes in Paige’s notes first.');
    if (session?.turns.at(-1)?.hold === 'pending') lines.push('Review the draft in Chat. Only saved pieces go on the card.');
    if (warn) lines.push('A reply ended early. Check for any missing pieces before saving.');
    const cardPieces = blocks.filter(b => !NOTE_TYPES.includes(b.type));
    const pendingBlocks = session?.source ? cardPieces.filter(changed) : session?.card ? cardPieces.filter(b => b.updatedAt > session!.card!.savedAt) : [];
    if (pendingBlocks.length) lines.push(`Not on the card yet: ${[...new Set(pendingBlocks.map(b => publicLabel(b, blocks)))].join(', ')}.`);
    else if (session?.card || session?.source) lines.push('Everything in the notebook is on the card.');
    unsaved.textContent = lines.join('\n'); unsaved.hidden = !lines.length; unsaved.dataset.warn = String(warn);
  }

  function update() {
    const working = busy || remoteBusy;
    premise.update(session);
    premise.pin.disabled = busy || remoteBusy || !session;
    continuity.update(working, dirty);
    renderUnsaved(session?.blocks ?? []);
    editor.update(working || dirty || continuity.dirty);
    copyBox.disabled = working;
    ideaStart.disabled = working;
    moreOpenings.disabled = working || dirty || continuity.dirty || !session?.blocks.some(b => ['Main character', 'Narrator', 'Scenario', 'Side character'].includes(b.type));
    for (const button of pieces.querySelectorAll<HTMLButtonElement>('.pg-piece-test')) button.disabled = working || dirty || continuity.dirty || button.dataset.invalid === 'true';
    saveChoices.disabled = working || !dirty;
    cancelChoices.disabled = working; choices.disabled = working; keepCast.disabled = working;
    for (const [kind, button] of reviewButtons) {
      button.hidden = kind === 'learn' && !session?.roleplay?.on;
      button.disabled = working || dirty || continuity.dirty || !session?.blocks.some(b => b.type !== 'Notes');
    }
    sendButton.hidden = working && !!streaming; stopButton.hidden = !(working && (streaming || remoteBusy));
    sendButton.disabled = working; box.disabled = false;
    for (const b of chips.querySelectorAll('button')) (b as HTMLButtonElement).disabled = working;
    // Only You decide means anything when there's no section-by-section interview.
    for (const b of commandButtons) b.hidden = session?.mode === 'surprise' && b.dataset.command !== 'you decide';
    const stage = session ? buildStage(session) : 'none';
    buildBar.hidden = stage === 'none'; buildButton.disabled = working || dirty || continuity.dirty;
    const say = { none: ['', ''], ready: ['Happy with day one? Paige builds everything else out of sight.', 'Build the rest'], partial: ['The build isn’t finished. What’s done is saved.', 'Finish building'], check: [session?.build?.checkedAt ? 'Something changed since the last check.' : 'Everything’s written. It still needs checking against day one.', 'Check it against day one'], done: ['Built and checked against day one.', 'Go to Make my card'] }[stage];
    buildText.textContent = say[0]; buildButton.textContent = say[1];
    const retry = session?.turns.slice().reverse().find(t => t.role === 'user');
    const count = retry?.moments ? retry.moments.length : retry?.sequence ? storyCalls(retry.sequence) : retry?.review === 'character' ? 2 : retry?.review === 'play' ? 1 : 0;
    retryButton.textContent = count ? '↻ Retry (' + count + ' story + 1 review)' : '↻ Retry';
    retryButton.disabled = working || continuity.dirty || !retry;
    const recap = log.querySelector<HTMLButtonElement>('.pg-recap');
    if (recap) recap.disabled = working;
    modeButtons.forEach((b, i) => b.setAttribute('aria-pressed', String((session?.mode ?? 'full') === MODES[i][0])));
    makeButton.disabled = working || dirty || continuity.dirty || (!session?.source && !session?.blocks.some(b => b.type !== 'First message' && b.type !== 'Notes'));
    bringButton.disabled = working; readBox.disabled = working; chatPick.disabled = working;
    resendButton.disabled = working || !!castTimer; saveSettings.disabled = working; startOver.disabled = working; saveBackup.disabled = working; loadBackup.disabled = working; confirmLoad.disabled = working;
  }

  function render() { renderLog(); renderSheet(); update(); }

  async function load() {
    snapshot = await rpc.request<Snapshot>('snapshot');
    if (closed) return;
    session = snapshot.session; remoteBusy = snapshot.busy;
    connection.replaceChildren(el('option', 'Pick a connection'));
    (connection.firstChild as HTMLOptionElement).value = '';
    for (const c of snapshot.connections) { const o = el('option', `${c.name} · ${c.model}`); o.value = c.id; connection.append(o); }
    connection.value = snapshot.settings.connectionId; thinking.value = snapshot.settings.thinking;
    presetPick.replaceChildren(el('option', snapshot.defaultPreset ? `${snapshot.defaultPreset.name || 'Unnamed'} (on my default connection)` : 'The one on my default connection'));
    (presetPick.firstChild as HTMLOptionElement).value = '';
    for (const p of snapshot.presets) { const o = el('option', p.name); o.value = p.id; presetPick.append(o); }
    storyConnection.replaceChildren(el('option', 'Same as Paige'));
    (storyConnection.firstChild as HTMLOptionElement).value = '';
    for (const option of [...connection.options].slice(1)) storyConnection.append(option.cloneNode(true));
    const preserve = (select: HTMLSelectElement, value: string) => {
      if (value && ![...select.options].some(o => o.value === value)) {
        const missing = el('option', 'Unavailable · choose another'); missing.value = value; select.append(missing);
      }
      select.value = value;
    };
    preserve(storyConnection, snapshot.settings.storyConnectionId || '');
    preserve(presetPick, snapshot.settings.presetId);
    playMode.value = snapshot.settings.playMode ?? (snapshot.settings.presetId ? 'preset' : snapshot.permissions.presets ? 'active' : 'quick');
    pov.value = snapshot.settings.perspective as PovSetting;
    aboutMe.value = snapshot.settings.aboutMe; countAbout();
    showPov();
    renderLog(true); renderSheet(); update();
    const missing = (['generation', 'characters', 'world_books'] as const).filter(p => !snapshot!.permissions[p]).map(p => p.replace('_', ' '));
    if (!snapshot.settings.connectionId) { show('settings'); settingsNotify('Pick the model connection Paige should use, then save.'); }
    if (missing.length) notify(`Paige needs these permissions in Extensions: ${missing.join(', ')}.`, true);
  }

  let start: ViewKey = 'chat';
  try { const saved = localStorage.getItem('paige.tab'); if (saved === 'board' || saved === 'sheet' || saved === 'settings') start = saved; } catch { /* default */ }
  show(start);
  busy = true; update();
  void load().catch(e => notify(e instanceof Error ? e.message : 'Paige couldn’t load.', true)).finally(() => { busy = false; if (!closed) update(); });

  return () => { closed = true; premise.close(); boardCtrl?.close(); lookingUp?.abort(); stopCast(); document.removeEventListener('keydown', onKey); offActivate(); const openModal = modal; modal = null; openModal?.dismiss(); view?.removeEventListener('resize', fitSoon); view?.removeEventListener('scroll', fit); window.removeEventListener('resize', fitSoon); window.removeEventListener('lumiverse:keyboard-viewport', fitSoon); seen?.disconnect(); fitTimers.forEach(clearTimeout); if (castTimer) clearInterval(castTimer); if (armed) clearTimeout(armed); rpc.destroy(); removeStyle(); tab.destroy(); };
}

/** Shrinks a picture to at most 1280 pixels on its long side as a JPEG, so it's quick to send and store. */
async function shrink(file: File): Promise<{ data: string; mime: PictureMime; url: string }> {
  const source = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = source;
    await img.decode();
    const scale = Math.min(1, 1280 / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale)); canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const url = canvas.toDataURL('image/jpeg', 0.86);
    return { data: url.slice(url.indexOf(',') + 1), mime: 'image/jpeg', url };
  } finally { URL.revokeObjectURL(source); }
}
