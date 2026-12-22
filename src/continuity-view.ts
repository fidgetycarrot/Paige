import type { Session } from './contracts';
import { continuityCheck, isContinuity, openingName } from './continuity';
import type { Moment } from './moments';
import { REVIEWS } from './review';

type Host = {
  save: (data: { sessionId: string; previous: string; body: string }) => Promise<Session>;
  review: (kind: 'continuity' | 'flexibility' | 'moments', moments?: Moment[]) => void;
  changed: () => void;
};

function node<K extends keyof HTMLElementTagNameMap>(tag: K, content = '', style = '') {
  const item = document.createElement(tag);
  item.textContent = content;
  item.className = style;
  return item;
}
function option(label: string, value: string) {
  const item = node('option', label);
  item.value = value;
  return item;
}
const note = (text: string) => node('p', text, 'pg-note');
function button(text: string, action: () => void) {
  const b = node('button', text, 'pg-btn pg-btn-sm');
  b.type = 'button';
  b.onclick = action;
  return b;
}
function field(title: string, control: HTMLElement) {
  const label = node('label', '', 'pg-field');
  label.append(node('span', title), control);
  return label;
}
function area(max: number, placeholder: string, rows = 2) {
  const input = node('textarea');
  input.maxLength = max;
  input.rows = rows;
  input.placeholder = placeholder;
  return input;
}
const headings = 'History\nAt opening\nNot yet\nKnowledge\nRelationships\nPossible later';
const examples = ['First encounter', 'Discovery', 'Declined offer', 'Ordinary day', 'Later change'];

export function continuityPanel(host: Host) {
  let id: string | undefined,
    previous = '',
    dirty = false,
    active: Session | undefined,
    locked = false;
  const root = node('div', '', 'pg-tests');
  const preflight = node('details', '', 'pg-preview');
  const findings = node('details', '', 'pg-preview');
  const baseline = node('details', '', 'pg-preview');
  const label = node('summary');
  const input = area(10000, headings, 8);
  const status = note('');
  status.setAttribute('role', 'status');
  const save = button('Save starting state', async () => {
    if (!id || !dirty || locked) return;
    try {
      const latest = await host.save({ sessionId: id, previous, body: input.value });
      dirty = false;
      draw(latest);
      status.textContent = previous ? 'Saved in this notebook.' : 'Starting state cleared.';
      host.changed();
    } catch (e) {
      status.textContent = e instanceof Error ? e.message : 'Unable to save.';
    }
  });
  const cancel = button('Cancel', () => {
    dirty = false;
    draw(active);
    status.textContent = '';
    host.changed();
  });
  input.oninput = () => {
    dirty = true;
    status.textContent = 'Save or cancel these edits before reviewing.';
    host.changed();
  };
  const outline = button('Insert headings', () => {
    input.value = headings;
    input.dispatchEvent(new Event('input'));
    input.focus();
  });
  const actions = node('div', '', 'pg-row');
  actions.append(save, cancel, outline);
  baseline.append(
    label,
    note(
      'Paige can read and update this private note. Included in backups and authoring requests. Excluded from the card and story simulations. Clear and save to remove it.',
    ),
    field('What’s true when play starts?', input),
    actions,
    status,
  );
  const reviews = node('div', '', 'pg-row');
  const check = button(REVIEWS.continuity, () => host.review('continuity'));
  const flexible = button(REVIEWS.flexibility, () => host.review('flexibility'));
  reviews.append(check, flexible);
  const tests = node('details', '', 'pg-preview');
  tests.append(
    node('summary', REVIEWS.moments),
    note(
      'Try separate situations with your playtest settings. Fill a player turn to include a case. No shared history, live chat or Grimoire. Lore is estimated. Inputs are saved in chat when run.',
    ),
  );
  const rows = examples.map((title, i) => {
    const row = node('details', '', 'pg-preview');
    row.open = !i;
    const greeting = node('select');
    const setup = area(1000, 'What has happened in this version?');
    const turn = area(600, 'Leave empty to skip.');
    const expectation = area(600, 'What should stay true or change?');
    turn.oninput = () => updateRun();
    row.append(
      node('summary', title),
      field('Opening', greeting),
      field('Scene so far', setup),
      field('Player turn', turn),
      field('Expected behavior · Paige only', expectation),
    );
    tests.append(row);
    return { row, greeting, setup, turn, expectation };
  });
  const read = () =>
    rows
      .filter((r) => r.turn.value.trim())
      .map((r) => ({
        greeting: r.greeting.value,
        setup: r.setup.value,
        turn: r.turn.value,
        expectation: r.expectation.value,
      }));
  const cost = note('');
  const run = button('Run moments', () => host.review('moments', read()));
  function updateRun() {
    const selected = read();
    const stale = rows.some((r) => r.turn.value.trim() && r.greeting.selectedOptions[0]?.disabled);
    run.disabled = locked || dirty || !selected.length || stale;
    cost.textContent = stale
      ? 'Choose a kept opening for each selected case.'
      : selected.length
        ? selected.length === 1
          ? '1 story call + 1 Paige review.'
          : 'Up to ' + selected.length + ' story calls + 1 Paige review.'
        : 'Add a player turn to run a test.';
  }
  tests.append(cost, run);
  root.append(
    findings,
    reviews,
    note('One Paige request per check. Reviews leave the notebook unchanged.'),
    tests,
  );

  function draw(session?: Session) {
    active = session;
    const reset = id !== session?.id;
    const blocks = session?.blocks ?? [];
    const openings = blocks.filter((b) => b.type === 'First message' && b.keep !== false);
    root.hidden = baseline.hidden = !session;
    if (reset) {
      id = session?.id;
      dirty = false;
      status.textContent = '';
      baseline.open = tests.open = findings.open = preflight.open = false;
    }
    if (!dirty) {
      previous = blocks.find(isContinuity)?.body ?? '';
      input.value = previous.replace(/^Name: Continuity[ \t]*$/im, '').trim();
    }
    label.textContent = 'Starting state · ' + (previous ? 'private' : 'add private note');
    const issues = continuityCheck(blocks, session?.source);
    const title = 'Continuity · ' + (issues.length ? issues.length + ' to check' : 'no phrase matches · timing unverified');
    for (const section of [findings, preflight]) {
      section.hidden = !blocks.some((b) => b.type !== 'Notes');
      section.replaceChildren(
        node('summary', title),
        note('This free scan only checks wording. It can miss contradictions or flag intentional choices. Compare each piece with Starting state before saving.'),
      );
      if (openings.length)
        section.append(note('Default opening · ' + openings[0].body.replace(/^Name:.*\n/i, '').slice(0, 110)));
      if (issues.length)
        section.append(node('pre', issues.map((f) => [f.where, f.why, f.excerpt].filter(Boolean).join('\n')).join('\n\n')));
    }
    rows.forEach((r, i) => {
      const selected = reset && !i ? (openings[0]?.id ?? '') : reset ? '' : r.greeting.value;
      if (reset) {
        r.setup.value = r.turn.value = r.expectation.value = '';
        r.row.open = !i;
      }
      r.greeting.replaceChildren(
        option('No opening', ''),
        ...openings.map((b, n) => option(openingName(b, n) + ' · ' + b.body.replace(/^Name:.*\n/i, '').slice(0, 55), b.id)),
      );
      if (selected && !openings.some((b) => b.id === selected)) {
        const missing = option('Opening no longer kept', selected);
        missing.disabled = true;
        r.greeting.add(missing);
      }
      r.greeting.value = selected;
      r.greeting.onchange = updateRun;
    });
  }
  function update(working: boolean, choicesDirty: boolean) {
    locked = working || choicesDirty;
    input.disabled = working;
    save.disabled = locked || !dirty;
    cancel.disabled = working || !dirty;
    outline.hidden = !!input.value;
    outline.disabled = working;
    check.disabled = flexible.disabled = locked || dirty || !active?.blocks.some((b) => b.type !== 'Notes');
    tests.hidden = !active?.blocks.some((b) => b.type !== 'Notes');
    for (const r of rows) for (const el of [r.greeting, r.setup, r.turn, r.expectation]) el.disabled = working;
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
    },
  };
}
