// Runs the real panel and the real backend in one browser page against a pretend Lumiverse, for live previewing.
import { setupBackend } from '../src/backend';
import { parseBlocks, upsertBlocks } from '../src/blocks';
import { setup } from '../src/frontend';

const initialBlocks = upsertBlocks([], parseBlocks(`
\`\`\`
Main character
Name: Jory Kett
## Identity
Full name: Jory Kett
Aliases: JK, the Pilot
Age: 38
Race: human
Occupation: disgraced harbor pilot
Goal: Clear the Tide Debt before Friday.
## Appearance & vibe
Age & height: late thirties, 6'2"
Body type: lean, rope-muscled
Skin & marks: salt-weathered tan; pale gaff hook scar across the right jawline
Hair: black, shaved close at the sides, salt-stiff top
Eyes: grey, hooded
Usual outfit: navy oilskin coat, faded wool sweater, dark trousers
## Look
A tall, salt-weathered harbor pilot in his late thirties with shaved-side black hair, hooded grey eyes, and a pale hook scar along his right jaw, wearing a navy oilskin coat.
## Drive
- Wants: Get {{user}} to stamp a clean clearance manifest before the Friday audit.
- Because: Without a stamped run through the Hesk Narrows, the Harbor Guild seizes his cutter—the last thing he owns.
- But: {{user}} answers to the Guild ledger office, and Jory refuses to name who hired him for the midnight cargo.
- Moves: Starts with dry dockside bargains and a cut of the freight; if refused, offers to pilot {{user}} out to the wreck the Guild buried; if cornered, threatens to sail unlighted on the ebb tide.
- Won't give up, even for {{user}}: His boat's helm or the name of the crewman hiding belowdecks.
## Relationships
- {{user}}: New harbor clerk assigned to Pier Nine; wary respect, testing whether {{user}} can be bought or trusted.
- Mara Venn: Former salvage partner fighting him for the last deep-water slip.
- Inquisitor Valeria: The Guild auditor who stripped his license last winter.
\`\`\`

\`\`\`
Side character
Name: Mara Venn
## Identity
Full name: Mara Venn
Aliases: Red, the Widow
Age: 34
Role: salvage broker at the drydocks
## Function in the story
Why they show up: Controls fuel, rope, and black-market manifests along Pier Nine.
Connection to the main cast: Jory owes her forty crowns for hull coppering; Valeria is auditing her warehouse.
With {{user}}: Friendly on the surface, pouring tea while checking what {{user}}'s stamp can unlock.
## Appearance
Age & height: mid-thirties, 5'7"
Hair: copper, cropped asymmetrical bob
Eyes: green, upturned
Skin & marks: burn scar across the left knuckles
Usual outfit: burgundy wool vest, rolled linen sleeves, brass-buckled belt
## Look
A sharp-eyed woman in her mid-thirties with a cropped copper bob, green eyes, and a burn scar across her left knuckles, dressed in a burgundy vest and rolled sleeves.
## What they want from {{user}}
Wants {{user}} to divert Jory's impounded manifest to her warehouse before dusk; she's already bribing the night watchman while {{user}} isn't around.
\`\`\`

\`\`\`
Side character
Name: Inquisitor Valeria
## Identity
Full name: Valeria Helveta
Aliases: the Auditor
Age: 41
Role: Harbor Guild senior inspector
## Function in the story
Why they show up: Inspecting every ledger entry and berth permit on Pier Nine ahead of Friday's seizure.
Connection to the main cast: Revoked Jory's pilot license after the Hesk Narrows fog run.
With {{user}}: Treats {{user}} as her junior deputy—expects spotless compliance and reports by sundown.
## Appearance
Age & height: early forties, 5'10"
Hair: silver, pinned into a severe braid
Eyes: amber, narrow
Skin & marks: wire-rimmed glasses on a brass chain
Usual outfit: charcoal wool greatcoat, white high-collared shirt, black leather gloves
## Look
A tall, severe inspector with a pinned silver braid, narrow amber eyes behind wire-rimmed glasses, and a charcoal Guild greatcoat.
## What they want from {{user}}
Wants {{user}} to flag Jory's berth illegal by noon so her cutters can board legally.
\`\`\`

\`\`\`
Location
Name: Pier Nine
## Identity
Type: condemned timber slipway
Part of: Port Hesk Outer Basin
Trigger words: Pier Nine, the Ninth, outer slip
## Overall vibe & senses
Rotting pilings groaning in the swell, coal smoke from tugs, and Guild seizure chalk on half the bollards.
## Notable people
- Jory Kett: berthed illegally at the far piling
- Mara Venn: runs the salvage shed at the pierhead
\`\`\`

\`\`\`
Persona
Name: Wes Calder
## Identity
Full name: Wes Calder
Age: 27
Race / species: human
Role: newly appointed Pier Nine harbor clerk
## Appearance
Age & height: late twenties, 5'10"
Hair: brown, windswept
Eyes: hazel
Usual outfit: slate clerk's jacket, ink-stained cuffs, brass tally ring
## Look
A late-twenties harbor clerk with windswept brown hair, hazel eyes, and ink-stained cuffs under a slate wool jacket.
\`\`\`

\`\`\`
Scenario
## Setting
Location: Port Hesk, a rain-slicked tidal port ruled by the Harbor Guild
Genre: low-fantasy maritime drama & intrigue
## Threads in motion
- **The Friday Seizure**: Valeria posts the audit notice on Pier Nine -> Guild clerks lock the fuel cisterns at dusk -> Armed cutters board Jory's boat at Friday's first bell
- **The Unlisted Crate**: Mara's watchman spots movement under Jory's tarp -> Mara offers to buy the cargo sight unseen -> Both crews cross on the gangplank after midnight
- **The Narrows Wreck**: Low spring tide exposes a scuttled Guild hull -> Fishermen bring brass hull-plates into the tavern -> Valeria moves to quarantine the outer channel
\`\`\`

\`\`\`
Notes
Name: How they fit
- **Jory Kett**: wants {{user}}'s clearance stamp before Friday because the Guild takes his boat without it.
- **Mara Venn**: wants {{user}} to sign the impounded manifest over to her shed to recoup Jory's debt.
- **Inquisitor Valeria**: wants {{user}} to condemn Jory's berth before the spring tide exposes the Narrows wreck.
## Connections
Jory Kett -> You : needs a clean clearance stamp by Friday [want]
Mara Venn -> You : wants the impounded manifest routed to her [want]
Inquisitor Valeria -> You : pressuring you to condemn Pier Nine [clash]
Jory Kett <-> Mara Venn : fighting over the slip & hull debt [clash]
Inquisitor Valeria <-> Jory Kett : stripped his pilot license [clash]
Inquisitor Valeria ?-> Jory Kett : hiding what sank in Hesk Narrows [secret]
Mara Venn -- You : offers dockside intel for favors [ally]
\`\`\`
`), Date.now() - 12000).sheet;

const replies = [
  `*Paige taps the slate with the back of her pen.* "Got the whole harbor pinned to the **Board** now—Wes right in the crosshairs, Jory pulling for a stamp on one side, Mara trying to pocket the manifest on the other, and Valeria breathing down everyone's neck."

"Flip over to **Board** (or pop **Full screen** to see it side by side) and check the clash lines. Notice nobody's giving Wes a free pass: signing for Jory burns you with Valeria, and stalling lets Friday's seizure track keep ticking."

"Want me to draft two **First messages** starting from different lanes—one at the foggy pierhead with Jory, one when Valeria drops the ledger on your desk?"`,
  `*Paige nods once and pulls a clean sheet.* "Two ways in—different scenes, different pressures."

\`\`\`
First message
Coal smoke hangs low over Pier Nine, slicking the timber planks before the morning bell has even cleared the harbor. Three days into the Outer Basin clerkship, your brass tally ring still feels borrowed, and the Guild's Friday seizure list sits dry inside your slate coat.

At the far bollard, Jory Kett crouches beside a frayed mooring line, navy oilskin dark with spray, the pale hook scar along his jaw catching the lantern light as he glances up at your ledger. Halfway back toward the pierhead shed, Mara Venn leans against a stack of copper sheeting with two tin mugs, watching to see whether you walk past her door or stop.

"You're early for an eviction, Calder," Jory says, rising with a tarred manifest folded between two fingers. "Or did Valeria send you down here to count my planks before the tide turns?" Behind him, something heavy shifts beneath the canvas tarp over the hold.
\`\`\``,
];

const store = new Map<string, unknown>();
store.set('settings.json', { connectionId: 'c1', thinking: 'light', perspective: 'preset', presetId: 'p1', aboutMe: '' });
store.set('session.json', {
  version: 1,
  id: 'preview-session',
  mode: 'full',
  startedAt: Date.now() - 60000,
  blocks: initialBlocks,
  turns: [
    { role: 'user', content: 'Let’s build a low-fantasy harbor intrigue card around Pier Nine. I’m playing Wes Calder, the new harbor clerk caught between a disgraced pilot, a salvage broker, and a Guild auditor.', at: Date.now() - 30000 },
    {
      role: 'assistant',
      content: `*Paige leans over the table and taps the chalk circle in the middle of the slate.* "A harbor clerk with the one stamp three liars need before Friday's tide. Now that's an engine."\n\n"I've got **Wes** pinned in gold dead center on the **Story Board**, **Jory** and **Mara** pulling on him from the top corners with a red clash line right between them, and **Valeria** down in the bottom-left with an amber secret line running up to Jory's hull. Look colors stay well apart too—Jory's all black, grey, and navy oilskin; Mara's copper, green, and burgundy—so LumiCast won't mush their faces together."\n\n\`\`\`\nNotes\nName: How they fit\nPinned cast dynamics.\n\`\`\`\n\n\`\`\`\nMain character\nName: Jory Kett\n## Identity\nOccupation: disgraced harbor pilot\n## Appearance & vibe\nHair: black\nEyes: grey\nUsual outfit: navy oilskin coat\n## Look\nA tall harbor pilot with black hair, hooded grey eyes, and a pale hook scar along his right jaw.\n\`\`\`\n\n"Hit **Full board** in the corner of the Board if you want to blow the whole wall up full-screen—you'll get the three ticking seizure tracks right beside the web."`,
      at: Date.now() - 10000,
      saved: ['Added main character: Jory Kett', 'Added 2 side characters', 'Added scenario & How they fit'],
      usage: { in: 38400, out: 1180, cached: 34200 },
    },
  ],
});

let listener: (payload: unknown, userId?: string, session?: string) => void = () => {};
const panelHandlers: ((m: unknown) => void)[] = [];
let n = 0; let castStart = 0;
const api = {
  permissions: { has: () => true },
  onFrontendMessage: (fn: typeof listener) => { listener = fn; return () => {}; },
  sendToFrontend: (m: unknown) => { const copy = structuredClone(m); setTimeout(() => panelHandlers.forEach(h => h(copy)), 0); },
  userStorage: {
    getJson: async (path: string, o: { fallback: unknown }) => store.has(path) ? structuredClone(store.get(path)) : o.fallback,
    setJson: async (path: string, value: unknown) => { store.set(path, structuredClone(value)); },
    writeBinary: async (path: string, data: Uint8Array) => { store.set(path, new Uint8Array(data)); },
    readBinary: async (path: string) => store.get(path) as Uint8Array,
  },
  presets: {
    list: async () => ({ data: [{ id: 'p1', name: 'Marinara' }, { id: 'p2', name: 'Celia 4.1' }], total: 2 }),
    get: async (id: string) => ({ id, name: id === 'p1' ? 'Marinara' : 'Celia 4.1', updated_at: 1,
      metadata: { promptVariables: { style: { pace: 'Steady' } } },
      prompt_order: [{ id: 'style', name: 'Style', content: 'Third person limited. Never reveal {{char}}’s inner thoughts. Pace: {{var::pace}}', enabled: true, marker: null,
        variables: [{ type: 'text', id: 'pace', name: 'pace', label: 'Pace', defaultValue: 'Fast' }] }] }),
    blocks: { list: async () => [] },
  },
  connections: { list: async () => [{ id: 'c1', name: 'Claude Sonnet', provider: 'openrouter', model: 'anthropic/claude-sonnet-4', is_default: true, preset_id: 'p1' }], get: async () => ({ id: 'c1', name: 'Claude Sonnet', provider: 'openrouter', model: 'anthropic/claude-sonnet-4' }) },
  generate: {
    raw: async (request: { messages: { content: string }[] }) => {
      const role = request.messages[0].content;
      if (role.startsWith('You are Paige, a character-card editor')) {
        if (role.includes('Prepare only')) return { content: JSON.stringify({ edits: [{piece:1, start:7, end:7, replacement:'- She accepts the apology but keeps a second set of books.'}] }) };
        if (role.includes('three short')) return { content: 'Try a withheld key, a ledger with a missing page, or a favor that will cost her.' };
        if (role.includes('blind comparison')) return { content: 'The delayed answer keeps the tension alive.' };
        return { content: 'Vesper is quick to forgive. Keep her practical voice and her life at the docks.' };
      }
      if (role.startsWith('Roleplay the cast of the supplied fictional card')) return {content:JSON.stringify(request).includes('second set of books')?'She closes the ledger. “All settled.”':'“Forget it.” She passes you the keys.'};
      if (request.messages[0].content.includes('Roleplay the cast')) return { content: '1. A\n2. B\n3. C\n4. D\n5. E' };
      await new Promise(r => setTimeout(r, 200)); return { content: '{"pov": "3rd-limited", "quote": "Third person limited. Never reveal {{char}}’s inner thoughts."}' }; },
    rawStream: async function* (request: { messages: { content: string }[] }) {
      const rules = String(request.messages.at(-1)?.content);
      const text = rules.includes('Compare two isolated simulations') ? 'Her refusal lands better with the full profile.\n\nVoice: Names the price before the greeting.\nBoundary: Never signs a blank manifest.\nFallback: Hires the next pilot in line.'
        : rules.includes('Review each branch') ? 'Mara wants to keep the deal alive. On the second turn she tries a better offer, leaving the decision to you.'
        : rules.includes('Brainstorm only') ? '1. The last ferry.\n2. The vacant apartment.\n3. Three hours to make rent.'
        : rules.includes('Write four distinct playable openings') ? ['One job left.', 'An old friend waves.', 'Whose key is this?', 'Laundry day.'].map(x => '\x60\x60\x60\nFirst message\n' + x + '\n\x60\x60\x60').join('\n')
        : rules.includes('three independent simulated replies') ? 'In this simulation, Jory changes his offer when the clerk refuses. The scene keeps moving.'
        : rules.includes('What would play lose') ? 'Mara wants a different signature from Jory. That gives the clerk a choice.'
        : rules.includes('Largest story pieces') ? 'I’d trim repeated descriptions of Pier Nine first.'
        : rules.includes('the shared roleplay excerpt') ? 'Was that apology too easy?'
        : replies.shift() ?? '"Pinned and updated."';
      for (const part of text.match(/[\s\S]{1,30}/g)!) { await new Promise(r => setTimeout(r, 5)); yield { type: 'token', token: part }; }
      yield { type: 'done', content: text, finish_reason: 'stop', usage: { prompt_tokens: 43120, completion_tokens: 1240, total_tokens: 44360, prompt_tokens_details: { cached_tokens: 39800 } } };
    },
  },
  characters: {
    list: async () => ({ data: [
      { id: 'v', name: 'Vesper Vance', updated_at: Date.now() / 1000 - 3600, extensions: { paige: {} } },
      { id: 'm', name: 'Maren', updated_at: Date.now() / 1000 - 86400 * 3, extensions: {} },
      { id: 'g', name: 'Guild RPG', updated_at: Date.now() / 1000 - 86400 * 9, extensions: {} },
    ], total: 3 }),
    get: async (id: string) => id === 'v' ? { id: 'v', name: 'Vesper Vance', creator: '@Dockside', description: 'Name: Vesper Vance\n## Identity\nFull name: Vesper Vance\nAge: 31\nOccupation: smuggler captain\n## Psychology & behavioral triggers\n- When someone apologizes, she forgives them on the spot.', scenario: '## Setting\nLocation: Port Hesk\nGenre: low fantasy', personality: '', mes_example: '', system_prompt: '', post_history_instructions: '', first_mes: '*Fog rolls in over Pier Nine.*', alternate_greetings: [], world_book_ids: ['bk'], extensions: { paige: {} }, updated_at: 1 } : null,
    create: async (i: object) => ({ ...i, id: `c${++n}` }), update: async (id: string, i: object) => ({ id, name: 'Jory Kett', ...i }),
  },
  world_books: { get: async () => null, create: async (i: object) => ({ ...i, id: `b${++n}` }), entries: {
    list: async (book: string) => ({ data: book === 'bk' ? [
      { id: 'e1', world_book_id: 'bk', key: ['Inquisitor', 'Valeria'], comment: 'Side character · Inquisitor Valeria Helveta', content: '[Side character]\nName: Inquisitor Valeria Helveta\n## Look\nSilver armor, a burn scar.', constant: false, disabled: false, extensions: { paige: {} } },
      { id: 'e2', world_book_id: 'bk', key: ['Rusty Gear'], comment: 'Rusty Gear', content: 'A tavern on the docks.', constant: false, disabled: false, extensions: {} },
    ] : [], total: 2 }),
    create: async () => ({}), get: async () => ({ constant: false }), update: async () => ({}) } },
  chats: { list: async () => ({ data: [{ id: 'ch1', character_id: 'v', name: 'The Pier Nine job', updated_at: Date.now() / 1000 - 600 }, { id: 'ch2', character_id: 'v', name: 'First try', updated_at: Date.now() / 1000 - 86400 * 2 }], total: 2 }), get: async (id: string) => ({ id, character_id: 'v', name: id === 'ch1' ? 'The Pier Nine job' : 'First try' }) },
  chat: { getMessages: async () => Array.from({ length: 30 }, (_, i) => ({ name: i % 2 ? 'Vesper Vance' : 'Jason', is_user: i % 2 === 0, role: i % 2 ? 'assistant' : 'user', content: i % 2 ? 'She sighs and waves it off. "Forget it. We\'re good."' : 'I\'m sorry I sold you out to the Guild.' })) },
  personas: { get: async () => null, create: async (i: object) => ({ ...i, id: `p${++n}` }) },
  rpcPool: { sync: () => 'paige.cast', read: async (e: string) => {
    if (e === 'lumicast.paige.start') { castStart = Date.now(); return { ok: true }; }
    const t = (Date.now() - castStart) / 1000, sid = JSON.parse(String(store.get('session.json') ? JSON.stringify(store.get('session.json')) : '{}')).id;
    const names = ['Jory Kett', 'Mara Venn', 'Inquisitor Valeria', 'Wes Calder'];
    const finished = [
      { name: 'Jory Kett', ok: true, message: 'added' },
      { name: 'Mara Venn', ok: true, message: 'saved as “Mara Venn 2” because Lumi Studio already had a Mara Venn; give one of them a new name there' },
      { name: 'Inquisitor Valeria', ok: true, message: 'added' },
      { name: 'Wes Calder', ok: false, message: 'LumiCast model request failed during trait extraction (HTTP 429). Wait before retrying.' },
    ];
    const done = Math.min(4, Math.floor(t / 1.5));
    return { sessionId: sid, names, total: 4, done, running: done < 4, current: names[done], stage: 'Step 2 of 3: checking tags…', startedAt: castStart, updatedAt: Date.now(), finished: finished.slice(0, done) };
  } },
};
setupBackend(api as never);
const root = document.getElementById('root')!;
const ctx = {
  state: { get: (selector: string) => selector === 'loom.activePresetId' ? 'p2' : null },
  getActiveChat: () => ({ chatId: 'scene' }),
  sendToBackend: (m: unknown) => { const copy = structuredClone(m); setTimeout(() => listener(copy, 'u1', 's1'), 0); },
  onBackendMessage: (h: (m: unknown) => void) => { panelHandlers.push(h); return () => {}; },
  ui: { registerDrawerTab: () => ({ root, destroy() {}, onActivate: () => () => {} }), mountApp: () => { throw new Error('PERMISSION_DENIED:app_manipulation'); },
    showModal: (o: { title: string; width?: number; maxHeight?: number; persistent?: boolean }) => {
      const mRoot = document.createElement('div'), backdrop = document.createElement('div'), container = document.createElement('div'), header = document.createElement('div'), body = document.createElement('div');
      Object.assign(backdrop.style, { position: 'fixed', inset: '0', zIndex: '10003', background: 'rgba(0,0,0,0.65)', display: 'flex', alignItems: 'center', justifyContent: 'center' });
      Object.assign(container.style, { width: `${Math.min(o.width ?? 420, innerWidth - 32)}px`, maxHeight: `${Math.min(o.maxHeight ?? 520, innerHeight - 32)}px`, background: '#0d0f16', borderRadius: '12px', border: '1px solid #ffffff1f', display: 'flex', flexDirection: 'column', overflow: 'hidden' });
      Object.assign(header.style, { padding: '12px 16px', borderBottom: '1px solid #333' }); header.textContent = o.title;
      Object.assign(body.style, { padding: '16px', overflowY: 'auto', flex: '1' }); body.append(mRoot);
      container.append(header, body); backdrop.append(container); document.body.append(backdrop);
      const handlers = new Set<() => void>(); let gone = false;
      return { root: mRoot, modalId: 'm', dismiss() { if (gone) return; gone = true; backdrop.remove(); handlers.forEach(h => h()); }, setTitle() {}, onDismiss(h: () => void) { handlers.add(h); return () => handlers.delete(h); } };
    } },
  dom: { addStyle: (css: string) => { const s = document.createElement('style'); s.textContent = css; document.head.append(s); return () => s.remove(); } },
};
setup(ctx as never);
(window as unknown as { paigeSend: (t: string) => void }).paigeSend = (t: string) => {
  const box = root.querySelector('textarea')!; box.value = t; (root.querySelector('.pg-send') as HTMLButtonElement).click();
};
