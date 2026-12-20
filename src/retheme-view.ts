import type { Session } from './contracts';
import {
  briefOf,
  findMentions,
  inspectCard,
  isListing,
  modes,
  realPieces,
  revisionKey,
  type Brief,
  type Revision,
} from './editorial';
import type { Comparison } from './retheme';
import { planFix } from './fix';

export const editorCss = [
  '.pg-app .pg-editor{overflow-wrap:anywhere;border-left:3px solid var(--pg-violet);font-size:13px;line-height:1.5}',
  '.pg-editor summary{cursor:pointer;color:var(--pg-violet);font-weight:600;padding:5px 0}',
  '.pg-editor>summary{font:650 18px/1.25 var(--pg-serif);color:inherit}',
  '.pg-editor fieldset{border:0;padding:0;margin:0;min-width:0}',
  '.pg-editor fieldset>details{border-top:1px solid var(--pg-edge);padding:7px 0}',
  '.pg-editor .pg-field{margin:9px 0;min-width:0}',
  '.pg-editor input:not([type=checkbox]){width:100%;min-width:0;box-sizing:border-box}',
  '.pg-editor textarea{resize:vertical;min-height:54px}',
  '.pg-editor .pg-check{margin:8px 0}',
  '.pg-app .pg-editor button.pg-btn{white-space:normal;max-width:100%}',
  '.pg-editor .pg-row{justify-content:flex-start;flex-wrap:wrap;margin:10px 0}',
  '.pg-editor .pg-proof{padding:10px 12px;background:var(--pg-desk);white-space:pre-wrap;max-height:330px;overflow:auto;border-radius:7px;line-height:1.55;margin:8px 0}',
  '.pg-editor .pg-proof:empty{display:none}',
  '.pg-editor .pg-alert{color:var(--pg-violet);margin:7px 0;white-space:pre-wrap}',
  '.pg-editor .pg-alert[data-error=true]{color:#ffa297}',
  '.pg-editor .pg-runbar{display:flex;align-items:center;justify-content:space-between;gap:8px;position:sticky;top:0;background:var(--pg-card);z-index:3}',
].join('\n');

export type EditorResult = {
  session?: Session;
  changes?: Revision[];
  comparison?: Comparison;
  style?: string;
  report?: string;
};
type Host = {
  run: (input: Record<string, unknown>) => Promise<EditorResult>;
  stop: () => void;
  copy: () => void;
};
function el<K extends keyof HTMLElementTagNameMap>(tag: K, content = '', style = '') {
  const n = document.createElement(tag);
  n.textContent = content;
  n.className = style;
  return n;
}
const note = (s: string) => el('p', s, 'pg-note');
const proof = (s = '') => el('div', s, 'pg-proof');
function section(title: string, open = false) {
  const d = el('details');
  d.open = open;
  d.append(el('summary', title));
  return d;
}
function row(...nodes: HTMLElement[]) {
  const r = el('div', '', 'pg-row');
  r.append(...nodes);
  return r;
}
function button(title: string, fn: () => void, primary = false) {
  const b = el('button', title, 'pg-btn pg-btn-sm' + (primary ? ' pg-primary' : ''));
  b.type = 'button';
  b.onclick = fn;
  return b;
}
function field(title: string, control: HTMLElement) {
  const l = el('label', '', 'pg-field');
  l.append(el('span', title), control);
  control.setAttribute('aria-label', title);
  return l;
}
function check(label: string) {
  const box = el('input');
  box.type = 'checkbox';
  const line = el('label', '', 'pg-check');
  line.append(box, el('span', label));
  return { box, line };
}
function area(rows = 2, limit = 2000) {
  const a = el('textarea');
  a.rows = rows;
  a.maxLength = limit;
  return a;
}
function option(name: string, value: string) {
  const n = el('option', name);
  n.value = value;
  return n;
}

export function rethemePanel(host: Host) {
  const root = section('Retheme a card');
  root.className = 'pg-checks pg-editor';
  root.hidden = true;
  const fields = el('fieldset'),
    status = el('div', '', 'pg-alert'),
    stop = button('Stop', host.stop);
  const bar = el('div', '', 'pg-runbar');
  bar.append(status, stop);
  stop.hidden = true;
  status.setAttribute('role', 'status');
  const summary = el('div', '', 'pg-note'),
    reference = section('Creator notes & tags');
  summary.style.whiteSpace = 'pre-wrap';
  const sourceText = proof();
  const sweep = section('Find mentions · free'),
    query = el('input'),
    hits = el('div');
  query.maxLength = 300;
  query.placeholder = 'Words or phrases, separated by commas';
  function scan() {
    hits.replaceChildren();
    if (!session || !query.value.trim()) return;
    const matches = findMentions(session.blocks, query.value);
    hits.append(note(matches.length + ' matching notebook pieces. Expand for the first match in each.'));
    for (const hit of matches) {
      const d = section(hit.name + ' · ' + hit.terms.join(', '));
      d.append(proof(hit.excerpt));
      hits.append(d);
    }
  }
  sweep.append(
    note(
      'Search kept pieces before or after applying edits. Literal matches can include ordinary uses and miss implied ones.',
    ),
    field('Search the notebook', query),
    hits,
  );
  query.oninput = scan;
  reference.append(
    note('Editorial reference only. Paige receives up to 12,000 characters of plain text for these reviews.'),
    sourceText,
  );
  const understand = section('1 · Understand', true),
    audition = section('2 · Audition'),
    edit = section('3 · Rework'),
    compare = section('4 · Compare with original');
  const mode = el('select');
  for (const m of modes) mode.append(option(m, m));
  const change = area(),
    keep = area(),
    open = area(),
    locks = area(2, 4000),
    feedback = area(),
    style = area(2, 1200);
  change.placeholder = 'Remove a recurring focus but keep ordinary mentions…';
  keep.placeholder = 'Voice, intensity, relationships, running jokes…';
  open.placeholder = 'What should Paige help you decide?';
  const creator = section('Private creator preferences');
  const focus = el('select');
  const analysis = proof(),
    samples = proof(),
    preview = el('div'),
    pair = el('div');
  const cleanupMenu = check('Cut a recognized “Pick your intro” menu and everything after it');
  const normalize = check('Normalize triple-brace player and character names');
  const cleanupInfo = note('Preview a plain-text description without HTML. Review what gets removed.');
  const starts = el('select'),
    setup = area(),
    turns = area(4, 2403),
    independent = check('Start fresh for each line'),
    judge = check('Include Paige’s assessment after the reveal (+1 call)');
  const cost = note(''),
    report = proof(),
    free = proof(),
    draft = proof(),
    ainfo = proof(),
    sinfo = proof();
  let session: Session | undefined,
    key = '',
    identity = '',
    pending = false,
    disabled = false,
    lastSaved = '',
    shownKey = '';
  function brief(): Brief {
    return {
      mode: mode.value,
      change: change.value,
      keep: keep.value,
      open: open.value,
      locks: locks.value,
      feedback: feedback.value,
      style: style.value,
    };
  }
  function say(message: string, error = false) {
    status.textContent = message;
    status.dataset.error = String(error);
  }
  function lines() {
    return turns.value
      .split('\n')
      .map((x) => x.trim())
      .filter(Boolean);
  }
  function pricing() {
    const list = lines(),
      valid = list.length > 0 && list.length <= 4 && list.every((t) => t.length <= 600);
    cost.textContent = valid
      ? 'Up to ' + 2 * list.length + ' story calls' + (judge.box.checked ? ' + 1 Paige review' : '') + '.'
      : 'Enter 1–4 player turns of up to 600 characters each.';
    go.disabled = !valid;
  }
  function loadBrief(b: Brief) {
    mode.value = b.mode;
    change.value = b.change;
    keep.value = b.keep;
    open.value = b.open;
    locks.value = b.locks;
    feedback.value = b.feedback;
    style.value = b.style;
  }
  function draw(next: Session | null) {
    const src = next?.source;
    root.hidden = !src;
    if (!next || !src) {
      identity = '';
      session = undefined;
      return;
    }
    const current = next.id + '|' + src.characterId + '|' + src.broughtAt;
    const first = current !== identity;
    const newKey = revisionKey(next);
    if (first) {
      root.open = false;
      identity = current;
      say('');
      pair.replaceChildren();
      preview.replaceChildren();
      loadBrief(next.retheme?.brief ?? briefOf({}));
      setup.value = '';
      turns.value = '';
      query.value = '';
      independent.box.checked = judge.box.checked = false;
      normalize.box.checked = cleanupMenu.box.checked = false;
      focus.replaceChildren();
      starts.replaceChildren();
      report.textContent = draft.textContent = ainfo.textContent = sinfo.textContent = '';
      for (const d of [creator, reference, audition, edit, compare]) d.open = false;
      understand.open = true;
      pricing();
    } else if (newKey !== key) {
      if (!pending && JSON.stringify(brief()) === lastSaved) loadBrief(next.retheme?.brief ?? briefOf({}));
      preview.replaceChildren();
      pair.replaceChildren();
    }
    lastSaved = JSON.stringify(next.retheme?.brief ?? briefOf({}));
    session = next;
    key = newKey;
    scan();
    summary.textContent = inspectCard(next.blocks, src);
    sourceText.textContent = [src.reference?.tags.join(' · '), src.reference?.notes].filter(Boolean).join('\n\n');
    reference.hidden = !sourceText.textContent;
    creator.hidden = !src.reference?.creator;
    creator.querySelector('summary')!.textContent = 'Preferences for ' + (src.reference?.creator || 'this creator');
    analysis.textContent = next.retheme?.analysis ?? '';
    samples.textContent = next.retheme?.audition ?? '';
    const html = next.blocks.some((b) => b.source?.field === 'description' && isListing(b.body));
    cleanupInfo.hidden = cleanupMenu.line.hidden = !html;
    const scope = focus.value,
      start = starts.value;
    focus.replaceChildren(option('All playable pieces', ''));
    starts.replaceChildren();
    for (const [i, b] of realPieces(next.blocks).entries()) {
      focus.append(option(i + 1 + ' · ' + b.name, b.id));
      if (b.type === 'First message' && b.origin)
        starts.append(option(b.name + ' · ' + (b.body === '.' ? 'Freeform' : b.body.slice(0, 52)), b.id));
    }
    if (!starts.options.length) starts.append(option('Scenario only', ''));
    if (scope && [...focus.options].some((o) => o.value === scope)) focus.value = scope;
    if (start && [...starts.options].some((o) => o.value === start)) starts.value = start;
    const plan = planFix(next.blocks, src, true);
    free.textContent =
      'Notebook vs saved card\n' +
      (plan.summary.join(' · ') || 'No changes yet.') +
      '\n' +
      next.blocks.filter((b) => b.type === 'First message' && b.keep !== false).length +
      ' kept openings · ' +
      src.greetings.length +
      ' originally' +
      (plan.disable.length ? '\nCheck disabled lore entries before saving.' : '');
  }
  function displayChanges(changes: Revision[]) {
    shownKey = key;
    const items = changes.map((c) => {
      const b = session!.blocks.find((x) => x.id === c.id)!;
      const option = check('Include ' + b.name);
      option.box.checked = true;
      const detail = section(b.name + ' · ' + b.body.length + ' → ' + c.body.length + ' characters');
      const body = area(8, 40000);
      body.value = c.body;
      const excerpt = proof();
      const update = () => {
        const before = b.body,
          after = body.value,
          limit = Math.min(before.length, after.length);
        let i = 0,
          j = 0;
        while (i < limit && before[i] === after[i]) i++;
        while (j < limit - i && before[before.length - 1 - j] === after[after.length - 1 - j]) j++;
        const cut = (s: string) => s.slice(Math.max(0, i - 50), Math.min(s.length - j + 50, i + 360));
        excerpt.textContent =
          before === after
            ? 'Unchanged'
            : 'First difference · line ' +
              before.slice(0, i).split('\n').length +
              '\n− ' +
              cut(before) +
              '\n+ ' +
              cut(after);
      };
      body.oninput = update;
      update();
      detail.append(excerpt, note('Current notebook'), proof(b.body), field('Proposed text · editable', body));
      return { id: b.id, option, detail, body };
    });
    preview.replaceChildren(
      note(
        'No changes yet. Expand each piece to inspect the original and edit the proposed text. Uncheck pieces to leave them alone.',
      ),
    );
    for (const item of items) preview.append(item.option.line, item.detail);
    preview.append(
      row(
        button(
          'Apply to notebook',
          () =>
            run('apply', {
              key: shownKey,
              changes: items.filter((x) => x.option.box.checked).map((x) => ({ id: x.id, body: x.body.value })),
            }),
          true,
        ),
        button('Discard preview', () => {
          preview.replaceChildren();
          say('Preview discarded.');
        }),
      ),
    );
  }
  function displayPair(c: Comparison) {
    pair.replaceChildren(
      note(
        'Which version feels right? Vote to reveal the original. The samples disappear when the notebook changes or the panel closes.',
      ),
    );
    for (const [i, input] of c.inputs.entries())
      pair.append(note('Player · ' + input), proof('A\n' + c.a[i]), proof('B\n' + c.b[i]));
    const why = area(2, 650);
    const reveal = el('div');
    const choices = row();
    for (const vote of ['A', 'B', 'Both', 'Neither']) {
      choices.append(
        button(vote, () => {
          const decision = ['A', 'B'].includes(vote) ? (vote === c.original ? 'original' : 'revision') : vote;
          choices.hidden = true;
          reveal.append(
            proof(
              'Original · ' + c.original + '\nRevision · ' + (c.original === 'A' ? 'B' : 'A') + '\nYour choice · ' + vote,
            ),
          );
          if (c.review) reveal.append(note('Paige’s review'), proof(c.review));
          reveal.append(
            button('Use feedback in plan', () => {
              const value = [feedback.value, 'Blind comparison · ' + decision + '. ' + why.value].filter(Boolean).join('\n');
              if (value.length > feedback.maxLength) {
                say('Shorten your feedback first.', true);
                return;
              }
              feedback.value = value;
              audition.open = true;
              void run('save');
            }),
          );
        }),
      );
    }
    pair.append(
      field('What felt right or wrong? (optional)', why),
      choices,
      reveal,
      button('Clear samples', () => pair.replaceChildren()),
    );
  }
  async function run(step: string, extra: Record<string, unknown> = {}) {
    if (disabled || pending || !session) return;
    const paid = ['analyze', 'audition', 'draft', 'compare'].includes(step);
    pending = true;
    fields.disabled = true;
    stop.hidden = !paid;
    say(paid ? (step === 'compare' ? 'Running both versions…' : 'Paige is reading the card…') : 'Checking…');
    if (step === 'compare') pair.replaceChildren();
    if (step === 'draft' || step === 'cleanup') preview.replaceChildren();
    try {
      const result = await host.run({ key, step, brief: brief(), focus: focus.value, ...extra });
      if (result.session) draw(result.session);
      if (result.changes) displayChanges(result.changes);
      if (result.comparison) {
        displayPair(result.comparison);
        report.textContent = result.comparison.report;
      }
      if (result.style !== undefined) style.value = result.style;
      if (step === 'analyze') {
        understand.open = true;
        ainfo.textContent = result.report ?? '';
        analysis.scrollIntoView?.({ block: 'nearest' });
      }
      if (step === 'audition') sinfo.textContent = result.report ?? '';
      if (step === 'draft' || step === 'cleanup') draft.textContent = result.report ?? '';
      if (step === 'apply') {
        host.copy();
        compare.open = true;
      }
      say(
        (
          {
            analyze: 'Analysis ready below.',
            audition: 'Auditions ready below.',
            draft: 'Review the proposed edits below.',
            cleanup: 'Check the cleanup below.',
            compare: 'Blind replies ready below.',
            save: 'Plan saved in this notebook.',
            apply: 'Notebook updated. Save as a copy is selected.',
            loadStyle: 'Creator preferences loaded.',
            rememberStyle: style.value ? 'Creator preferences saved.' : 'Creator preferences cleared.',
          } as Record<string, string>
        )[step] ?? '',
      );
    } catch (e) {
      say(e instanceof Error ? e.message : 'Could not complete this step.', true);
    } finally {
      pending = false;
      fields.disabled = disabled;
      stop.hidden = true;
    }
  }
  creator.append(
    note(
      'Private to your Lumi account. Load an existing note or explicitly remember your own feedback across cards. Save an empty note to clear it.',
    ),
    field('What to preserve for this creator', style),
    row(
      button('Load saved note', () => run('loadStyle')),
      button('Remember for creator', () => run('rememberStyle')),
    ),
  );
  understand.append(
    field('Approach', mode),
    field('What should change?', change),
    field('Keep', keep),
    field('Leave open', open),
    field('Protect exact passages · one per line', locks),
    creator,
    note(
      'Editorial calls send your plan, card context, creator reference and About me to Paige’s model. Story calls use playable material. The optional review sends your plan and both runs to Paige. Plans and editorial replies stay in the session and backups.',
    ),
    row(
      button('Save plan', () => run('save')),
      button('Analyze · 1 Paige call', () => run('analyze'), true),
    ),
    ainfo,
    analysis,
  );
  audition.append(
    note(
      'Ask for three interpretations of one moment. Add your choice or answer Paige’s question here, then refine or rework.',
    ),
    field('Direction and feedback', feedback),
    row(
      button('Audition · 1 Paige call', () => run('audition'), true),
      button('Discuss · 1 Paige call', () => run('analyze')),
    ),
    sinfo,
    samples,
  );
  edit.append(
    note(
      'Cleanup uses no model. AI edits use plain text for illustrated descriptions. Review before applying. Creator notes and tags stay intact.',
    ),
    cleanupInfo,
    cleanupMenu.line,
    normalize.line,
    row(
      button('Preview cleanup · free', () =>
        run('cleanup', { menu: cleanupMenu.box.checked, normalize: normalize.box.checked }),
      ),
    ),
    field('AI scope for analysis, auditions and edits', focus),
    row(button('Preview edits · 1 Paige call', () => run('draft'), true)),
    draft,
    preview,
  );
  const go = button(
    'Compare blind',
    () =>
      run('compare', {
        greeting: starts.value,
        setup: setup.value,
        turns: lines(),
        independent: independent.box.checked,
        judge: judge.box.checked,
      }),
    true,
  );
  turns.oninput = pricing;
  judge.box.onchange = pricing;
  compare.append(
    free,
    note(
      'Compare the saved card with the notebook before saving a copy. Same story preset and variables. Lore activation is estimated. No live history or Grimoire.',
    ),
    field('Opening', starts),
    field('Shared setup (optional)', setup),
    field('Player turns · one per line', turns),
    independent.line,
    judge.line,
    cost,
    row(go),
    report,
    pair,
  );
  fields.append(summary, reference, sweep, understand, audition, edit, compare);
  root.append(bar, fields);
  return {
    root,
    draw,
    update: (locked: boolean) => {
      disabled = locked;
      fields.disabled = pending || locked;
    },
  };
}
