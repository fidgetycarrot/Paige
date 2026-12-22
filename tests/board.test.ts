import { describe, expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import { parseBlocks, upsertBlocks } from '../src/blocks';
import { boardSummaryText, buildBoardGraph, extractSignature, extractSwatches, parseDrive, parseNoteMap, parseThreads } from '../src/board';
import { setupBackend } from '../src/backend';
import { setup } from '../src/frontend';
import { buildMessages, fixGreeting, sheetText } from '../src/prompt';

describe('board parsers and graph', () => {
  const sample = parseBlocks(`
\`\`\`
Main character
Name: Jory Kett
## Identity
Occupation: harbor pilot
Aliases: JK
## Appearance & vibe
Hair: black, shaved sides
Eyes: grey
Skin & marks: pale hook scar along his right jaw
Usual outfit: navy oilskin coat
## Look
A tall harbor pilot with black hair, grey eyes, and a pale hook scar along his right jaw, in a navy oilskin coat.
## Drive
- Wants: Get {{user}} to stamp his manifest before Friday.
- Because: Without it the Guild seizes his boat.
- But: {{user}} reports to the Guild auditor.
- Moves: Bargains first, then offers the wreck coordinates.
- Won't give up, even for {{user}}: His boat's helm.
\`\`\`

\`\`\`
Side character
Name: Mara Venn
## Identity
Role: salvage broker
Aliases: Red
## Appearance
Hair: copper bob
Eyes: green
Usual outfit: burgundy vest
## Look
A sharp-eyed salvage broker with a copper bob and green eyes.
## What they want from {{user}}
Wants {{user}} to divert the manifest to her shed.
\`\`\`

\`\`\`
Persona
Name: Wes Calder
## Identity
Full name: Wes Calder
Role: harbor clerk
## Appearance
Hair: brown
Eyes: hazel
\`\`\`

\`\`\`
Scenario
## Setting
Location: Port Hesk
## Threads in motion
- **The Friday Seizure**: Valeria posts the audit notice -> Clerks lock the fuel cisterns -> Armed cutters board at dawn
- **The Unlisted Crate**: Watchman spots cargo under the tarp. Mara offers cash sight unseen. Crews collide at midnight.
\`\`\`

\`\`\`
Notes
Name: How they fit
- **Inquisitor Valeria**: wants {{user}} to condemn Pier Nine before the spring tide.
## Connections
Jory Kett -> You : needs a clean clearance stamp [want]
Mara Venn -> You : wants the impounded manifest [want]
Jory Kett <-> Mara Venn : fighting over Pier Nine [clash]
Inquisitor Valeria ?-> Jory Kett : hiding what sank in Hesk Narrows [secret]
Mara Venn -- You : trades dockside rumors [ally]
\`\`\`
`);
  const blocks = upsertBlocks([], sample, 1).sheet;

  test('extracts Look color swatches and signature marks', () => {
    const jory = blocks.find(b => b.name === 'Jory Kett')!;
    expect(extractSwatches(jory.body)).toEqual([
      { part: 'Hair', name: 'black', hex: '#1f2028' },
      { part: 'Eyes', name: 'grey', hex: '#8e93a4' },
      { part: 'Outfit', name: 'navy', hex: '#2c4675' },
    ]);
    expect(extractSignature(jory.body)).toContain('scar');
  });

  test('parses structured Drive stakes', () => {
    const jory = blocks.find(b => b.name === 'Jory Kett')!;
    const drive = parseDrive(jory.body);
    expect(drive).toEqual({
      wants: 'Get {{user}} to stamp his manifest before Friday.',
      because: 'Without it the Guild seizes his boat.',
      but: '{{user}} reports to the Guild auditor.',
      moves: 'Bargains first, then offers the wreck coordinates.',
      wontGiveUp: "His boat's helm.",
    });
  });

  test('parses Threads in motion from both arrow steps and sentences', () => {
    const threads = parseThreads(blocks);
    expect(threads).toHaveLength(2);
    expect(threads[0].title).toBe('The Friday Seizure');
    expect(threads[0].steps).toEqual([
      'Valeria posts the audit notice',
      'Clerks lock the fuel cisterns',
      'Armed cutters board at dawn',
    ]);
    expect(threads[1].title).toBe('The Unlisted Crate');
    expect(threads[1].steps.length).toBeGreaterThanOrEqual(3);
  });

  test('builds cast web with Persona at center, sketched characters from How they fit, and typed edges', () => {
    const graph = buildBoardGraph(blocks);
    expect(graph.hasExplicitMap).toBe(true);
    const you = graph.nodes.find(n => n.id === 'you')!;
    expect(you.label).toBe('Wes Calder (You)');
    // Inquisitor Valeria only exists in How they fit so far, so she shows up as a sketched node!
    const valeria = graph.nodes.find(n => n.label === 'Inquisitor Valeria')!;
    expect(valeria).toBeDefined();
    expect(valeria.planned).toBe(true);
    expect(graph.edges.map(e => e.kind)).toEqual(['want', 'want', 'clash', 'secret', 'ally']);
  });

  test('synthesizes board ties automatically for brought-back cards without How they fit', () => {
    const withoutNotes = blocks.filter(b => b.type !== 'Notes');
    const graph = buildBoardGraph(withoutNotes);
    expect(graph.hasExplicitMap).toBe(false);
    expect(graph.nodes.map(n => n.id)).toContain('you');
    expect(graph.edges.some(e => e.from === 'jory kett' && e.to === 'you')).toBe(true);
    expect(graph.edges.some(e => e.from === 'mara venn' && e.to === 'you')).toBe(true);
  });

  test('Cast map code fence becomes a Notes block that never leaks onto the card', () => {
    const parsed = parseBlocks('```Cast map\nJory -> You : stamp [want]\n```');
    expect(parsed).toEqual([{ type: 'Notes', name: 'Cast map', body: 'Jory -> You : stamp [want]' }]);
    expect(parseNoteMap(parsed[0].body).edges).toHaveLength(1);
  });

  test('Paige sees a live snapshot of the desk, sketches, connections, and threads in her prompt', () => {
    const summary = boardSummaryText(blocks);
    expect(summary).toContain('Author desk. Story sheet: Wes Calder (You)');
    expect(summary).toContain('[lead] Jory Kett');
    expect(summary).not.toContain('gold');
    expect(summary).toContain('[Sketch, no dossier yet] Inquisitor Valeria');
    expect(summary).toContain('[clash]');
    expect(summary).toContain('[secret]');
    expect(summary).toContain('Story threads folder: The Friday Seizure');

    const msgs = buildMessages({ mode: 'full', blocks, turns: [{ role: 'user', content: 'how does the board look?' }] });
    const all = msgs.map(m => typeof m.content === 'string' ? m.content : m.content.map(p => 'text' in p ? p.text : '').join('\n')).join('\n');
    expect(all).toContain('### Your Story Board and dossiers');
    expect(all).toContain('### On your Story Board right now');
    expect(all).toContain('Full board');
    expect(all).toContain('Board tab opens Paige’s desk');
    expect(all).toContain('optional Relationship map');
    expect(all).toContain('Unknown people stay face down');
    expect(fixGreeting('Harbor', 5)).not.toMatch(/wires|strings|gold center/);
    expect(fixGreeting('Harbor', 5)).toContain('index cards on her desk');
  });

  test('the desk snapshot omits private plans, cast, and threads even after a partial reveal', () => {
    const sheet = sheetText(blocks, false, false, true);
    expect(sheet).toContain('Jory Kett'); // Paige can still edit her private material.
    expect(sheet).toContain(boardSummaryText(blocks, true));
    for (const summary of [
      boardSummaryText(blocks, true),
      boardSummaryText(blocks.map((b,i) => ({ ...b, covered: i === 0 }))),
    ]) {
      expect(summary).toContain('Waiting for Day one');
      expect(summary).toContain('Wes Calder');
      expect(summary).not.toMatch(/Jory|Valeria|Friday Seizure/);
    }
  });
});

describe('Board & Dossier DOM UI', () => {
  test('renders dedicated Board tab, SVG web, Threads tracks, Weight meter, and keeps diagrams out of Chat', async () => {
    const win = new Window({ width: 1024, height: 768 });
    const prevDoc = globalThis.document, prevWin = globalThis.window, prevSvg = (globalThis as Record<string, unknown>).SVGElement, prevCss = globalThis.CSS, prevRaf = globalThis.requestAnimationFrame;
    Object.assign(globalThis, {
      window: win,
      document: win.document,
      HTMLElement: win.HTMLElement,
      SVGElement: win.SVGElement,
      localStorage: win.localStorage,
      getComputedStyle: win.getComputedStyle.bind(win),
      requestAnimationFrame: (cb: FrameRequestCallback) => setTimeout(() => cb(0), 0),
      CSS: { escape: (s: string) => s.replace(/[^a-zA-Z0-9_-]/g, '\\$&') },
    });

    try {
      const store = new Map<string, unknown>();
      store.set('settings.json', { connectionId: 'c1', thinking: 'off' });
      const blocks = upsertBlocks([], parseBlocks(`
\`\`\`
Main character
Name: Jory Kett
## Identity
Occupation: harbor pilot
## Appearance & vibe
Hair: black
Eyes: grey
Usual outfit: navy coat
## Look
A tall harbor pilot with black hair and grey eyes.
## Drive
- Wants: Get {{user}} to sign the manifest.
- Because: Saves his boat.
- But: {{user}} works for the Guild.
- Moves: Bargains dockside.
- Won't give up, even for {{user}}: His helm.
\`\`\`
\`\`\`
Scenario
## Setting
Location: Port Hesk
## Threads in motion
- **Audit**: Notice posted -> Cutters board
\`\`\`
\`\`\`
Notes
Name: How they fit
## Connections
Jory Kett -> You : sign the manifest [want]
\`\`\`
`), 1).sheet;
      store.set('session.json', {
        version: 1, id: 's1', mode: 'full', startedAt: 1, blocks,
        turns: [
          { role: 'user', content: 'Start', at: 1 },
          { role: 'assistant', content: 'Ready.', at: 1 },
          { role: 'user', content: 'Add the lead', at: 1 },
          { role: 'assistant', content: 'Added.', at: 1, usage: { in: 82, out: 35 } },
          { role: 'user', content: 'Build the map', at: 2 },
          { role: 'assistant', content: 'Mapped it.\n\n```\nNotes\nName: How they fit\nJory Kett -> You : sign [want]\n```', at: 2 }],
      });

      let listener: (m: unknown, u?: string, s?: string) => void = () => {};
      const handlers: ((m: unknown) => void)[] = [];
      let injectedCss = '';
      setupBackend({
        permissions: { has: () => true },
        onFrontendMessage: (fn: typeof listener) => { listener = fn; return () => {}; },
        sendToFrontend: (m: unknown) => { setTimeout(() => handlers.forEach(h => h(structuredClone(m))), 0); },
        userStorage: {
          getJson: async (p: string, o: { fallback: unknown }) => store.has(p) ? structuredClone(store.get(p)) : o.fallback,
          setJson: async (p: string, v: unknown) => { store.set(p, structuredClone(v)); },
          writeBinary: async () => {}, readBinary: async () => new Uint8Array(),
        },
        presets: { list: async () => ({ data: [], total: 0 }), get: async () => null, blocks: { list: async () => [] } },
        connections: { list: async () => [{ id: 'c1', name: 'Fast', provider: 'openrouter', model: 'deepseek', is_default: true }], get: async () => ({ id: 'c1', name: 'Fast', provider: 'openrouter', model: 'deepseek' }) },
        generate: { raw: async () => ({ content: '{}' }), rawStream: async function* () { yield { type: 'done', content: 'ok', finish_reason: 'stop' }; } },
        characters: { list: async () => ({ data: [], total: 0 }), get: async () => null, create: async () => ({ id: 'c' }), update: async () => ({ id: 'c' }) },
        world_books: { get: async () => null, create: async () => ({ id: 'b' }), entries: { list: async () => ({ data: [], total: 0 }), create: async () => ({}), get: async () => ({}), update: async () => ({}) } },
        chats: { list: async () => ({ data: [], total: 0 }), get: async () => null },
        chat: { getMessages: async () => [] },
        personas: { get: async () => null, create: async () => ({ id: 'p' }) },
      } as never);

      const rawRoot = win.document.createElement('div');
      win.document.body.append(rawRoot);
      const root = rawRoot as unknown as HTMLElement;
      const cleanup = setup({
        sendToBackend: (m: unknown) => { setTimeout(() => listener(structuredClone(m), 'u1', 's1'), 0); },
        onBackendMessage: (h: (m: unknown) => void) => { handlers.push(h); return () => {}; },
        ui: {
          registerDrawerTab: () => ({ root, destroy() {} }),
          showModal: () => {
            const mRoot = win.document.createElement('div');
            win.document.body.append(mRoot);
            return { root: mRoot as unknown as HTMLElement, dismiss() { mRoot.remove(); }, onDismiss: () => () => {} };
          },
        },
        dom: { addStyle: (css: string) => { injectedCss = css; return () => {}; } },
      } as never);

      await new Promise(r => setTimeout(r, 40));

      // Desk lettering is bundled. No remote font downloads or old global font.
      expect(injectedCss).not.toContain('Paige Marker');
      expect(injectedCss).toContain('data:font/woff;base64');
      expect(injectedCss).not.toMatch(/url\(['"]?https?:/);

      // 2. Four tabs exist: Chat, Board, Notebook, Settings
      const tabs = [...root.querySelectorAll('[role="tab"]')].map(t => t.textContent?.trim());
      expect(tabs).toEqual(['Chat', 'Board', 'Notebook (2)', 'Settings']);

      const noteTab = root.querySelectorAll<HTMLButtonElement>('.pg-notebook-switch button')[1];
      expect(noteTab.textContent).toBe('Paige’s notes (1)');
      expect(root.querySelector('.pg-card-page .pg-group')?.textContent).not.toContain('How they fit');
      expect(root.querySelector('.pg-private .pg-group')?.textContent).toContain('How they fit');
      noteTab.click();
      expect(root.querySelector<HTMLElement>('.pg-card-page')!.hidden).toBe(true);
      expect(root.querySelector<HTMLElement>('.pg-private')!.hidden).toBe(false);

      // Preserve reported counts, show missing counts only for the latest reply.
      expect([...root.querySelectorAll('.pg-log .pg-usage')].map(el => el.textContent))
        .toEqual(['Tokens: 82 in · 35 out', 'Token counts unavailable']);

      // 3. Chat stream shows a compact Board pill instead of an inline SVG diagram
      expect(root.querySelector('.pg-log svg.pg-board-svg')).toBeNull();
      const pillBtn = root.querySelector<HTMLButtonElement>('.pg-board-pill button')!;
      expect(pillBtn.textContent).toContain('View Board');
      pillBtn.click();

      // 4. Board view is now visible and renders SVG pins, edges, Threads track, and Weight meter
      const boardView = root.querySelector<HTMLElement>('#pg-board-view')!;
      expect(boardView.hidden).toBe(false);
      const click = (selector: string) => boardView.querySelector<HTMLButtonElement>(selector)!.click();
      const stage = boardView.querySelector<HTMLElement>('#pgd-stage')!;
      expect(boardView.querySelector('.personname')?.textContent).toBe('Jory Kett');
      expect(boardView.querySelector('.note')?.textContent).toContain('sign the manifest');
      click('.index');
      expect(stage.textContent).toContain('Connections');
      click('.close');
      click('#pgd-file');
      expect(stage.textContent).toContain('Cutters board');
      click('.close');
      click('#pgd-surprise');
      expect(boardView.textContent).not.toMatch(/Jory|Audit|manifest/);
      click('#pgd-author');
      click('.navs .choice:last-child');
      click('.desk-map');
      expect(boardView.querySelectorAll('.pg-node-pin').length).toBe(2); // You + Jory Kett
      expect(boardView.querySelectorAll('.pg-edge-group').length).toBe(1);
      expect(boardView.querySelector('.pg-track-title')?.textContent).toBe('Audit');
      expect(boardView.querySelector('.pg-meter-bar')).not.toBeNull();

      // 5. Clicking Jory's node opens the inspector and can jump to his Dossier in Notebook
      const joryPin = boardView.querySelector<SVGGElement>('.pg-node-pin[data-id="jory kett"]')!;
      joryPin.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Enter' }) as unknown as Event);
      const inspector = boardView.querySelector<HTMLElement>('.pg-inspector')!;
      expect(inspector.hidden).toBe(false);
      expect(inspector.textContent).toContain('Jory Kett');
      const jump = [...inspector.querySelectorAll('button')].find(b => b.textContent?.includes('Open dossier'))!;
      jump.click();
      await new Promise(r => setTimeout(r, 20));

      const sheetView = root.querySelector<HTMLElement>('#pg-sheet-view')!;
      expect(sheetView.hidden).toBe(false);
      expect(sheetView.querySelector<HTMLElement>('.pg-card-page')!.hidden).toBe(false);
      expect(sheetView.querySelector('.pg-drive-card')?.textContent).toContain('ENGINE & DRIVE');
      expect(sheetView.querySelector('.pg-app-spec summary')?.textContent).toContain('Full picture spec');

      // 6. Full board button expands into War-Room mode, and Escape steps back to Side by side first
      const appEl = win.document.querySelector('.pg-app') as unknown as HTMLElement;
      const boardTab = [...appEl.querySelectorAll<HTMLButtonElement>('[role="tab"]')].find(b => b.textContent?.startsWith('Board'))!;
      boardTab.click();
      const expandBtn = appEl.querySelector<HTMLButtonElement>('.pg-board-expand')!;
      expect(expandBtn.textContent).toContain('Full board');
      expandBtn.click();
      expect(appEl.classList.contains('pg-full')).toBe(true);
      expect(appEl.classList.contains('pg-board-max')).toBe(true);
      expect(appEl.querySelector('.pg-board-expand')?.textContent).toContain('Split view');

      win.document.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Escape' }));
      expect(appEl.classList.contains('pg-full')).toBe(true);
      expect(appEl.classList.contains('pg-split')).toBe(true);
      expect(appEl.classList.contains('pg-board-max')).toBe(false);

      // Reuse a mounted, expanded author map. A mode switch and a layout
      // change must both destroy old content, including the inspector.
      const protect = (mode: string) => handlers.forEach(h => h({
        type: 'paige:session', busy: false, session: {
          ...(store.get('session.json') as object), mode,
          blocks: [...blocks.map(b => ({ ...b, covered: mode !== 'surprise' && b.type !== 'Notes' })),
            { id: 'day', type: 'Notes', name: 'Day one', body: 'Name: Day one\nJory Kett is a friend.', updatedAt: 1 },
            { id: 'm', type: 'Side character', name: 'Secret Mara', body: 'Name: Secret Mara\n## Identity\nOccupation: PrivateRole', covered: mode !== 'surprise', updatedAt: 1 }],
        },
      }));
      for (const mode of ['full', 'surprise']) {
        protect(mode);
        expect(appEl.querySelector('input[placeholder="Name the card"]')).not.toBeNull();
        for (let i = 0; i < 2; i++) {
          click('.pg-board-expand');
          expect(boardView.outerHTML).not.toMatch(/Audit|manifest|Secret Mara|PrivateRole|Cutters board|harbor pilot/);
          expect(boardView.querySelector('.pg-board-svg')).toBeNull();
          expect(boardView.querySelector<HTMLElement>('.desk-map')!.hidden).toBe(true);
          expect(boardView.querySelector<HTMLElement>('#pgd-author')!.hidden).toBe(true);
          expect(boardView.querySelector('.personname')?.textContent).toBe('Jory Kett');
          click('.index');
          expect(stage.textContent).toContain('Jory Kett is a friend');
          expect(stage.textContent).not.toContain('Open dossier');
          click('.close');
          click('.cover');
          expect(boardView.textContent).not.toContain('Secret Mara');
          click('.navs .choice:last-child');
          expect(stage.textContent).toContain('Secret Mara');
          click('.close');
          expect(boardView.textContent).not.toContain('Secret Mara');
        }
      }
      cleanup();
    } finally {
      Object.assign(globalThis, { document: prevDoc, window: prevWin, SVGElement: prevSvg, CSS: prevCss, requestAnimationFrame: prevRaf });
    }
  });
});
