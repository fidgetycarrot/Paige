import type { Block, Mode } from './blocks';
import type { CardSource } from './fix';
import type { Pov, PovSetting } from './perspective';

export type Thinking = 'light' | 'off' | 'inherit';
export const THINKING: Thinking[] = ['light', 'off', 'inherit'];
export interface Settings {
  connectionId: string; thinking: Thinking;
  /** How first messages are written; 'preset' reads it from the main chat preset. */
  perspective: PovSetting;
  /** The main chat preset; empty means the one on the default connection. */
  presetId: string;
  playMode?: 'active' | 'preset' | 'quick';
  storyConnectionId?: string;
  /** What Paige last read from that preset, so it's only read again when the preset changes. */
  detected?: { presetId: string; presetName: string; presetUpdatedAt: number; pov: Pov | null; quote: string };
  /** What Paige knows about the user's tastes. They wrote it or approved every line. */
  aboutMe: string;
  /** Set once Paige has told the user about Max Activated Entries for Short/Long pairs. */
  pairTipShown?: boolean;
}
/** Room in the about-me note, so it stays a short list of tastes. */
export const ABOUT_MAX = 4000;

export interface Turn {
  /** Proposals stay outside the notebook and out of subsequent authoring context. */
  hold?: 'pending' | 'declined' | 'discarded';
  holdKey?: string;
  playLabel?: string;
  moments?: import('./moments').Moment[];
  sequence?: import('./evaluation').Sequence;
  expectation?: string;
  testReport?: string;
  /** The player pressed Build the rest here. */
  build?: boolean;
  incomplete?: boolean;
  targetId?: string;
  targetUpdatedAt?: number;
  review?: import('./review').Review;
  role: 'user' | 'assistant'; content: string; at: number; /** What this reply put on the Sheet, for the little note under it. */ saved?: string[];
  /** Tokens this reply cost, as the provider reported them: in (of which cached, when it says) and out. */
  usage?: { in: number; out: number; cached?: number };
  /** Set when the reply ended before Paige finished: hit the length limit, was stopped, or broke off inside a piece. */
  cut?: { why: 'length' | 'stopped' | 'timeout' | 'unfinished'; finish: string; lost?: string };
  /** Lines Paige suggested adding to the about-me note, and what the user chose. */
  remember?: { text: string; state: 'open' | 'added' | 'skipped' }[];
  /** A picture sent with this message. The model sees it once, with this message; it's kept in Paige's storage. */
  picture?: { id: string; mime: PictureMime };
  /** What the main model sees for the roleplay chat (a dry run), sent with this message. Paige reads it once; it's kept in her storage. */
  dryRun?: { id: string; tokens: number; chatName: string };
}
export type PictureMime = 'image/jpeg' | 'image/png' | 'image/webp';
export const PICTURE_MIMES: PictureMime[] = ['image/jpeg', 'image/png', 'image/webp'];
/** Pictures are shrunk in the panel first; this only stops anything huge. */
export const PICTURE_MAX_BYTES = 3_000_000;
export interface SavedCard { characterId: string; worldBookId: string; personaId?: string; name: string; savedAt: number }
export interface Session {
  /** Only the player sets this. An empty string enables protection without a custom brief. */
  adultPremise?: string;
  version: 1; id: string; mode: Mode; startedAt: number; turns: Turn[]; blocks: Block[];
  /** The Sheet as it was before Paige's last reply, so Retry can take that reply back cleanly. */
  undo?: Block[];
  card?: SavedCard;
  /** Set when the notebook is a card brought back to Paige for fixes. */
  source?: CardSource;
  retheme?: import('./editorial').Retheme;
  /** Where a Surprise me build stands. */
  build?: import('./surprise').BuildState;
  /** Let Paige read the end of one of that card's chats with every message. Off unless switched on. */
  roleplay?: { on: boolean; chatId: string; chatName: string; reach?: Reach };
  /** Fingerprint of each look Paige last sent to LumiCast, by lowercase name, so only new or changed looks go again. */
  sentLooks?: Record<string, string>;
}
/** How far back Paige reads the roleplay, in characters of story (trackers taken out first). */
export type Reach = 'recent' | 'more' | 'lots' | 'all';
export const REACHES: Reach[] = ['recent', 'more', 'lots', 'all'];
export const REACH_BUDGET: Record<Reach, number> = { recent: 24_000, more: 70_000, lots: 170_000, all: 1_000_000 };
export const REACH_NAMES: Record<Reach, string> = { recent: 'Recent', more: 'More', lots: 'A lot', all: 'Whole chat' };
export interface CardListItem { id: string; name: string; updatedAt: number; paige: boolean }
export interface ChatListItem { id: string; name: string; updatedAt: number }
export interface Snapshot {
  settings: Settings; session: Session; busy: boolean;
  connections: { id: string; name: string; provider: string; model: string }[];
  permissions: Record<'generation' | 'characters' | 'world_books' | 'personas' | 'chats' | 'chat_mutation' | 'presets', boolean>;
  presets: { id: string; name: string }[];
  /** The preset on the default connection, if any. */
  defaultPreset: { id: string; name: string } | null;
}
export interface CastStatus { state: 'started' | 'skipped' | 'failed'; message: string }
export interface CardResult { copy?: boolean; changes?: string[]; updated: boolean; name: string; entries: number; greetings: number; personaName: string; personaNote: string; notes: string[]; cast: CastStatus | null; session: Session }
/** What LumiCast publishes at lumicast.paige.status while it works through Paige's looks. */
export interface LumiCastStatus { sessionId: string; done: number; total: number; running: boolean; current?: string; stage?: string; names?: string[]; startedAt?: number; updatedAt?: number; error?: string; finished: { name: string; ok: boolean; message: string }[] }

export const record = (v: unknown): Record<string, unknown> => v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : {};
export function text(v: unknown, label: string, max: number): string {
  if (typeof v !== 'string' || v.length > max || /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(v)) throw new Error(`Invalid ${label}.`);
  return v.trim();
}
