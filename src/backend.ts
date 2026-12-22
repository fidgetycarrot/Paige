import { auditContext, isContinuity } from './continuity';
import { momentTest, momentsOf } from './moments';
import { comparisonPair, runBranch, type Message, type Pair } from './compare';
import { applyChanges, compareRules, comparisonInput, editorialRequest, type Comparison } from './retheme';
import { briefOf, checkedRevisions, cleanup, digest, revisionKey, restoreReference, restoreRetheme, expandNames } from './editorial';
import { evaluatePerson, sequenceOf, usageLine } from './evaluation';
import { CHARACTER_SYSTEM, SEQUENCE_SYSTEM, PROBES, OPENINGS, OPENING_RULES, type CharacterTest } from './creative';
import { presetTrial, type PlayPreview } from './playtest';
import { isReview, opening, PLAY_SYSTEM, reviewRules, reviewText } from './review';
import type { SpindleAPI, GenerationRequestDTO } from 'lumiverse-spindle-types';
import { anyCovered, checkMessages, checkVerdict, cover, coverReply, dayOneText, doneText, has, isDayOne, nextStep, planTask, playerLine, staysOpen, writeTask, type BuildState, type Step } from './surprise';
import { guardRewrites, modeOf, longContent, paired, suggestedCues, sections, isDecisions, BLOCK_TYPES, lookHash, PAIR_NOTE, type EntryPlan, looksFrom, lookStatus, parseBlocks, planCard, withoutSavedPieces, rememberLines, unfinishedPiece, upsertBlocks, type Block, type BlockType, type Mode } from './blocks';
import { buildMessages, fixGreeting, greeting, roleplayText } from './prompt';
import { cardToBlocks, planFix, type CardIn, type CardSource, type EntryIn } from './fix';
import { generationError, ModelRequestError } from './errors';
import { promptCleaner } from './prompt';
import { dryRunText, loreCoverage, type DryRunIn } from './dryrun';
import { REACH_BUDGET, REACHES, type Reach } from './contracts';
import { ABOUT_MAX, PICTURE_MAX_BYTES, PICTURE_MIMES, record, type PictureMime, text, THINKING, type CardListItem, type CardResult, type CastStatus, type ChatListItem, type Session, type Settings, type Snapshot, type Thinking, type Turn } from './contracts';
import { uuid } from './safe-id';
import { DETECT_SYSTEM, FALLBACK_POV, parseDetection, perspectiveRule, POV_NAMES, POV_SETTINGS, POVS, presetText, type Pov, type PovSetting } from './perspective';
import { PREMISE_MAX, PREMISE_RULES, premiseNote, adultSignals, announcedShift, declined, filtered, draftKey, heldDraft, holdReason, prepareDraft } from './premise';

const DRAFT_WAITING = 'Paige’s last draft is waiting. Save it or keep the original first.';
const playModeOf = (value: unknown) => value === 'active' || value === 'preset' || value === 'quick' ? value : undefined;
const DEFAULTS: Settings = { connectionId: '', thinking: 'light', perspective: 'preset', presetId: '', aboutMe: '' };
const aboutMeIn = (v: string) => {
  const note = v.replace(/\r/g, '').replace(/\n{3,}/g, '\n\n').trim();
  if (note.length > ABOUT_MAX) throw new Error(`The note is too long. Keep it under ${ABOUT_MAX} characters.`);
  return text(note, 'note', ABOUT_MAX);
};
const sameLine = (a: string, b: string) => a.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim() === b.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
// A light think keeps Paige quick; off and inherit are the user's choice.
const REASONING = { light: { source: 'custom', apiReasoning: true, effort: 'low' }, off: { source: 'off' }, inherit: undefined } as const;
const SESSION = 'session.json', SETTINGS = 'settings.json';
const MAX_TURNS = 600;
const PICTURE_ID = /^[a-z0-9-]{8,64}$/i;
const pictureExt = (mime: PictureMime) => mime === 'image/png' ? 'png' : mime === 'image/webp' ? 'webp' : 'jpg';
const picturePath = (p: { id: string; mime: PictureMime }) => `pictures/${p.id}.${pictureExt(p.mime)}`;
function fromBase64(data: string): Uint8Array {
  const raw = atob(data);
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return bytes;
}
function toBase64(bytes: Uint8Array): string {
  let raw = '';
  for (let i = 0; i < bytes.length; i += 0x8000) raw += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(raw);
}

/** True when the reply about to be written is (or revises) first messages: asked for outright, or answering Paige's offer to draft them. */
export function writingOpeners(session: Session): boolean {
  const turns = session.turns ?? [];
  const last = turns[turns.length - 1];
  if (last?.role !== 'user') return false;
  if (/first messages?|opening messages?|openers?|greetings?/i.test(last.content)) return true;
  const before = turns[turns.length - 2];
  return before?.role === 'assistant' && /first messages?/i.test(before.content) && /\?\s*$/.test(before.content.trim());
}

/**
 * Prompt caching: Claude models keep the unchanging start of Paige's prompt (her rules, the roleplay, the chat so far)
 * and charge about a tenth to read it again. Only switched on where it's known to work; other providers may reject the markers.
 * The hour-long cache costs a bit more to write but survives a break, which fits how long a Paige session runs.
 */
/** GPT models cache up to the end of the newest user message, so the notebook has to come after it. */
export const notebookLast = (model: string) => /(?:^|\/)(?:chatgpt|gpt)-/i.test(model);
export function cacheFor(provider: string, model: string): '5m' | '1h' | undefined {
  if (!/claude|anthropic/i.test(model)) return undefined;
  if (provider === 'openrouter') return '1h';
  if (provider === 'anthropic') return '5m';
  return undefined;
}

/** Token counts from the provider's report, read defensively: cached counts sit in different places per provider. */
export function readUsage(raw: unknown): Turn['usage'] {
  const u = (raw && typeof raw === 'object' ? raw : null) as Record<string, any> | null;
  if (!u) return undefined;
  const num = (...v: unknown[]) => { for (const x of v) if (typeof x === 'number' && Number.isSafeInteger(x) && x >= 0) return x; return undefined; };
  const p = u.provider_raw as Record<string, any> | undefined;
  const input = num(u.prompt_tokens, u.input_tokens, p?.prompt_tokens, p?.input_tokens);
  const out = num(u.completion_tokens, u.output_tokens, p?.completion_tokens, p?.output_tokens);
  if (input === undefined || out === undefined) return undefined;
  const cached = num(u.prompt_tokens_details?.cached_tokens, u.input_tokens_details?.cached_tokens, u.cache_read_input_tokens, u.cached_tokens, p?.prompt_tokens_details?.cached_tokens, p?.cache_read_input_tokens, p?.usage?.cache_read_input_tokens);
  return { in: input, out, ...(cached !== undefined ? { cached } : {}) };
}

/** Fixing a whole card and writing first messages take more thought than building one section, so Light thinking steps up to Medium there. */
export const thinkingFor = (session: Session, level: Thinking) => level === 'light' && (session.source || writingOpeners(session)) ? { source: 'custom', apiReasoning: true, effort: 'medium' } as const : REASONING[level];

export function freshSession(mode: Mode): Session {
  return { version: 1, id: uuid(), mode, startedAt: Date.now(), turns: [{ role: 'assistant', content: greeting(mode), at: Date.now() }], blocks: [] };
}

/** Loose check of a saved session, so a damaged file can't break the panel. */
const surpriseMark = (s: Session) => anyCovered(s.blocks) && s.blocks.some(isDayOne)
  ? { surprise: { dayOne: dayOneText(s.blocks), decisions: s.blocks.find(isDecisions)?.body ?? '' } } : {};
function readBuild(value: unknown): BuildState {
  const b = record(value), ids = (x: unknown) => Array.isArray(x) ? x.filter((y): y is string => typeof y === 'string').slice(0, 200) : [];
  const counts = record(b.usage), usage = readUsage({ input_tokens: counts.in, output_tokens: counts.out, cached_tokens: counts.cached });
  return {
    ...(typeof b.line === 'string' ? { line: b.line.slice(0, 240) } : {}), ...(usage ? { usage } : {}),
    ...(typeof b.passes === 'number' ? { passes: b.passes } : {}), fixed: ids(b.fixed), yours: ids(b.yours),
    ...(typeof b.checkedAt === 'number' ? { checkedAt: b.checkedAt } : {}),
  };
}
function readSession(value: unknown): Session | null {
  const v = record(value);
  if (v.version !== 1 || typeof v.id !== 'string' || !Array.isArray(v.turns) || !Array.isArray(v.blocks)) return null;
  const cutOf = (v: unknown): Pick<Turn, 'cut'> => {
    const c = record(v);
    if (!['length', 'stopped', 'timeout', 'unfinished'].includes(String(c.why))) return {};
    return { cut: { why: c.why as NonNullable<Turn['cut']>['why'], finish: String(c.finish ?? '').slice(0, 60), ...(typeof c.lost === 'string' ? { lost: c.lost.slice(0, 120) } : {}) } };
  };
  const rememberOf = (v: unknown): Pick<Turn, 'remember'> => {
    if (!Array.isArray(v)) return {};
    const list = v.map(record).filter(x => typeof x.text === 'string' && x.text).slice(0, 3)
      .map(x => ({ text: String(x.text).slice(0, 240), state: (['open', 'added', 'skipped'].includes(String(x.state)) ? x.state : 'open') as 'open' | 'added' | 'skipped' }));
    return list.length ? { remember: list } : {};
  };
  const dryRunOf = (v: unknown): Pick<Turn, 'dryRun'> => {
    const d = record(v);
    return typeof d.id === 'string' && PICTURE_ID.test(d.id) ? { dryRun: { id: d.id, tokens: Number(d.tokens) || 0, chatName: String(d.chatName ?? '').slice(0, 200) } } : {};
  };
  const pictureOf = (v: unknown): Pick<Turn, 'picture'> => {
    const p = record(v);
    return typeof p.id === 'string' && PICTURE_ID.test(p.id) && PICTURE_MIMES.includes(p.mime as PictureMime) ? { picture: { id: p.id, mime: p.mime as PictureMime } } : {};
  };
  const turns: Turn[] = v.turns.filter(t => record(t).role === 'user' || record(t).role === 'assistant').map(t => {
    const r = record(t);
    let moments: Turn['moments'];
    if (r.role === 'user' && r.review === 'moments') {
      try { moments = momentsOf(r.moments); } catch { /* An invalid saved script cannot be retried. */ }
    }
    let sequence: Turn['sequence'];
    if (r.role === 'user' && r.review === 'sequence') {
      try { sequence = sequenceOf(r.sequence); } catch { /* Keep the conversation readable, retry will require a valid script. */ }
    }
    const counts = record(r.usage);
    const usage = r.role === 'assistant' && readUsage({ input_tokens: counts.in, output_tokens: counts.out, cached_tokens: counts.cached });
    return { role: r.role as Turn['role'],
      ...(r.role === 'assistant' && (r.hold === 'pending' || r.hold === 'declined' || r.hold === 'discarded') ? {
        hold: r.hold as Turn['hold'], ...(typeof r.holdKey === 'string' ? { holdKey: r.holdKey.slice(0, 64) } : {}),
      } : {}), ...(usage ? { usage } : {}),
      ...(sequence ? { sequence } : {}), ...(moments ? { moments } : {}),
      ...(typeof r.expectation === 'string' ? { expectation: r.expectation.slice(0, 1000) } : {}),
      ...(typeof r.testReport === 'string' ? { testReport: r.testReport.slice(0, 900) } : {}),
      ...(r.incomplete === true ? { incomplete: true } : {}),
      ...(r.build === true ? { build: true } : {}),
      ...(typeof r.targetId === 'string' ? { targetId: r.targetId.slice(0, 128) } : {}), ...(typeof r.targetUpdatedAt === 'number' ? { targetUpdatedAt: r.targetUpdatedAt } : {}), ...(typeof r.playLabel === 'string' ? { playLabel: r.playLabel.slice(0, 650) } : {}), ...(isReview(r.review) ? { review: r.review } : {}), content: String(r.content ?? ''), at: Number(r.at) || 0, ...(Array.isArray(r.saved) ? { saved: r.saved.map(String).slice(0, 40) } : {}), ...cutOf(r.cut), ...rememberOf(r.remember), ...pictureOf(r.picture), ...dryRunOf(r.dryRun) };
  });
  const blocks: Block[] = v.blocks.map(b => record(b)).filter(b => typeof b.id === 'string' && (BLOCK_TYPES as readonly string[]).includes(String(b.type))).map(b => ({
    id: String(b.id), type: b.type as BlockType, name: String(b.name ?? ''), body: String(b.body ?? ''), updatedAt: Number(b.updatedAt) || 0,
    ...(b.type === 'First message' ? { keep: b.keep !== false } : {}), ...(b.edited ? { edited: true } : {}), ...(b.covered === true ? { covered: true } : {}),
    ...(typeof b.origin === 'string' ? { origin: b.origin } : {}),
    ...(Object.keys(record(b.source)).length ? { source: (({ field, entryId, bookId, foreign, keys }) => ({
      ...(Array.isArray(keys) ? { keys: keys.filter(k => typeof k === 'string') } : {}),
      ...(typeof field === 'string' ? { field: field as never } : {}), ...(typeof entryId === 'string' ? { entryId } : {}), ...(typeof bookId === 'string' ? { bookId } : {}), ...(foreign === true ? { foreign: true } : {}),
    }))(record(b.source)) } : {}),
  }));
  const src = record(v.source), rp = record(v.roleplay), sentLooks = Object.fromEntries(Object.entries(record(v.sentLooks)).filter(([k, h]) => typeof h === 'string' && /^[0-9a-f]{8}$/.test(h) && k.length <= 120).slice(0, 300)) as Record<string, string>;
  const strings = (x: unknown) => Array.isArray(x) ? x.filter((y): y is string => typeof y === 'string') : [];
  const card = record(v.card);
  return {
    ...(typeof v.adultPremise === 'string' ? { adultPremise: v.adultPremise.slice(0, PREMISE_MAX) } : {}),
    version: 1, id: v.id, mode: modeOf(v.mode), startedAt: Number(v.startedAt) || Date.now(), turns: turns.length ? turns : freshSession('full').turns, blocks,
    ...(Array.isArray(v.undo) ? { undo: readSession({ version: 1, id: 'x', turns: [], blocks: v.undo })!.blocks } : {}),
    ...(Object.keys(sentLooks).length ? { sentLooks } : {}),
    ...(v.build && typeof v.build === 'object' ? { build: readBuild(v.build) } : {}),
    ...(typeof src.characterId === 'string' ? { retheme: restoreRetheme(v.retheme), source: { reference: restoreReference(src.reference), ...(typeof src.signature === 'string' ? { signature:src.signature } : {}), characterId: src.characterId, name: String(src.name ?? ''), bookIds: strings(src.bookIds), entryIds: strings(src.entryIds), greetings: strings(src.greetings), skipped: Number(src.skipped) || 0, broughtAt: Number(src.broughtAt) || 0, ...(Array.isArray(src.shorts) ? { shorts: src.shorts.map(record).filter(s => typeof s.id === 'string' && typeof s.group === 'string' && typeof s.content === 'string').map(s => ({ id: String(s.id), group: String(s.group), content: String(s.content) })) } : {}),
      ...(typeof src.looksEntryId === 'string' && typeof src.looks === 'string' ? { looksEntryId: src.looksEntryId, looks: src.looks } : {}),
      ...(typeof src.paigeBookId === 'string' ? { paigeBookId: src.paigeBookId } : {}), ...(typeof src.castEntryId === 'string' ? { castEntryId: src.castEntryId, cast: String(src.cast ?? '') } : {}) } } : {}),
    ...(typeof rp.chatId === 'string' ? { roleplay: { on: rp.on === true, chatId: rp.chatId, chatName: String(rp.chatName ?? ''), ...(REACHES.includes(rp.reach as Reach) ? { reach: rp.reach as Reach } : {}) } } : {}),
    ...(typeof card.characterId === 'string' ? { card: { characterId: card.characterId, worldBookId: String(card.worldBookId ?? ''), personaId: typeof card.personaId === 'string' ? card.personaId : undefined, name: String(card.name ?? ''), savedAt: Number(card.savedAt) || 0 } } : {}),
  };
}

function startDeadline(controller: AbortController) {
  return setTimeout(() => controller.abort(new DOMException('Paige reached the five-minute time limit.', 'TimeoutError')), 300_000);
}

function checkRunning(signal: AbortSignal) {
  if (!signal.aborted) return;
  if (signal.reason?.name === 'TimeoutError') throw new Error('Paige reached the five-minute time limit. Try a smaller request.');
  throw Object.assign(new Error('Stopped.'), { name: 'AbortError' });
}

export function setupBackend(api: SpindleAPI) {
  type State = { settings?: Settings; session?: Session; load?: Promise<void>; job?: AbortController; saving?: Promise<void> };
  const users = new Map<string, State>();
  let closed = false;

  const off = api.onFrontendMessage((payload, userId, frontendSessionId) => {
    const r = record(payload);
    if (closed || r.type !== 'paige:request' || typeof r.id !== 'string' || !/^[a-zA-Z0-9-]{1,100}$/.test(r.id)) return;
    const key = userId ?? 'owner';
    let s = users.get(key);
    if (!s) { s = {}; users.set(key, s); }
    const state = s;
    const send = (message: Record<string, unknown>) => { try { if (!closed) api.sendToFrontend(message, userId, frontendSessionId ? { frontendSessionId } : undefined); } catch { /* panel closed */ } };
    // Every open panel for this user hears about a changed session, so a phone and a laptop stay in step.
    const broadcast = () => { try { if (!closed && state.session) api.sendToFrontend({ type: 'paige:session', session: state.session, busy: !!state.job }, userId); } catch { /* ignore */ } };
    const reply = (result?: unknown, error?: string) => send({ type: 'paige:response', id: r.id, result, error });

    void (async () => {
      state.load ??= (async () => {
        const saved = record(await api.userStorage.getJson(SETTINGS, { fallback: { ...DEFAULTS }, userId }).catch(() => ({})));
        const found = record(saved.detected);
        state.settings = {
          connectionId: typeof saved.connectionId === 'string' ? saved.connectionId.slice(0, 100) : '', thinking: THINKING.includes(saved.thinking as Thinking) ? saved.thinking as Thinking : 'light',
          perspective: POV_SETTINGS.includes(saved.perspective as PovSetting) ? saved.perspective as PovSetting : 'preset',
          playMode: playModeOf(saved.playMode),
          storyConnectionId: typeof saved.storyConnectionId === 'string' ? saved.storyConnectionId.slice(0, 100) : '',
          presetId: typeof saved.presetId === 'string' ? saved.presetId.slice(0, 100) : '',
          aboutMe: typeof saved.aboutMe === 'string' ? saved.aboutMe.slice(0, ABOUT_MAX) : '',
          ...(saved.pairTipShown === true ? { pairTipShown: true } : {}),
          ...(typeof found.presetId === 'string' ? { detected: { presetId: found.presetId, presetName: String(found.presetName ?? ''), presetUpdatedAt: Number(found.presetUpdatedAt) || 0, pov: POVS.includes(found.pov as Pov) ? found.pov as Pov : null, quote: String(found.quote ?? '').slice(0, 200) } } : {}),
        };
        const session = await api.userStorage.getJson(SESSION, { fallback: null, userId }).catch(() => null);
        state.session = readSession(session) ?? freshSession('full');
      })();
      await state.load;
      const settings = state.settings!;
      const session = () => state.session!;
      const persist = async () => {
        const run = (state.saving ?? Promise.resolve()).then(() => api.userStorage.setJson(SESSION, state.session, { userId }));
        state.saving = run.catch(() => {});
        await run;
      };
      const input = record(r.input);

      if (r.action === 'snapshot') {
        const connections = await api.connections.list(userId).catch(() => []);
        const canPresets = api.permissions.has('presets');
        const presets = canPresets ? await Promise.resolve().then(() => api.presets.list({ limit: 200, userId })).then(r => r.data.map(p => ({ id: p.id, name: p.name })), () => []) : [];
        const fallback = connections.find(c => c.is_default)?.preset_id;
        return {
          settings, session: session(), busy: !!state.job, presets,
          defaultPreset: fallback ? { id: fallback, name: presets.find(p => p.id === fallback)?.name ?? '' } : null,
          connections: connections.map(c => ({ id: c.id, name: c.name, provider: c.provider, model: c.model })),
          permissions: { generation: api.permissions.has('generation'), characters: api.permissions.has('characters'), world_books: api.permissions.has('world_books'), personas: api.permissions.has('personas'), chats: api.permissions.has('chats'), chat_mutation: api.permissions.has('chat_mutation'), presets: canPresets },
        } satisfies Snapshot;
      }
      if (r.action === 'stop') { state.job?.abort(); return true; }
      async function preparePlay(opts: Settings, blocks = session().blocks, test?: CharacterTest, pair?: Pair) {
        const context = record(input.playContext);
        const follow = opts.playMode === 'active' || (!opts.playMode && !opts.presetId);
        const quick = opts.playMode === 'quick' || (!opts.playMode && !opts.presetId && !api.permissions.has('presets'));
        const id = (!quick && opts.storyConnectionId) || opts.connectionId;
        if (!id) throw new Error('Pick a model connection first.');
        const story = await api.connections.get(id, userId);
        if (!story) throw new Error('That story connection is gone. Pick another one under Settings.');
        if (quick) {
          const preview: PlayPreview = { label: 'Quick · ' + story.name, blocks: [], variables: [], warnings: [] };
          if (pair) return {story,preview,messages:pair.quick,parameters:{max_tokens:1800}};
          if (test?.turnSlot) return { story, preview, messages: [
            { role: 'system' as const, content: SEQUENCE_SYSTEM + '\n\n' + test.slot },
            { role: 'user' as const, content: test.turnSlot },
          ], parameters: { max_tokens: 1800 } };
          return { story, preview, messages: [{ role: 'system' as const, content: test ? CHARACTER_SYSTEM : PLAY_SYSTEM }, { role: 'user' as const, content: test ? test.slot + '\n\n' + PROBES : expandNames(opening(blocks), (blocks.find(b=>b.type==='Narrator') ?? blocks.find(b=>b.type==='Main character'))?.name || 'the cast', blocks.find(b=>b.type==='Persona')?.name || 'the player') }], parameters: { max_tokens: 1800 } };
        }
        if (!api.permissions.has('presets')) throw new Error('Grant Paige the presets permission in Extensions or choose Quick.');
        let presetId = follow ? text(context.activeId ?? '', 'active preset', 100) : opts.presetId;
        if (!presetId) presetId = (await api.connections.list(userId)).find(c => c.is_default)?.preset_id ?? '';
        if (!presetId) throw new Error('Pick a story preset under Settings or choose Quick.');
        const preset = await api.presets.get(presetId, userId).catch(() => null);
        if (!preset || preset.id !== presetId) throw new Error('That story preset is unavailable. Pick another in Settings or choose Quick.');
        const prompt_order = preset.prompt_order?.length ? preset.prompt_order : await api.presets.blocks.list(presetId, userId).catch(() => []);
        const trial = await presetTrial(api, userId, { ...preset, prompt_order }, blocks, context, story.name, test, pair);
        if (!api.permissions.has('chats')) trial.preview.warnings.push('Grant chats access to check the open chat’s profile.');
        if (follow && !context.activeId) trial.preview.warnings.unshift('Active preset unavailable. Using the default connection’s preset.');
        return { story, ...trial };
      }
      if (r.action === 'previewPlay') {
        const preview = await preparePlay({
          ...settings, playMode: playModeOf(input.playMode) ?? settings.playMode,
          connectionId: text(input.connectionId ?? settings.connectionId, 'connection', 100),
          storyConnectionId: text(input.storyConnectionId ?? settings.storyConnectionId ?? '', 'story connection', 100),
          presetId: text(input.presetId ?? settings.presetId, 'preset', 100),
        });
        return preview.preview;
      }
      if (r.action === 'saveSettings') {
        const connectionId = text(input.connectionId ?? '', 'connection', 100);
        if (connectionId && !await api.connections.get(connectionId, userId)) throw new Error('That connection is gone. Pick another one.');
        const storyConnectionId = text(input.storyConnectionId ?? settings.storyConnectionId ?? '', 'story connection', 100);
        const playMode = playModeOf(input.playMode) ?? settings.playMode;
        if (playMode !== 'quick' && storyConnectionId && !await api.connections.get(storyConnectionId, userId)) throw new Error('That story connection is gone. Pick another one.');
        state.settings = {
          ...settings, connectionId, storyConnectionId, playMode, thinking: THINKING.includes(input.thinking as Thinking) ? input.thinking as Thinking : settings.thinking,
          perspective: POV_SETTINGS.includes(input.perspective as PovSetting) ? input.perspective as PovSetting : settings.perspective,
          presetId: typeof input.presetId === 'string' ? text(input.presetId, 'preset', 100) : settings.presetId,
          aboutMe: typeof input.aboutMe === 'string' ? aboutMeIn(input.aboutMe) : settings.aboutMe,
        };
        await api.userStorage.setJson(SETTINGS, state.settings, { userId });
        // Read the preset now, so the panel can show what Paige found.
        if (state.settings.perspective === 'preset' && connectionId) await perspectiveFor(true).catch(() => {});
        return state.settings;
      }
      if (r.action === 'picture') {
        // A picture from this chat, for the panel to show.
        const turn = session().turns.find(t => t.picture?.id === input.id);
        if (!turn?.picture) throw new Error('That picture is gone.');
        const bytes = await api.userStorage.readBinary(picturePath(turn.picture), userId).catch(() => null);
        if (!bytes) throw new Error('That picture is gone.');
        return { mime: turn.picture.mime, data: toBase64(bytes) };
      }
      if (r.action === 'remember') {
        // Add or skip a line Paige suggested for the about-me note.
        const session = state.session!;
        const turn = session.turns.find(t => t.at === Number(input.at) && t.role === 'assistant');
        const line = turn?.remember?.[Number(input.index)];
        if (!turn || !line) throw new Error('That suggestion is gone.');
        if (line.state === 'open') {
          if (input.add === true) {
            const next = settings.aboutMe.trim() ? `${settings.aboutMe.trim()}\n- ${line.text}` : `- ${line.text}`;
            if (next.length > ABOUT_MAX) throw new Error('Your note is full. Make room in Settings first.');
            state.settings = { ...settings, aboutMe: next };
            await api.userStorage.setJson(SETTINGS, state.settings, { userId });
          }
          line.state = input.add === true ? 'added' : 'skipped';
          await persist(); broadcast();
        }
        return { settings: state.settings, session };
      }
      if (r.action === 'checkPreset') {
        await perspectiveFor(true);
        return state.settings;
      }
      if (r.action === 'exportSession') {
        // Everything needed to pick up where you left off: the chat, the notebook, the mode and which card it made.
        return { kind: 'paige-backup', version: 1, savedAt: Date.now(), session: session() };
      }
      if (state.job && r.action !== 'lumicastStatus') throw new Error('Paige is still writing. Wait for her, or press Stop.');

      if (r.action === 'setAdultPremise') {
        const current = session();
        if (input.sessionId !== current.id || input.previous !== (current.adultPremise ?? null))
          throw new Error('The premise changed elsewhere. Reopen it to see the latest version.');
        if (input.enabled === true) current.adultPremise = text(input.brief, 'adult premise', PREMISE_MAX);
        else if (input.enabled === false) delete current.adultPremise;
        else throw new Error('Choose whether to protect this premise.');
        await persist(); broadcast();
        return current;
      }
      if (r.action === 'resolveDraft') {
        const current = session(), turn = current.turns.at(-1);
        if (input.sessionId !== current.id || turn?.hold !== 'pending' || turn.role !== 'assistant' ||
            !turn.holdKey || turn.holdKey !== input.key || turn.at !== input.at)
          throw new Error('That proposal is no longer current.');
        if (input.apply === true) {
          if (turn.review || declined(turn.content) || turn.holdKey !== draftKey(current, turn.content, turn.at))
            throw new Error('The notebook or premise changed. Keep the current version and request a fresh draft.');
          const draft = heldDraft(current, turn);
          current.undo = current.blocks.map(b => ({ ...b }));
          current.blocks = draft.sheet;
          turn.saved = draft.saved;
          delete turn.hold;
        } else if (input.apply === false) turn.hold = 'discarded';
        else throw new Error('Choose whether to use this draft.');
        delete turn.holdKey;
        await persist(); broadcast();
        return current;
      }

      if (r.action === 'retheme') {
        const current = session(),
          src = current.source;
        if (!src) throw new Error('Bring a card to Paige first.');
        const step = input.step;
        if (input.key !== revisionKey(current))
          throw new Error('The notebook or plan changed. Reopen your preview before continuing.');
        const brief = briefOf(input.brief);
        if (step === 'loadStyle' || step === 'rememberStyle') {
          const creator = src.reference?.creator;
          if (!creator) throw new Error('This import has no creator name.');
          const path = 'creator-' + digest(creator.toLowerCase()) + '.json';
          if (step === 'rememberStyle') await api.userStorage.setJson(path, { style: brief.style }, { userId });
          const note = record(await api.userStorage.getJson(path, { fallback: {}, userId }));
          return { style: text(note.style ?? '', 'style', 1200) };
        }
        if (step === 'cleanup') {
          const changes = cleanup(current.blocks, input.menu === true, input.normalize === true);
          return { changes: checkedRevisions(current.blocks, brief, changes) };
        }
        if (step === 'save' || step === 'apply') {
          const next = step === 'apply' ? applyChanges(current, brief, input.changes) : undefined;
          if (next) {
            current.blocks = next;
            delete current.undo;
          }
          current.retheme = { ...current.retheme, brief, ...(next ? { applied: true } : {}) };
          await persist();
          broadcast();
          return { session: current };
        }
        if (!api.permissions.has('generation')) throw new Error('Grant Paige the generation permission in Extensions.');
        state.job = new AbortController();
        const controller = state.job;
        const timer = startDeadline(controller);
        broadcast();
        const check = () => checkRunning(controller.signal);
        let storyCalls = 0,
          reported = 0,
          total: Turn['usage'],
          editorUsage: Turn['usage'];
        try {
          async function ask(system: string, content: string, limit: number) {
            if (!settings.connectionId) throw new Error('Pick a Paige connection in Settings.');
            const c = await api.connections.get(settings.connectionId, userId);
            if (!c) throw new Error('Pick a Paige connection in Settings.');
            const req: GenerationRequestDTO & { provider: string; model: string } = {
              type: 'raw',
              connection_id: c.id,
              provider: c.provider,
              model: c.model,
              userId,
              messages: [
                { role: 'system', content: system },
                { role: 'user', content },
              ],
              parameters: { max_tokens: limit },
              reasoning: REASONING[settings.thinking],
              signal: controller.signal,
            };
            check();
            const res = record(
              await api.generate.raw(req).catch((err: unknown) => {
                check();
                throw generationError(err, c.provider, c.model);
              }),
            );
            check();
            editorUsage = readUsage(res.usage);
            if (
              typeof res.content !== 'string' ||
              !res.content.trim() ||
              /length|max_tokens|filter|safety|refus/i.test(String(res.finish_reason))
            )
              throw new Error('Paige returned no complete answer. Try a smaller scope or check your model.');
            return res.content.trim();
          }
          if (step === 'compare') {
            const plan = comparisonInput(input);
            if (!api.permissions.has('characters') || !api.permissions.has('world_books'))
              throw new Error('Grant Paige card and lorebook access.');
            const card = await api.characters.get(src.characterId, userId);
            if (!card) throw new Error('That original card is unavailable.');
            const saved = await readCard(card as unknown as CardIn);
            if (src.signature && src.signature !== saved.source.signature)
              throw new Error('The original changed in Lumi. Back up this notebook and bring the card in again.');
            const pair = comparisonPair(saved, current, input.greeting);
            const { story, messages, parameters, preview } = await preparePlay(settings, pair.right, undefined, pair);
            if (
              plan.turns.every((turn) => {
                const scan = plan.setup + '\n' + turn;
                return JSON.stringify(pair.fill(messages, true, scan)) === JSON.stringify(pair.fill(messages, false, scan));
              })
            )
              throw new Error(
                'The two story prompts are identical for these inputs. Apply your preview to the notebook or select a changed opening or lore trigger.',
              );
            const simulate = async (prompt: Message[]) => {
              check();
              const req: GenerationRequestDTO & { provider: string; model: string } = {
                type: 'raw',
                connection_id: story.id,
                provider: story.provider,
                model: story.model,
                userId,
                messages: prompt,
                parameters: { ...parameters, max_tokens: Math.min(parameters.max_tokens, 600) },
                signal: controller.signal,
              };
              storyCalls++;
              const res = record(
                await api.generate.raw(req).catch((err: unknown) => {
                  check();
                  throw generationError(err, story.provider, story.model);
                }),
              );
              check();
              const usage = readUsage(res.usage);
              if (usage) {
                reported++;
                total = {
                  in: (total?.in ?? 0) + usage.in,
                  out: (total?.out ?? 0) + usage.out,
                  cached: (total?.cached ?? 0) + (usage.cached ?? 0),
                };
              }
              return { content: res.content, finish_reason: res.finish_reason };
            };
            const first = Math.random() < 0.5;
            const a = await runBranch(pair, messages, first, plan, simulate);
            const b = await runBranch(pair, messages, !first, plan, simulate);
            const original = first ? 'A' : 'B';
            let review: string | undefined;
            if (plan.judge) {
              try {
                review = await ask(compareRules, JSON.stringify({ brief, plan, original, a, b }), 2200);
              } catch {
                check();
                review = 'Review unavailable. Keep your own verdict or check Paige’s connection.';
              }
            }
            const report = [
              preview.label,
              ...preview.warnings,
              'Estimated lore · no live chat or Grimoire',
              usageLine('Story', storyCalls, reported, total),
              plan.judge && usageLine('Paige', 1, editorUsage ? 1 : 0, editorUsage),
            ]
              .filter(Boolean)
              .join('\n');
            return { comparison: { a, b, inputs: plan.turns, original, review, report } satisfies Comparison };
          }
          if (step !== 'analyze' && step !== 'audition' && step !== 'draft') throw new Error('Invalid editorial step.');
          if (step !== 'analyze' && !brief.change) throw new Error('Type what you want changed first.');
          const request = editorialRequest(current, brief, step, text(input.focus ?? '', 'piece', 128), settings.aboutMe);
          const answer = await ask(request.system, request.content, step === 'draft' ? 12000 : 2400);
          const report = [request.coverage, usageLine('Paige', 1, editorUsage ? 1 : 0, editorUsage)]
            .filter(Boolean)
            .join('\n');
          if (step === 'draft') return { changes: request.parse(answer), report };
          current.retheme = {
            ...current.retheme,
            brief,
            [step === 'analyze' ? 'analysis' : 'audition']: [request.coverage, answer]
              .filter(Boolean)
              .join('\n')
              .slice(0, 12000),
          };
          await persist();
          return { session: current, report };
        } finally {
          clearTimeout(timer);
          state.job = undefined;
          broadcast();
        }
      }

      if (r.action === 'setMode') {
        session().mode = modeOf(input.mode);
        await persist(); broadcast();
        return session();
      }
      if (r.action === 'importSession') {
        let backup = record(input.backup);
        // Paige's own saved file (session.json) works too, as it is.
        if (!('kind' in backup) && backup.version === 1 && Array.isArray(backup.turns) && Array.isArray(backup.blocks)) backup = { kind: 'paige-backup', version: 1, session: backup };
        if (backup.kind !== 'paige-backup') throw new Error('That file isn\'t a Paige backup.');
        if (backup.version !== 1) throw new Error('That backup is from a newer Paige. Update Paige, then load it again.');
        const restored = readSession(backup.session);
        if (!restored) throw new Error('That backup is damaged, so nothing was loaded.');
        // What was open is kept, the same way Start over keeps it.
        if (session().turns.length > 1 || session().blocks.length) {
          try { await api.userStorage.setJson(`old/${session().id}.json`, session(), { userId }); } catch { /* best effort */ }
        }
        delete restored.undo;
        state.session = restored;
        await persist(); broadcast();
        return session();
      }
      if (r.action === 'startOver') {
        // The old session is kept, in case it was started over by mistake.
        try { await api.userStorage.setJson(`old/${session().id}.json`, session(), { userId }); } catch { /* best effort */ }
        state.session = freshSession(modeOf(input.mode));
        await persist(); broadcast();
        return session();
      }
      if (r.action === 'deleteTurn') {
        // Takes one message out of the chat Paige sees (a refusal left in the history invites more). The notebook keeps its pieces.
        const turns = session().turns;
        const at = Number(input.at);
        const index = turns.findIndex(t => t.at === at && t.role === input.role);
        if (index < 0) throw new Error('That message is already gone.');
        turns.splice(index, 1);
        delete session().undo;
        await persist(); broadcast();
        return session();
      }
      if (r.action === 'saveContinuity') {
        const current = session();
        const old = current.blocks.find(isContinuity);
        if (input.sessionId !== current.id || (old?.body ?? '') !== input.previous)
          throw new Error('The starting state changed elsewhere. Copy your edits and reload the note.');
        const content = text(input.body, 'starting state', 10000).replace(/^Name: Continuity[ \t]*$/gim, '').trim();
        if (!content) current.blocks = current.blocks.filter(b => !isContinuity(b));
        else {
          const body = 'Name: Continuity\n' + content;
          current.blocks = upsertBlocks(current.blocks, [{type: 'Notes', name: 'Continuity', body}]).sheet;
          current.blocks.find(isContinuity)!.edited = true;
        }
        delete current.undo;
        await persist(); broadcast();
        return current;
      }
      if (r.action === 'saveDecisions') {
        const current = session();
        const old = current.blocks.find(isDecisions);
        if (input.sessionId !== current.id || (old?.body ?? '') !== input.previous) throw new Error('The decisions changed elsewhere. Copy your edits, press Cancel and review the latest version.');
        const content = text(input.body, 'decisions', 10000).replace(/^Name: Decisions\s*$/gim, '').replace(/^Keep full cast:.*$/gim, '').trim();
        const lines = [content, input.keep === true ? 'Keep full cast: yes' : ''].filter(Boolean);
        if (!lines.length) current.blocks = current.blocks.filter(b => !isDecisions(b));
        else {
          const body = ['Name: Decisions', ...lines].join('\n');
          current.blocks = upsertBlocks(current.blocks, [{ type: 'Notes', name: 'Decisions', body }]).sheet;
          current.blocks.find(isDecisions)!.edited = true;
        }
        delete current.undo;
        await persist(); broadcast();
        return current;
      }
      if (r.action === 'addCues') {
        const current = session();
        const turn = current.turns.find(t => t.at === input.at && t.role === 'assistant' && t.review === 'character');
        const block = current.blocks.find(b => b.id === turn?.targetId && (b.type === 'Main character' || b.type === 'Side character'));
        if (turn?.incomplete || turn?.cut) throw new Error('That test was incomplete. Test again before adding cues.');
        if (!turn || !block || input.sessionId !== current.id || block.updatedAt !== turn.targetUpdatedAt || sections(block.body).has('in play')) throw new Error('That character changed. Test them again or edit their cues directly.');
        const cues = suggestedCues(turn.content);
        if (!cues || cues !== input.cues) throw new Error('The suggested cues changed. Run the test again.');
        block.body = text(block.body + '\n\n' + cues, 'piece text (maximum 40,000 characters)', 40_000);
        block.updatedAt = Date.now(); block.edited = true;
        delete current.undo;
        await persist(); broadcast();
        return current;
      }
      if (r.action === 'editBlock') {
        const block = session().blocks.find(b => b.id === input.id);
        if (!block) throw new Error('That piece is no longer in the notebook.');
        const body = text(input.body, 'piece text (maximum 40,000 characters)', 40_000);
        if (!body) throw new Error('A piece can\'t be empty. Use Delete instead.');
        delete session().undo;
        block.body = body; block.edited = true; block.updatedAt = Date.now();
        if (typeof input.name === 'string' && input.name.trim()) block.name = text(input.name, 'name', 120);
        await persist(); broadcast();
        return session();
      }
      if (r.action === 'deleteBlock') {
        delete session().undo;
        session().blocks = session().blocks.filter(b => b.id !== input.id);
        await persist(); broadcast();
        return session();
      }
      if (r.action === 'keepFirst') {
        const block = session().blocks.find(b => b.id === input.id && b.type === 'First message');
        delete session().undo;
        if (block) block.keep = input.keep === true;
        await persist(); broadcast();
        return session();
      }

      if (r.action === 'listCards') {
        if (!api.permissions.has('characters')) throw new Error('Grant Paige the characters permission in Extensions.');
        const cards: CardListItem[] = [];
        for (let offset = 0; offset < 5000; offset += 200) {
          const page = await api.characters.list({ offset, limit: 200, userId });
          for (const c of page.data) cards.push({ id: c.id, name: c.name, updatedAt: c.updated_at, paige: !!record(c.extensions).paige });
          if (page.data.length < 200) break;
        }
        return cards.sort((a, b) => b.updatedAt - a.updatedAt);
      }
      if (r.action === 'bringCard') {
        for (const permission of ['characters', 'world_books']) if (!api.permissions.has(permission)) throw new Error(`Grant Paige the ${permission} permission in Extensions to bring a card in.`);
        const characterId = text(input.characterId, 'card', 100);
        const card = await api.characters.get(characterId, userId);
        if (!card) throw new Error('That card isn’t in Lumiverse anymore.');
        const { blocks, source } = await readCard(card as unknown as CardIn);
        // What was open is kept, the same way Start over keeps it.
        if (session().turns.length > 1 || session().blocks.length) {
          try { await api.userStorage.setJson(`old/${session().id}.json`, session(), { userId }); } catch { /* best effort */ }
        }
        const fresh = freshSession(session().mode);
        fresh.turns = [{ role: 'assistant', content: fixGreeting(card.name, blocks.length), at: Date.now() }];
        fresh.blocks = blocks; fresh.source = source;
        const kept = record(record(record((card as { extensions?: unknown }).extensions).paige).surprise);
        if (typeof kept.dayOne === 'string' && kept.dayOne.trim()) {
          // This one was made to be found out in play, so it stays covered.
          fresh.mode = 'surprise';
          const notes = [{ type: 'Notes' as const, name: 'Day one', body: `Name: Day one\n${kept.dayOne.slice(0, 20_000)}` }, ...(typeof kept.decisions === 'string' && kept.decisions.trim() ? [{ type: 'Notes' as const, name: 'Decisions', body: kept.decisions.slice(0, 10_000) }] : [])];
          cover(fresh.blocks, fresh.blocks);
          fresh.blocks = upsertBlocks(fresh.blocks, notes).sheet;
          fresh.build = { checkedAt: Date.now() };
        }
        state.session = fresh;
        await persist(); broadcast();
        return { session: fresh, skipped: source.skipped };
      }
      async function chatPrompt(current: Session) {
        const rp = current.roleplay;
        if (!current.source || !rp?.on || !rp.chatId) throw new Error('Bring a card back and switch on “Let Paige read the roleplay” first.');
        if (!api.permissions.has('chats')) throw new Error('Grant Paige the chats permission in Extensions.');
        const chat = await api.chats.get(rp.chatId, userId);
        if (!chat || chat.character_id !== current.source.characterId) throw new Error('That chat isn’t one of this card’s chats.');
        const run = await api.generate.dryRun({ chatId: rp.chatId }, userId).catch(() => {
          throw new Error('Paige couldn’t build the prompt. Check this chat and its active preset in Lumi.');
        }) as unknown as DryRunIn;
        return { run, rp, coverage: loreCoverage(run, current) };
      }
      if (r.action === 'checkLore') {
        if (!api.permissions.has('generation')) throw new Error('Grant Paige the generation permission in Extensions.');
        return (await chatPrompt(session())).coverage;
      }
      if (r.action === 'listChats') {
        const current = session();
        if (!current.source) throw new Error('Bring a card to Paige first.');
        if (!api.permissions.has('chats')) throw new Error('Grant Paige the chats permission in Extensions so she can see this card’s chats.');
        const page = await api.chats.list({ characterId: current.source.characterId, limit: 50, userId });
        return page.data.sort((a, b) => b.updated_at - a.updated_at).map(c => ({ id: c.id, name: c.name || 'Untitled chat', updatedAt: c.updated_at })) satisfies ChatListItem[];
      }
      if (r.action === 'setRoleplay') {
        const current = session();
        if (!current.source) throw new Error('Bring a card to Paige first.');
        const on = input.on === true;
        const chatId = text(input.chatId ?? '', 'chat', 100);
        if (on) {
          if (!chatId) throw new Error('Pick which chat Paige should read.');
          const chat = await api.chats.get(chatId, userId);
          if (!chat || chat.character_id !== current.source.characterId) throw new Error('That chat isn’t one of this card’s chats.');
          const reach: Reach = REACHES.includes(input.reach as Reach) ? input.reach as Reach : current.roleplay?.reach ?? 'recent';
          current.roleplay = { on: true, chatId, chatName: chat.name || 'Untitled chat', reach };
          const preview = await readRoleplay(current);
          await persist(); broadcast();
          return { session: current, words: preview.words, count: preview.count, cleaned: preview.cleaned };
        }
        if (current.roleplay) current.roleplay.on = false;
        await persist(); broadcast();
        return { session: current, words: 0, count: 0 };
      }

      if (r.action === 'uncover') {
        const current = session();
        for (const b of current.blocks) if (input.all === true || b.id === input.id) delete b.covered;
        if (current.undo) for (const b of current.undo) if (input.all === true || b.id === input.id) delete b.covered;
        await persist(); broadcast();
        return current;
      }
      if (r.action === 'build') {
        if (session().turns.at(-1)?.hold === 'pending') throw new Error(DRAFT_WAITING);
        return await buildStep(session());
      }
      // Taking back a build starts it over, one step at a time like the first time.
      if (r.action === 'retry' && [...session().turns].reverse().find(t => t.role === 'user')?.build) { input.restart = true; return await buildStep(session()); }
      if (r.action === 'send' || r.action === 'retry') {
        if (!api.permissions.has('generation')) throw new Error('Grant Paige the generation permission in Extensions.');
        if (!settings.connectionId) throw new Error('Pick a model connection for Paige under Settings first.');
        const connection = await api.connections.get(settings.connectionId, userId);
        if (!connection) throw new Error('Paige\'s model connection is gone. Pick another one under Settings.');
        const current = session();
        const lastUser = [...current.turns].reverse().find(t => t.role === 'user');
        const review = r.action === 'send' ? input.review : lastUser?.review;
        const targetId = r.action === 'send' ? input.targetId : lastUser?.targetId;
        const personTest = review === 'character' || review === 'sequence';
        const args = r.action === 'send' ? input : lastUser;
        const moments = review === 'moments' ? momentsOf(args?.moments) : undefined;
        const scenarios = moments ? momentTest(current.blocks, moments, current.source) : undefined;
        const sequence = review === 'sequence' ? sequenceOf(args?.sequence) : undefined;
        const expectation = personTest ? text(args?.expectation ?? '', 'expected behavior', 1000) : '';
        const target = personTest || review === 'play' ? current.blocks.find(b => b.id === targetId) : undefined;
        const four = !review && (r.action === 'send' ? input.text : lastUser?.content) === OPENINGS;
        // Only the last reply can still be saved, so anything sent now would throw a waiting draft away.
        if (r.action === 'send' && current.turns.at(-1)?.hold === 'pending') throw new Error(DRAFT_WAITING);
        if (personTest && (!target || !['Main character', 'Side character'].includes(target.type))) throw new Error('Pick a character in the notebook to test.');
        if (review === 'play' && targetId && target?.type !== 'First message') throw new Error('That opening is gone. Pick another one.');
        const selected = target ? { targetId: target.id, targetUpdatedAt: target.updatedAt } : {};
        if (review !== undefined && !isReview(review)) throw new Error('Unknown Paige review.');
        // Summarize only the last reply. Never resend the entire notebook or rerun a playtest.
        const beforeRequest = r.action === 'retry' && lastUser ? current.turns.indexOf(lastUser) : current.turns.length;
        const recap = review === 'recap' ? current.turns[beforeRequest - 1] : undefined;
        if (review === 'recap' && (recap?.role !== 'assistant' || recap.review === 'recap')) throw new Error('There is no reply to summarize.');
        if (review && !recap && review !== 'brainstorm' && !current.blocks.some(b => b.type !== 'Notes')) throw new Error('The notebook needs a piece first.');
        if (review && (input.picture || input.dryRun)) throw new Error('Paige takes pictures and dry runs separately from reviews.');
        if (review === 'learn' && (!current.source || !current.roleplay?.on)) throw new Error('Bring a card and enable roleplay reading first.');
        if (r.action === 'send') {
          const message = text(input.text ?? '', 'message (maximum 20,000 characters)', 20_000);
          const sent = record(input.picture);
          let picture: Turn['picture'];
          if (input.picture !== undefined) {
            const mime = sent.mime as PictureMime;
            if (!PICTURE_MIMES.includes(mime) || typeof sent.data !== 'string' || !/^[A-Za-z0-9+/]+={0,2}$/.test(sent.data)) throw new Error('That picture couldn’t be read. Try a JPEG, PNG or WebP.');
            const bytes = fromBase64(sent.data);
            if (bytes.length > PICTURE_MAX_BYTES) throw new Error('That picture is too big. Try a smaller one.');
            picture = { id: uuid(), mime };
            await api.userStorage.writeBinary(picturePath(picture), bytes, userId);
          }
          let dryRun: Turn['dryRun'];
          if (input.dryRun === true) {
            // The full prompt the main model gets for the roleplay chat, built without calling the model.
            const { run, rp, coverage } = await chatPrompt(current);
            const report = dryRunText(run, rp.chatName);
            report.text = coverage + '\n\n' + report.text;
            dryRun = { id: uuid(), tokens: report.tokens, chatName: rp.chatName };
            await api.userStorage.setJson(`dryruns/${dryRun.id}.json`, { text: report.text, at: Date.now() }, { userId });
          }
          if (!message && !picture && !dryRun) throw new Error('Type something first.');
          if (current.turns.length >= MAX_TURNS) throw new Error('This session is very long. Make the card, then use Start over for the next one.');
          current.turns.push({ role: 'user', ...selected, ...(moments ? { moments } : {}), ...(sequence ? { sequence } : {}), ...(expectation ? { expectation } : {}), content: message, at: Date.now(), ...(review ? { review } : {}), ...(picture ? { picture } : {}), ...(dryRun ? { dryRun } : {}) });
          current.undo = current.blocks.map(b => ({ ...b }));
        } else {
          // A retry takes back Paige's last reply and whatever it put on the Sheet.
          const last = current.turns[current.turns.length - 1];
          if (last?.role === 'assistant' && current.turns.length > 1) current.turns.pop();
          if (current.turns[current.turns.length - 1]?.role !== 'user') throw new Error('There is nothing to retry yet.');
          if (!review && current.undo) current.blocks = current.undo.map(b => ({ ...b }));
          else current.undo = current.blocks.map(b => ({ ...b }));
        }
        await persist(); broadcast();
        const controller = new AbortController();
        state.job = controller;
        const timer = startDeadline(controller);
        let written = '';
        try {
          let samples = '', playLabel = '', withPreset = false, simulationUsage: Turn['usage'];
          let coverage = '', incomplete = false, calls = 0, reported = 0;
          let reviewBlocks = current.blocks;
          if (review === 'play' || personTest || scenarios) {
            const person = personTest ? target : undefined;
            const test = person ? { name: person.name, slot: uuid(), ...(sequence ? { turnSlot: uuid() } : {}) } : undefined;
            const blocks = review === 'play' && target
              ? current.blocks.map(b => b.type === 'First message' ? { ...b, keep: b.id === target.id } : b)
              : current.blocks;
            // Paige must judge the same greeting the simulation received,
            // even when the selected alternate isn't marked for export.
            if (review === 'play' && target) reviewBlocks = blocks;
            if (person) {
              reviewBlocks = [person, ...blocks.filter(b => b.id !== person.id)];
            }
            const scene = scenarios ? 'Independent situations' : person ? longContent(person) : opening(blocks);
            if (!scene.trim()) throw new Error('The playtest needs a character, a scenario or a kept greeting.');
            if (scene.length > 90000) throw new Error('This test exceeds 90,000 characters. Shorten the active entries before playtesting.');
            const { story, messages, parameters, preview } = await preparePlay(settings, blocks, test, scenarios?.template);
            const checkStop = () => checkRunning(controller.signal);
            withPreset = preview.blocks.length > 0;
            const hypothetical = person && (!sequence || sequence.mode === 'compare') && !paired(person, blocks.some(b => b.type === 'Narrator'));
            playLabel = [target?.name, hypothetical && 'hypothetical Short', preview.label, ...preview.warnings].filter(Boolean).join(' · ');
            if (test && !messages.some(m => m.content.includes(test.slot))) throw new Error('The preset omitted the character. Choose another preset or Quick.');
            const simulate = async (prompt: typeof messages) => {
              calls++;
              checkStop();
              const trial: GenerationRequestDTO & { provider: string; model: string } = {
                type: 'raw', connection_id: story.id, provider: story.provider, model: story.model, userId,
                messages: prompt,
                parameters: sequence || scenarios ? { ...parameters, max_tokens: Math.min(600, parameters.max_tokens) } : parameters,
                signal: controller.signal,
              };
              const simulation = record(await api.generate.raw(trial).catch((e: unknown) => {
                checkStop(); throw generationError(e, story.provider, story.model, false);
              }));
              checkStop();
              const usage = readUsage(simulation.usage);
              if (usage) {
                reported++;
                simulationUsage = { in: (simulationUsage?.in ?? 0) + usage.in, out: (simulationUsage?.out ?? 0) + usage.out, cached: (simulationUsage?.cached ?? 0) + (usage.cached ?? 0) };
              }
              return { content: simulation.content, finish_reason: simulation.finish_reason };
            };
            if (scenarios || (test && person)) {
              const evaluation = scenarios ? await scenarios.evaluate(messages, simulate)
                : await evaluatePerson(person!, scene, test!, messages, sequence, simulate);
              ({ samples, coverage, incomplete } = evaluation);
              if (!evaluation.received) {
                const testReport = coverage + '\n' + usageLine('Story', calls, reported, simulationUsage) + '\nPaige review skipped';
                current.turns.push({ role: 'assistant', ...selected, playLabel, testReport, incomplete, review, at: Date.now(),
                  content: 'No usable replies to judge. Check the story model and preset before retrying. Your notebook is unchanged.' });
                await persist();
                return { session: current, stopped: false, cutOff: false };
              }
              if (expectation) samples = 'Author expectation (judge only): ' + expectation + '\n' + samples;
            } else {
              samples = String((await simulate(messages)).content ?? '').trim().slice(0, 10000);
              if (!samples) throw new Error('The simulation returned no text. Retry or choose another connection.');
            }
            checkStop();
          }
          const turns = recap ? [] : await withPicture(current.turns);
          checkRunning(controller.signal);
          // Samples go only to this review as user-level evidence, never into session history.
          const audit = review === 'continuity' || review === 'flexibility' || review === 'moments';
          if (audit) {
            const context = auditContext(reviewBlocks, current.source);
            turns[turns.length - 1].content += '\n<editorial_evidence>\n' + JSON.stringify(context) + '\n</editorial_evidence>';
          }
          if (samples) turns[turns.length - 1].content += `\n<samples>\n${samples}\n</samples>`;
          const request: GenerationRequestDTO & { provider: string; model: string } = {
            type: 'raw', connection_id: connection.id, provider: connection.provider, model: connection.model, userId,
            messages: recap ? [
              { role: 'system', content: reviewRules('recap', []) },
              { role: 'user', content: JSON.stringify({ interrupted: !!recap.cut, reply: coverReply(recap.content, current) }) },
            ] : buildMessages({
              authoring: !review, review: review ? reviewRules(review, reviewBlocks, withPreset) : four ? OPENING_RULES : undefined,
              cache: cacheFor(connection.provider, connection.model), notebookLast: notebookLast(connection.model), adultPremise: current.adultPremise, mode: current.mode, blocks: reviewBlocks, turns, audit,
              perspective: review ? undefined : await perspectiveFor(false).catch(() => perspectiveRule(FALLBACK_POV, 'default')),
              fixing: current.source?.name, aboutMe: settings.aboutMe,
              roleplay: (!review || review === 'learn') && current.roleplay?.on ? (await readRoleplay(current)).text : undefined,
            }),
            parameters: {
              max_tokens: recap ? 1024 : 16000,
              // Lumi's OpenAI-compatible adapter translates this to stream_options.include_usage.
              ...(typeof api.generate.rawStream === 'function' && ['openai', 'nanogpt', 'openrouter'].includes(connection.provider)
                ? { _include_usage: true } : {}),
            }, ...(thinkingFor(current, settings.thinking) ? { reasoning: { ...thinkingFor(current, settings.thinking)! } } : {}), signal: controller.signal,
          };
          let reasoning = '', finish = '', usage: Turn['usage'];
          try {
            if (typeof api.generate.rawStream === 'function') {
              let lastSend = 0;
              for await (const chunk of api.generate.rawStream(request)) {
                if (chunk.type === 'token') {
                  written += chunk.token;
                  // Batched so a fast model doesn't flood the panel.
                  if (Date.now() - lastSend > 80) { lastSend = Date.now(); send({ type: 'paige:stream', id: r.id, text: review ? reviewText(written) : written }); }
                } else if (chunk.type === 'reasoning') reasoning += chunk.token;
                else if (chunk.type === 'done') { written = chunk.content || written; reasoning = chunk.reasoning || reasoning; finish = chunk.finish_reason; usage = readUsage(chunk.usage); }
              }
            } else {
              const value = record(await api.generate.raw(request));
              written = typeof value.content === 'string' ? value.content : '';
              reasoning = typeof value.reasoning === 'string' ? value.reasoning : '';
              finish = String(value.finish_reason ?? '');
              usage = readUsage(value.usage);
            }
          } catch (error) {
            if (!controller.signal.aborted) throw generationError(error, connection.provider, connection.model, !recap && !!lastPicture(current.turns));
          }
          // Some providers close the stream quietly on abort, others throw.
          if (controller.signal.aborted) {
            if (!written.trim()) checkRunning(controller.signal);
            finish = controller.signal.reason?.name === 'TimeoutError' ? 'timeout' : 'stopped';
          }
          if (!review && !written.trim() && filtered(finish)) written = 'PAIGE_LIMIT The provider filtered this reply.';
          if (!written.trim()) throw new ModelRequestError(reasoning ? 'The model only thought and never answered. Set Thinking to Off or Light under Settings, or try again.' : `The model sent back an empty reply (finish reason: ${finish || 'none given'}). Try again, or pick another connection.`);
          const testReport = calls ? [coverage, usageLine('Story', calls, reported, simulationUsage), usageLine('Paige', 1, usage ? 1 : 0, usage)].filter(Boolean).join('\n') : '';
          if (simulationUsage) usage = { in: simulationUsage.in + (usage?.in ?? 0), out: simulationUsage.out + (usage?.out ?? 0), cached: (simulationUsage.cached ?? 0) + (usage?.cached ?? 0) };
          // Decide on the whole reply before committing any block, including private notes.
          const at = Date.now();
          const refused = !review && (declined(written) || filtered(finish));
          const draft = review || refused ? undefined : prepareDraft(current, written, four);
          const hold: Turn['hold'] = refused ? 'declined' :
            draft && holdReason(current, written, draft) ? 'pending' : undefined;
          const holdKey = hold === 'pending' ? draftKey(current, written.trim(), at) : undefined;
          const saved = draft && !hold ? draft.saved : [];
          if (draft && !hold) current.blocks = draft.sheet;
          const lost = review ? null : unfinishedPiece(written);
          const why = finish === 'timeout' || finish === 'stopped' ? finish : /length|max_(?:output_)?tokens/i.test(finish) ? 'length' : lost ? 'unfinished' : null;
          const cut = why ? { why, finish: finish || 'none given', ...(lost ? { lost } : {}) } as const : undefined;
          const known = state.settings!.aboutMe.split('\n').map(l => l.replace(/^[-*•]\s*/, ''));
          const remember = (hold || four || (review && review !== 'learn') ? [] : rememberLines(written)).filter(l => !known.some(k => sameLine(k, l))).slice(0, 1).map(text => ({ text, state: 'open' as const }));
          if (review) written = reviewText(written) || (review === 'brainstorm' ? 'No usable pitches came back. Try Retry.' : remember.length ? 'A possible preference for you to review.' : 'No review text came back. Your notebook is unchanged.');
          current.turns.push({ role: 'assistant', ...selected, ...(testReport ? { testReport } : {}), ...(incomplete ? { incomplete } : {}), ...(playLabel ? { playLabel } : {}), ...(review ? { review } : {}), content: written.trim(), at, ...(hold ? { hold, holdKey } : {}), ...(saved.length ? { saved } : {}), ...(cut ? { cut } : {}), ...(remember.length ? { remember } : {}), ...(usage ? { usage } : {}) });
          await persist();
          return { session: current, stopped: why === 'stopped', cutOff: !!why && why !== 'stopped' };
        } finally {
          clearTimeout(timer);
          state.job = undefined;
          broadcast();
        }
      }

      /**
       * One step of a Surprise me build: the plan, a few pieces, or the check. The panel asks again until nothing is left,
       * so no single request runs long and a stopped build carries on where it was.
       */
      async function buildStep(current: Session): Promise<{ session: Session; next: string | null }> {
        if (!api.permissions.has('generation')) throw new Error('Grant Paige the generation permission in Extensions.');
        if (!settings.connectionId) throw new Error('Pick a model connection for Paige under Settings first.');
        const connection = await api.connections.get(settings.connectionId, userId);
        if (!connection) throw new Error('Paige\'s model connection is gone. Pick another one under Settings.');
        if (!current.blocks.some(isDayOne)) throw new Error('Paige needs a Day one page first. Tell her your idea in Chat.');
        if (input.restart === true) {
          const last = current.turns.at(-1);
          if (last?.role === 'assistant' && current.turns.at(-2)?.build) current.turns.pop();
          if (current.undo) current.blocks = current.undo.map(b => ({ ...b }));
          delete current.build;
        }
        if (input.again === true && current.build) { delete current.build.checkedAt; current.build.passes = 0; }
        const step = nextStep(current);
        if (!step) return { session: current, next: null };
        if (!current.turns.at(-1)?.build) {
          if (current.turns.length >= MAX_TURNS) throw new Error('This session is very long. Make the card, then use Start over for the next one.');
          current.turns.push({ role: 'user', content: step.kind === 'check' ? 'Check it against day one.' : 'Build the rest.', at: Date.now(), build: true });
          current.undo = current.blocks.map(b => ({ ...b }));
          current.build = step.kind === 'check' ? { ...current.build, line: '', usage: undefined, passes: 0, fixed: [], yours: [] } : { fixed: [], yours: [] };
        }
        const build = current.build ??= {};
        await persist(); broadcast();
        const controller = new AbortController();
        state.job = controller;
        const timer = startDeadline(controller);
        try {
          send({ type: 'paige:stream', id: r.id, text: `*${step.label}…*` });
          const reply = await ask(connection, step, controller.signal);
          if (reply.usage) build.usage = { in: (build.usage?.in ?? 0) + reply.usage.in, out: (build.usage?.out ?? 0) + reply.usage.out, ...(build.usage?.cached !== undefined || reply.usage.cached !== undefined ? { cached: (build.usage?.cached ?? 0) + (reply.usage.cached ?? 0) } : {}) };
          if (declined(reply.text) || filtered(reply.finish)) {
            await persist();
            throw new Error('The model declined this step. Nothing from its reply was saved. Earlier pieces are intact.');
          }
          if (announcedShift(reply.text)) {
            await persist();
            throw new Error('Paige proposed changing the premise. This step was left out. Confirm the premise in Chat before continuing.');
          }
          const parsed = parseBlocks(reply.text);
          if (step.kind === 'check') await applyCheck(current, build, parsed, reply.text);
          else {
            // Only what this step asked for, and never over something that's already there.
            const wanted = parsed.filter(p => step.kind === 'plan'
              ? (p.type === 'Notes' ? /^(?:how they fit|continuity|build list)$/i.test(p.name) : p.type === 'Narrator' || p.type === 'Scenario')
              : step.want.some(w => w.type === p.type && has([{ id: '', type: p.type, name: p.name, body: '', updatedAt: 0 }], { ...w, count: 1 })))
              .map(p => p.type === 'First message' ? { ...p, name: '' } : p)
              .filter(p => p.type === 'First message' || !current.blocks.some(b => b.type === p.type && (p.type === 'Scenario' || b.name.toLowerCase() === p.name.toLowerCase()) && (b.edited || !b.covered)));
            const outcome = upsertBlocks(current.blocks, wanted);
            const before = nextStep(current);
            guardRewrites(current.blocks, outcome.sheet, outcome.replaced);
            checkPremise(current.blocks, outcome.sheet);
            current.blocks = outcome.sheet;
            cover(current.blocks, outcome.added);
            if (step.kind === 'plan') build.line = playerLine(reply.text) || build.line;
            await persist();
            // The same step again means it brought nothing back. Keep what's done and let the player decide.
            if (JSON.stringify(nextStep(current)) === JSON.stringify(before)) throw new Error(`Paige didn’t get through this step${reply.finish && /length|max/i.test(reply.finish) ? ' because the reply hit the model’s length limit' : ''}. What’s done so far is saved. Press Finish building to try again.`);
          }
          const next = nextStep(current);
          if (!next) {
            current.turns.push({ role: 'assistant', content: doneText(current), at: Date.now(), ...(build.usage ? { usage: build.usage } : {}) });
          }
          await persist();
          return { session: current, next: next?.label ?? null };
        } finally {
          clearTimeout(timer);
          state.job = undefined;
          broadcast();
        }
      }
      async function ask(connection: { id: string; provider: string; model: string }, step: Step, signal: AbortSignal) {
        const current = session();
        const task = step.kind === 'plan' ? planTask(current.blocks) : step.kind === 'write' ? writeTask(step.want) : '';
        const openings = step.kind === 'write' && step.want.some(w => w.type === 'First message');
        const messages = step.kind === 'check' ? checkMessages(current.blocks) : buildMessages({
          authoring: true, review: task, cache: cacheFor(connection.provider, connection.model), notebookLast: notebookLast(connection.model), adultPremise: current.adultPremise, mode: current.mode, blocks: current.blocks,
          turns: await withPicture(current.turns), aboutMe: settings.aboutMe,
          perspective: openings ? await perspectiveFor(false).catch(() => perspectiveRule(FALLBACK_POV, 'default')) : undefined,
        });
        // The plan, the openings and the check are where a little more thought pays off.
        if (step.kind === 'check') messages[0].content += '\n' + PREMISE_RULES + '\n' + premiseNote(current.adultPremise);
        const think = settings.thinking === 'light' && (step.kind !== 'write' || openings) ? { source: 'custom', apiReasoning: true, effort: 'medium' } as const : REASONING[settings.thinking];
        const streams = typeof api.generate.rawStream === 'function';
        const request: GenerationRequestDTO & { provider: string; model: string } = {
          type: 'raw', connection_id: connection.id, provider: connection.provider, model: connection.model, userId, messages,
          parameters: { max_tokens: 16000, ...(streams && ['openai', 'nanogpt', 'openrouter'].includes(connection.provider) ? { _include_usage: true } : {}) },
          ...(think ? { reasoning: { ...think } } : {}), signal,
        };
        let text = '', finish = '', usage: Turn['usage'];
        try {
          if (streams) for await (const chunk of api.generate.rawStream(request)) {
            if (chunk.type === 'token') text += chunk.token;
            else if (chunk.type === 'done') { text = chunk.content || text; finish = chunk.finish_reason ?? ''; usage = readUsage(chunk.usage); }
          } else {
            const value = record(await api.generate.raw(request));
            text = typeof value.content === 'string' ? value.content : ''; finish = String(value.finish_reason ?? ''); usage = readUsage(value.usage);
          }
        } catch (error) {
          if (!signal.aborted) throw generationError(error, connection.provider, connection.model, step.kind !== 'check' && !!lastPicture(current.turns));
        }
        checkRunning(signal);
        if (!text.trim() && !filtered(finish)) throw new ModelRequestError('The model sent back an empty reply. What’s done so far is saved. Press the button again to carry on.');
        return { text, finish, usage };
      }
      // Covered builds have no interactive comparison. Stage updates before committing.
      function checkPremise(before: Block[], after: Block[]) {
        if (before.some(old => adultSignals([old]) && after.some(b => b.id === old.id && !adultSignals([b]))))
          throw new Error('This step dropped adult material from an existing piece. Its changes were left out. Check the premise in Chat.');
      }
      /** Puts the check's corrections in, leaving the player's own edits alone, and checks once more if anything changed. */
      async function applyCheck(current: Session, build: BuildState, parsed: ReturnType<typeof parseBlocks>, reply: string) {
        const verdict = checkVerdict(reply);
        const fixes = parsed.filter(p => !staysOpen(p)).flatMap(p => {
          const b = current.blocks.find(x => x.type === p.type && (p.type === 'Scenario' || x.name.toLowerCase() === p.name.toLowerCase()));
          return b && b.body.trim() !== p.body.trim() ? [{ p, b }] : [];
        });
        if (!verdict && !fixes.length) throw new Error('Paige’s check didn’t finish. The card is saved as it was. Press the button again to check it.');
        const yours = fixes.filter(f => f.b.edited).map(f => f.b.id), ours = fixes.filter(f => !f.b.edited);
        const proposed = current.blocks.map(b => {
          const match = ours.find(f => f.b.id === b.id);
          return match ? { ...b, body: match.p.body, updatedAt: Date.now() } : { ...b };
        });
        guardRewrites(current.blocks, proposed, ours.map(f => f.b));
        checkPremise(current.blocks, proposed);
        current.blocks = proposed;
        build.fixed = [...new Set([...(build.fixed ?? []), ...ours.map(f => f.b.id)])];
        build.yours = [...new Set([...(build.yours ?? []), ...yours])];
        build.passes = (build.passes ?? 0) + 1;
        // A cut-off check, or one that changed things, gets one more look. Twice is enough.
        if ((ours.length || !verdict) && build.passes < 2) return;
        build.checkedAt = Date.now();
      }

      if (r.action === 'makeCard') {
        for (const permission of ['characters', 'world_books']) if (!api.permissions.has(permission)) throw new Error(`Grant Paige the ${permission} permission in Extensions to make the card.`);
        const current = session();
        if (current.retheme?.applied && current.source && input.asCopy!==true && input.overwriteOriginal!==true) throw new Error('This retheme defaults to a copy. Choose explicitly before updating the original.');
        if (current.source) return await saveFixes(current, input.asCopy === true, typeof input.name === 'string' ? input.name : '', input.sendLooks === true, input.sendChanged === true);
        if (!current.blocks.some(b => b.type !== 'First message' && b.type !== 'Notes')) throw new Error('The notebook is empty. Build something with Paige first.');
        const plan = planCard(current.blocks, { name: typeof input.name === 'string' ? input.name : '' });
        if (plan.persona && !api.permissions.has('personas')) throw new Error('Grant Paige the personas permission in Extensions to make your persona, or delete the persona from the notebook.');
        // A covered card remembers its day one page, so bringing it back to Paige keeps the rest out of sight.
        const mark = { paige: { sessionId: current.id, ...surpriseMark(current) } };
        // The card from this session, if it's still there, gets updated instead of made twice.
        const old = current.card ? await api.characters.get(current.card.characterId, userId).catch(() => null) : null;
        let book = old && current.card?.worldBookId && old.world_book_ids?.includes(current.card.worldBookId) ? await api.world_books.get(current.card.worldBookId, userId).catch(() => null) : null;
        if (!book) book = await api.world_books.create({ name: `${plan.card.name} · Paige`.slice(0, 100), description: 'Characters and lore built with Paige.', metadata: mark }, userId);
        else {
          await api.world_books.update(book.id, { name: `${plan.card.name} · Paige`.slice(0, 100) }, userId).catch(() => {});
          // Paige's own entries are rebuilt; anything added by hand stays.
          for (let offset = 0, guard = 0; guard < 50; guard++) {
            const page = await api.world_books.entries.list(book.id, { offset, limit: 200, userId });
            const ours = page.data.filter(e => record(e.extensions).paige);
            for (const entry of ours) await api.world_books.entries.delete(entry.id, userId);
            offset += page.data.length - ours.length;
            if (page.data.length < 200) break;
          }
        }
        for (const [index, entry] of plan.entries.entries()) {
          await api.world_books.entries.create(book.id, { key: entry.key, comment: entry.comment, content: entry.content, constant: entry.constant, selective: false, disabled: entry.disabled === true, case_sensitive: false, match_whole_words: true, order_value: 100 + index, ...groupFields(entry), extensions: { paige: { sessionId: current.id } } }, userId);
        }
        const fields = { ...plan.card, world_book_ids: [...new Set([...(old?.world_book_ids ?? []), book.id])] };
        const character = old ? await api.characters.update(old.id, { ...fields, extensions: { ...record(old.extensions), ...mark } }, userId) : await api.characters.create({ ...fields, extensions: mark }, userId);
        let personaId: string | undefined, personaName = '', personaNote = '';
        if (plan.persona) {
          const existing = current.card?.personaId ? await api.personas.get(current.card.personaId, userId).catch(() => null) : null;
          const persona = existing ? await api.personas.update(existing.id, plan.persona, userId) : await api.personas.create({ ...plan.persona, metadata: mark }, userId);
          personaId = persona.id; personaName = persona.name;
        } else if (current.card?.personaId) personaNote = 'The persona from last time was left alone in Lumiverse.';
        const pictureNote = await setCardPicture(character.id, input.pictureId);
        current.card = { characterId: character.id, worldBookId: book.id, personaId, name: character.name, savedAt: Date.now() };
        await persist(); broadcast();
        let cast: CastStatus | null = null;
        if (input.sendLooks === true) cast = await sendNewLooks(current, plan.card.name, input.sendChanged === true);
        return { updated: !!old, name: character.name, entries: plan.entries.length, greetings: (plan.card.first_mes ? 1 : 0) + plan.card.alternate_greetings.length, personaName, personaNote, notes: [...await pairTipOnce(plan.notes), ...pictureNote], cast, session: current } satisfies CardResult;
      }

      if (r.action === 'sendLooks') return await sendLooks(session(), session().card?.name ?? '', Array.isArray(input.only) ? input.only.filter((n): n is string => typeof n === 'string').slice(0, 40) : undefined);
      if (r.action === 'lumicastStatus') {
        const pool = (api as unknown as { rpcPool?: { read?: (e: string) => Promise<unknown> } }).rpcPool;
        if (typeof pool?.read !== 'function') return null;
        try {
          const status = record(await pool.read('lumicast.paige.status'));
          return status.sessionId === session().id ? status : null;
        } catch { return null; }
      }
      throw new Error('Unknown Paige action.');

      /** Pictures go to the model only with the newest message you sent; earlier ones are marked as already seen. */
      function lastPicture(turns: Turn[]): Turn['picture'] {
        for (let i = turns.length - 1; i >= 0; i--) if (turns[i].role === 'user') return turns[i].picture;
        return undefined;
      }
      async function withPicture(turns: Turn[]) {
        const newest = lastPicture(turns);
        const data = newest ? await api.userStorage.readBinary(picturePath(newest), userId).then(toBase64).catch(() => null) : null;
        // What the model sees, like a picture: only with the newest message you sent.
        const lastUser = [...turns].reverse().find(t => t.role === 'user');
        const report = lastUser?.dryRun ? await api.userStorage.getJson<{ text?: string }>(`dryruns/${lastUser.dryRun.id}.json`, { fallback: {}, userId }).then(v => v.text ?? null).catch(() => null) : null;
        return turns.map(t => ({
          savedPiece: !!t.saved?.some(line => !/^(?:Added|Updated) notes:/i.test(line)),
          role: t.role, content: t.hold ? '[Reply not applied. Only the saved notebook is current.]' : t.role === 'assistant' && t.review && t.review !== 'brainstorm'
            ? '[Past review. Treat tests and proposed changes as hypothetical unless the player adopted them.]\n' + t.content
            : t.role === 'assistant' && t.saved?.length ? withoutSavedPieces(t.content, t.saved) : t.content,
          ...(t.picture ? { picture: t.picture === newest && data ? { data, mime: t.picture.mime } : 'seen' as const } : {}),
          ...(t.dryRun ? { dryRun: t === lastUser && report ? report : 'seen' as const } : {}),
        }));
      }

      /** Makes one of your pictures the card's picture, if you picked one. Returns a note if it didn't work. */
      async function setCardPicture(characterId: string, pictureId: unknown): Promise<string[]> {
        if (typeof pictureId !== 'string' || !pictureId) return [];
        const turn = session().turns.find(t => t.picture?.id === pictureId);
        try {
          if (!turn?.picture) throw new Error('gone');
          const bytes = await api.userStorage.readBinary(picturePath(turn.picture), userId);
          await api.characters.setAvatar(characterId, { data: bytes, mime_type: turn.picture.mime, filename: `paige.${pictureExt(turn.picture.mime)}` }, userId);
          return [];
        } catch { return ['The card’s picture couldn’t be set. Add it in Lumiverse if you like.']; }
      }

      /** New looks always; changed ones only when asked, since LumiCast makes a second profile rather than touch one you may have tweaked. */
      async function sendNewLooks(current: Session, cardName: string, withChanged: boolean, status = lookStatus(current.blocks, current.sentLooks)): Promise<CastStatus> {
        const { added, changed } = status;
        const names = [...added, ...(withChanged ? changed : [])];
        if (names.length) return await sendLooks(current, cardName, names);
        return { state: 'skipped', message: changed.length ? `No new looks, so nothing went to LumiCast. ${changed.join(', ')} changed; tick “Also re-send changed looks” if you want new profiles for them.` : 'No looks are new or changed, so nothing went to LumiCast.' };
      }

      /** Shares everyone's looks, then asks LumiCast to turn them into Lumi Studio characters. LumiCast does the rest in the background. */
      /** only: send just these names (Choose who to send lets you pick), so the ones already in Lumi Studio aren't copied. */
      async function sendLooks(current: Session, cardName: string, only?: string[]): Promise<CastStatus> {
        const wanted = only && new Set(only.map(n => n.trim().toLowerCase()));
        const looks = looksFrom(current.blocks).filter(l => !wanted || wanted.has(l.name.trim().toLowerCase()));
        if (wanted && !looks.length) return { state: 'skipped', message: 'Pick at least one person to send.' };
        if (!looks.length) return { state: 'skipped', message: 'No one in the notebook has a look section, so nothing went to LumiCast.' };
        const pool = (api as unknown as { rpcPool?: { sync?: (e: string, v: unknown, p?: { requires?: string[] }) => string; read?: (e: string) => Promise<unknown> } }).rpcPool;
        if (typeof pool?.sync !== 'function' || typeof pool.read !== 'function') return { state: 'failed', message: 'This Lumiverse version can\'t share data between extensions.' };
        // Which story each person belongs to, so Lumi Studio files them under the card (its Library groups faces by story).
        const cardId = current.card?.characterId ?? '';
        const story = { ...(cardId ? { cardId } : {}), cardName };
        pool.sync('cast', { version: 1, sessionId: current.id, sentAt: Date.now(), userId: userId ?? '', card: cardName, story, characters: looks.map(l => ({ ...l, story: { ...story, ...(l.role ? { role: l.role } : {}) } })) }, { requires: [] });
        try {
          const answer = record(await pool.read('lumicast.paige.start'));
          if (answer.ok !== true) return { state: 'failed', message: typeof answer.message === 'string' ? answer.message.slice(0, 300) : 'LumiCast didn\'t take them.' };
          // Remember what LumiCast got, so the same look isn't sent again and made into a second profile.
          current.sentLooks = { ...current.sentLooks, ...Object.fromEntries(looks.map(l => [l.name.toLowerCase(), lookHash(l)])) };
          await persist();
          return { state: 'started', message: `LumiCast is working on ${looks.length} ${looks.length === 1 ? 'look' : 'looks'}: ${looks.map(l => l.name).join(', ')}. They land in Lumi Studio as they finish.` };
        } catch (error) {
          const message = error instanceof Error ? error.message : '';
          if (/not registered|unknown endpoint|not found/i.test(message)) return { state: 'failed', message: 'LumiCast isn\'t installed, or it\'s too old to take characters from Paige. Install or update LumiCast, then press Choose who to send.' };
          return { state: 'failed', message: `LumiCast didn't take them: ${message.replace(/^.*?:\s*(?=[A-Z])/, '').slice(0, 240) || 'no reason given'}` };
        }
      }
      /**
       * The first-message perspective rule. With "match my preset", the preset is read by the model once and
       * remembered until the preset is changed; if it can't be read or doesn't say, third person limited is used.
       */
      async function perspectiveFor(force: boolean): Promise<string> {
        const current = state.settings!;
        if (current.perspective !== 'preset') return perspectiveRule(current.perspective, 'set in Paige’s settings');
        if (!api.permissions.has('presets')) return perspectiveRule(FALLBACK_POV, 'default, because Paige can’t read presets');
        let presetId = current.presetId;
        if (!presetId) presetId = (await api.connections.list(userId).catch(() => [])).find(c => c.is_default)?.preset_id ?? '';
        if (!presetId) return perspectiveRule(FALLBACK_POV, 'default, because no main chat preset is picked');
        const preset = await Promise.resolve().then(() => api.presets.get(presetId, userId)).catch(() => null);
        if (!preset) return perspectiveRule(FALLBACK_POV, 'default, because the main chat preset is gone');
        const seen = current.detected;
        if (force || !seen || seen.presetId !== preset.id || seen.presetUpdatedAt !== preset.updated_at) {
          const connection = current.connectionId ? await api.connections.get(current.connectionId, userId) : null;
          if (!connection) return perspectiveRule(FALLBACK_POV, 'default');
          const blocks = preset.prompt_order?.length ? preset.prompt_order : await api.presets.blocks.list(preset.id, userId).catch(() => []);
          const body = presetText(blocks);
          let found: { pov: Pov | null; quote: string } = { pov: null, quote: '' };
          if (body) {
            const request: GenerationRequestDTO & { provider: string; model: string } = {
              type: 'raw', connection_id: connection.id, provider: connection.provider, model: connection.model, userId,
              messages: [{ role: 'system', content: DETECT_SYSTEM }, { role: 'user', content: `Preset "${preset.name}":\n\n${body}` }],
              parameters: { max_tokens: 2000 }, reasoning: { source: 'off' },
            };
            try { const value = record(await api.generate.raw(request)); found = parseDetection(String(value.content ?? '')); }
            catch (error) { throw generationError(error, connection.provider, connection.model); }
          }
          current.detected = { presetId: preset.id, presetName: preset.name, presetUpdatedAt: preset.updated_at, ...found };
          await api.userStorage.setJson(SETTINGS, current, { userId });
        }
        const pov = current.detected!.pov;
        return pov ? perspectiveRule(pov, `matches the main chat preset "${preset.name}"`) : perspectiveRule(FALLBACK_POV, `default, because "${preset.name}" doesn't say`);
      }

      /** Short/Long pairs share a Lumiverse group; only the long half has override on. Other entries are left as they are. */
      function groupFields(e: EntryPlan) {
        return e.group ? { group_name: e.group, group_override: e.override === true, group_weight: 100 } : {};
      }
      /** The Max Activated Entries tip comes once, the first time Paige makes pairs. */
      async function pairTipOnce(notes: string[]): Promise<string[]> {
        if (!notes.includes(PAIR_NOTE)) return [...notes];
        if (state.settings!.pairTipShown) return notes.filter(n => n !== PAIR_NOTE);
        state.settings = { ...state.settings!, pairTipShown: true };
        await api.userStorage.setJson(SETTINGS, state.settings, { userId }).catch(() => {});
        return [...notes];
      }

      /** A card and its lorebooks as notebook pieces. */
      async function readCard(card: CardIn): Promise<{ blocks: Block[]; source: CardSource }> {
        const entries: EntryIn[] = [];
        for (const bookId of card.world_book_ids ?? []) {
          for (let offset = 0; offset < 5000; offset += 200) {
            const page = await api.world_books.entries.list(bookId, { offset, limit: 200, userId }).catch(() => null);
            if (!page) throw new Error('Paige couldn’t read the whole lorebook. Check its availability and try again.');
            for (const e of page.data) entries.push({ id: e.id, world_book_id: e.world_book_id, key: e.key ?? [], content: e.content ?? '', comment: e.comment ?? '', constant: !!e.constant, disabled: !!e.disabled, extensions: record(e.extensions), group_name: e.group_name ?? '' });
            if (page.data.length < 200) break;
          }
        }
        return cardToBlocks(card, entries);
      }

      /** The end of the chosen chat, read fresh each time so Paige sees the latest. */
      async function readRoleplay(current: Session): Promise<{ text: string; count: number; words: number; cleaned: number | null }> {
        const rp = current.roleplay;
        if (!rp?.on) return { text: '', count: 0, words: 0, cleaned: null };
        for (const permission of ['chats', 'chat_mutation']) if (!api.permissions.has(permission)) throw new Error(`Grant Paige the ${permission} permission in Extensions so she can read the roleplay, or switch Read the roleplay off. She only reads with it.`);
        let messages: { name: string; is_user: boolean; content: string; role?: string }[];
        try { messages = await api.chat.getMessages(rp.chatId); }
        catch { throw new Error('Paige couldn’t read that chat. Pick another one, or switch Read the roleplay off.'); }
        // The preset's own prompt cleanup takes trackers out, the same way the main chat does.
        const scripts = api.permissions.has('regex_scripts')
          ? await Promise.resolve().then(() => api.regex_scripts.getActive({ target: 'prompt', chatId: rp.chatId, characterId: current.source?.characterId, userId })).catch(() => null)
          : null;
        const cleaner = promptCleaner(scripts ?? []);
        const result = roleplayText(rp.chatName, messages.filter(m => m.role !== 'system').map(m => ({ name: m.name, isUser: m.is_user, content: cleaner.clean(m.content ?? '', m.is_user) })), REACH_BUDGET[rp.reach ?? 'recent']);
        return { ...result, words: result.text.split(/\s+/).length, cleaned: scripts ? cleaner.count : null };
      }

      /** Saves the notebook's changes back to the card it came from, or to a new copy of it. */
      async function saveFixes(current: Session, asCopy: boolean, copyName: string, looks: boolean, sendChanged: boolean): Promise<CardResult> {
        const source = current.source!;
        const plan = planFix(current.blocks, source, current.retheme?.applied);
        // Worked out now: after saving, the card is read in again and everything matches it.
        const lookNow = lookStatus(current.blocks, current.sentLooks);
        if (plan.persona && !api.permissions.has('personas')) throw new Error('Grant Paige the personas permission in Extensions to make your persona, or delete the persona from the notebook.');
        const original = await api.characters.get(source.characterId, userId);
        if (!original) throw new Error('That card isn’t in Lumiverse anymore. Tick “Save as a copy” to save the fixes as a new card.');
        if (current.retheme?.applied && source.signature) {
          const saved=await readCard(original as unknown as CardIn);
          if(saved.source.signature!==source.signature)throw new Error('The original changed in Lumi. Back up the notebook before bringing it in again.');
        }
        const mark = { sessionId: current.id, ...surpriseMark(current) };
        const notes = await pairTipOnce(plan.notes);
        const newEntry = (e: EntryPlan, i: number) =>
          ({ key: e.key, comment: e.comment, content: e.content, constant: e.constant, selective: false, disabled: e.disabled === true, case_sensitive: false, match_whole_words: true, order_value: 100 + i, ...groupFields(e), extensions: { paige: mark } });
        let target = original;
        if (!asCopy) {
          for (const u of plan.updates) {
            const before = await api.world_books.entries.get(u.entryId, userId).catch(() => null);
            if (!before) { notes.push(`The lorebook entry “${u.plan.comment}” was gone, so it was added again.`); plan.create.push(u.plan); continue; }
            await api.world_books.entries.update(u.entryId, { content: u.plan.content, key: u.plan.key, comment: u.plan.comment, ...(before.constant !== u.plan.constant ? { constant: u.plan.constant } : {}), ...groupFields(u.plan) }, userId);
          }
          for (const entryId of plan.disable) await api.world_books.entries.update(entryId, { disabled: true }, userId).catch(() => {});
          let bookIds = [...original.world_book_ids];
          if (plan.create.length) {
            let bookId = source.paigeBookId && bookIds.includes(source.paigeBookId) ? source.paigeBookId : '';
            if (!bookId) { bookId = (await api.world_books.create({ name: `${original.name} · Paige`.slice(0, 100), description: 'Pieces added with Paige.', metadata: { paige: mark } }, userId)).id; bookIds = [...bookIds, bookId]; }
            for (const [i, e] of plan.create.entries()) await api.world_books.entries.create(bookId, newEntry(e, i), userId);
          }
          target = await api.characters.update(original.id, { ...plan.patch, ...(bookIds.length !== original.world_book_ids.length ? { world_book_ids: bookIds } : {}) }, userId);
        } else {
          // The copy gets its own lorebook with every entry the card had (fixed ones fixed, switched-off ones left out), so the original stays exactly as it was.
          const name = copyName.trim() || `${original.name} (fixed)`;
          const book = await api.world_books.create({ name: `${name} · Paige`.slice(0, 100), description: `A copy of ${original.name}'s lorebook, with Paige's fixes.`, metadata: { paige: mark } }, userId);
          const fixes = new Map(plan.updates.map(u => [u.entryId, u.plan])), gone = new Set(plan.disable);
          let order = 0;
          for (const bookId of original.world_book_ids) {
            for (let offset = 0; offset < 5000; offset += 200) {
              const page = await api.world_books.entries.list(bookId, { offset, limit: 200, userId }).catch(() => null);
              if (!page) throw new Error('Paige couldn’t read the whole lorebook. Check its availability and try again.');
              for (const e of page.data) {
                if (gone.has(e.id)) continue;
                const { id: _id, world_book_id: _book, uid: _uid, created_at: _c, updated_at: _u, vectorized: _v, ...rest } = e;
                const fix = fixes.get(e.id);
                await api.world_books.entries.create(book.id, { ...rest, ...(fix ? { content: fix.content, key: fix.key, comment: fix.comment, constant: fix.constant, ...groupFields(fix) } : {}), order_value: rest.order_value ?? order++ } as never, userId);
              }
              if (page.data.length < 200) break;
            }
          }
          for (const [i, e] of plan.create.entries()) await api.world_books.entries.create(book.id, newEntry(e, 1000 + i), userId);
          const { id: _id, image_id: _img, created_at: _c, updated_at: _u, world_book_ids: _b, extensions, ...fields } = original;
          target = await api.characters.create({ ...fields, ...plan.patch, name, world_book_ids: [book.id], extensions: { ...(extensions ?? {}), paige: mark } }, userId);
          if (original.image_id && !input.pictureId) notes.push('The copy has no picture yet. Add one in Lumiverse if you like.');
        }
        notes.push(...await setCardPicture(target.id, input.pictureId));
        let personaId = current.card?.personaId, personaName = '';
        if (plan.persona) {
          const existing = personaId ? await api.personas.get(personaId, userId).catch(() => null) : null;
          const persona = existing ? await api.personas.update(existing.id, plan.persona, userId) : await api.personas.create({ ...plan.persona, metadata: { paige: mark } }, userId);
          personaId = persona.id; personaName = persona.name;
        }
        // The notebook now matches the saved card, so the next changes are measured from here.
        const fresh = await api.characters.get(target.id, userId);
        if (fresh) {
          const keep = current.blocks.filter(b => b.type === 'Notes' || b.type === 'Persona' || (b.type === 'First message' && b.keep === false));
          const again = await readCard(fresh as unknown as CardIn);
          delete current.undo;
          const covered = current.blocks.filter(b => b.covered && b.type !== 'Notes');
          current.blocks = [...again.blocks, ...keep];
          for (const b of again.blocks) if (covered.some(c => c.type === b.type && (['First message', 'Scenario', 'Narrator'].includes(b.type) || c.name.toLowerCase() === b.name.toLowerCase()))) b.covered = true;
          // Reading the card in again isn't a change, so a finished check still stands.
          if (current.build?.checkedAt) current.build.checkedAt = Date.now();
          current.source = again.source;
          delete current.retheme;
        }
        if (asCopy && current.roleplay) current.roleplay.on = false;
        current.card = { characterId: target.id, worldBookId: current.source?.paigeBookId ?? '', personaId, name: target.name, savedAt: Date.now() };
        await persist(); broadcast();
        // Only people whose look changed, or who are new, go to LumiCast; everyone else is already in Lumi Studio.
        let cast: CastStatus | null = null;
        if (looks) cast = await sendNewLooks(current, target.name, sendChanged, lookNow);
        return { copy: asCopy, changes: plan.summary, updated: !asCopy, name: target.name, entries: plan.updates.length + plan.create.length, greetings: plan.patch.first_mes !== undefined ? (plan.patch.first_mes ? 1 : 0) + (plan.patch.alternate_greetings?.length ?? 0) : 0, personaName, personaNote: '', notes, cast, session: current };
      }
    })().then(result => reply(result)).catch(error => {
      if (error instanceof Error && error.name === 'AbortError') return reply(undefined, 'Stopped.');
      // Provider errors can carry URLs or keys; only Paige's own messages go to the panel.
      const message = error instanceof Error ? error.message : '';
      const trusted = error instanceof ModelRequestError || /^(Grant Paige|Pick |Paige|That |There |The |This |Type |A piece|Invalid |Unknown Paige|Bring a card)/.test(message);
      reply(undefined, trusted ? message : 'Something went wrong. Your session is saved; try again.');
    });
  });
  return () => { closed = true; off(); for (const s of users.values()) s.job?.abort(); users.clear(); };
}

declare const spindle: SpindleAPI;
if (typeof spindle !== 'undefined') setupBackend(spindle);
