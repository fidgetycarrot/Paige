import type { SpindleFrontendContext } from 'lumiverse-spindle-types';
import { record, type Settings, type Snapshot } from './contracts';

export interface PlayContext {
  activeId?: string;
  source?: string;
  binding?: unknown;
  unavailable?: boolean;
}

// Lumi's Configure Prompt Variables uses this same read-only profile lookup.
// Spindle exposes preset metadata but does not expose preset profile bindings.
// Only the ID of the open chat is needed. Never fetch its messages or actors.
export async function playContext(ctx: SpindleFrontendContext, snapshot: Snapshot, settings: Settings, signal?: AbortSignal): Promise<PlayContext> {
  if (!snapshot.permissions.presets || settings.playMode === 'quick') return {};
  const read = (key: string) => { try { return ctx.state?.get(key); } catch { return undefined; } };
  const id = (v: unknown) => typeof v === 'string' && v.length <= 100 ? v : '';
  const activeId = id(read('loom.activePresetId'));
  const result: PlayContext = { activeId };
  const preset = settings.playMode === 'active' || (!settings.playMode && !settings.presetId)
    ? activeId || snapshot.defaultPreset?.id : settings.presetId || snapshot.defaultPreset?.id;
  if (!preset) return result;
  const persona = snapshot.permissions.personas && id(read('persona.activeId'));
  const activeConnection = id(record(read('connections.active')).activeProfileId);
  const connection = settings.storyConnectionId || activeConnection || settings.connectionId;
  const abort = new AbortController();
  const cancel = () => abort.abort();
  signal?.addEventListener('abort', cancel);
  const timer = setTimeout(cancel, 5000);
  async function get(path: string, optional = false) {
    const response = await fetch('/api/v1/preset-profiles/' + path, {
      mode: 'same-origin', credentials: 'same-origin', redirect: 'error', cache: 'no-store',
      headers: { Accept: 'application/json' }, signal: abort.signal,
    });
    if (optional && response.status === 404) return null;
    if (!response.ok) throw new Error();
    return record(await response.json());
  }
  try {
    const chat = snapshot.permissions.chats && ctx.getActiveChat?.().chatId;
    const params = new URLSearchParams({ preset_id: preset });
    if (chat) {
      // Match the connection used by Configure Prompt Variables, even if
      // the trial itself will be sent to a different model.
      if (activeConnection || connection) params.set('connection_id', activeConnection || connection);
      if (persona) params.set('persona_id', persona);
      const resolved = await get('resolve/' + encodeURIComponent(chat) + '?' + params);
      if (!resolved?.source) throw new Error();
      result.source = String(resolved.source);
      if (record(resolved.binding).preset_id === preset) result.binding = resolved.binding;
      return result;
    }
    let linked = false;
    for (const [source, path] of [
      ['persona', persona && 'persona/' + encodeURIComponent(persona)],
      ['connection', connection && 'connection/' + encodeURIComponent(connection)],
      ['defaults', 'defaults?' + params],
    ] as const) {
      if (!path || (linked && source !== 'defaults')) continue;
      const binding = await get(path, true);
      if (binding?.preset_id !== preset) continue;
      if (binding.linked_to_defaults && source !== 'defaults') { linked = true; continue; }
      return { ...result, source, binding };
    }
    return { ...result, source: 'none' };
  } catch {
    return { ...result, unavailable: true };
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', cancel);
  }
}
