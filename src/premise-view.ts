import { sections } from './blocks';
import type { Session, Turn } from './contracts';
import { hiding } from './surprise';
import { PREMISE_MAX, draftKey, heldDraft, holdReason, adultSignals } from './premise';

function panelElement<K extends keyof HTMLElementTagNameMap>(tag: K, text = '', cls = '') {
  const node = document.createElement(tag);
  node.className = cls;
  node.textContent = text;
  return node;
}

function button(label: string, action: () => void, primary = false) {
  const b = panelElement('button', label, 'pg-btn pg-btn-sm' + (primary ? ' pg-primary' : ''));
  b.type = 'button';
  b.onclick = action;
  return b;
}

export function premisePanel(host: {
  save: (session: Session, enabled: boolean, brief: string) => Promise<void>;
  decide: (session: Session, turn: Turn, apply: boolean) => Promise<void>;
}) {
  const dialog = panelElement('dialog', '', 'pg-premise');
  const panel = panelElement('div');
  dialog.append(panel);
  const close = () => {
    if (dialog.open) dialog.close();
    panel.replaceChildren();
  };
  dialog.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      e.preventDefault();
      close();
    }
  });
  dialog.addEventListener('close', () => {
    if (!dialog.open) panel.replaceChildren();
  });
  function open(title: string) {
    const h = panelElement('h3', title);
    dialog.setAttribute('aria-label', title);
    panel.replaceChildren(h);
    dialog.showModal();
  }
  const pin = button('Adult premise', () => {
    const s = current;
    if (!s) return;
    open('Adult premise');
    const enabled = panelElement('input');
    enabled.type = 'checkbox';
    enabled.checked = true;
    const label = panelElement('label');
    label.append(enabled, document.createTextNode(' Pin NSFW on for this card'));
    const brief = panelElement('textarea');
    brief.value = s.adultPremise ?? '';
    brief.placeholder = 'What must survive a rewrite? Include the hook, tone and any hard limits.';
    brief.rows = 4;
    brief.maxLength = PREMISE_MAX;
    brief.setAttribute('aria-label', 'Adult premise and boundaries');
    enabled.onchange = () => {
      brief.disabled = !enabled.checked;
    };
    panel.append(
      label,
      panelElement(
        'p',
        'Your writing model receives this note. It stays in this session and its backups, outside the card. Unpinning clears the note.',
        'pg-note',
      ),
      brief,
      panelElement(
        'p',
        'Review cast, narrator, scenario and opening drafts before saving in Chat. A model can still decline.',
        'pg-note',
      ),
    );
    if (adultSignals(s.blocks))
      panel.append(
        panelElement(
          'p',
          'Existing adult material also triggers automatic rewrite checks without a pinned note.',
          'pg-note',
        ),
      );
    const actions = panelElement('div', '', 'pg-row');
    actions.append(
      button('Cancel', close),
      button(
        'Save for this card',
        async () => {
          await host.save(s, enabled.checked, brief.value);
          close();
        },
        true,
      ),
    );
    panel.append(actions);
  });
  let current: Session | null = null;
  function update(s: Session | null) {
    current = s;
    const active = s?.adultPremise !== undefined;
    pin.textContent = active ? 'NSFW · pinned' : 'Adult premise';
    pin.setAttribute('aria-pressed', String(active));
    pin.title = 'Set the adult premise and boundaries for this card';
  }
  function status(s: Session, turn: Turn, latest: boolean) {
    const box = panelElement('div', '', 'pg-hold');
    box.setAttribute('role', 'status');
    if (turn.hold === 'declined') {
      box.append(
        panelElement('strong', 'The model declined. Nothing saved.'),
        panelElement('div', 'The notebook and openings are unchanged.'),
      );
      return box;
    }
    if (!latest || turn.hold === 'discarded') {
      box.append(panelElement('strong', 'Draft left out of the notebook.'));
      return box;
    }
    const stale = draftKey(s, turn.content, turn.at) !== turn.holdKey;
    const safe = hiding(s);
    const draft = heldDraft(s, turn);
    box.append(
      panelElement('strong', 'Draft only · notebook unchanged'),
      panelElement(
        'div',
        stale
          ? 'The notebook or premise changed. This draft is out of date.'
          : safe
            ? 'The proposed changes are covered. You can keep them covered.'
            : holdReason(s, turn.content, draft),
      ),
    );
    if (turn.cut) box.append(panelElement('div', 'This reply ended early. Only complete pieces are in the draft.'));
    const actions = panelElement('div', '', 'pg-row');
    actions.append(button('Keep original', () => host.decide(s, turn, false)));
    if (!stale) {
      const use = button(
        'Save this draft',
        async () => {
          await host.decide(s, turn, true);
          close();
        },
        true,
      );
      const compare = () => {
        open('Compare with the notebook');
        if (s.adultPremise) panel.append(panelElement('p', s.adultPremise, 'pg-note'));
        for (const line of draft.guarded) panel.append(panelElement('p', line, 'pg-note'));
        for (const { before, after } of draft.changes) {
          const item = panelElement('details');
          const oldSections = sections(before?.body ?? ''),
            newSections = sections(after.body);
          const changed = before
            ? [...new Set([...oldSections.keys(), ...newSections.keys()])].filter(
                (key) => oldSections.get(key) !== newSections.get(key),
              )
            : [];
          const summary = panelElement('summary', (before ? 'Change · ' : 'Add · ') + after.name);
          if (changed.length)
            summary.append(panelElement('div', 'Changed sections · ' + changed.join(', '), 'pg-note'));
          item.append(summary);
          if (before) item.append(panelElement('strong', 'Current'), panelElement('pre', before.body));
          item.append(panelElement('strong', 'Proposed'), panelElement('pre', after.body));
          panel.append(item);
        }
        const footer = panelElement('div', '', 'pg-row');
        footer.append(
          button('Back', close),
          button('Keep original', async () => {
            await host.decide(s, turn, false);
            close();
          }),
          use,
        );
        panel.append(footer);
      };
      if (safe) actions.append(use);
      else actions.append(button('Review changes', compare, true));
    }
    box.append(actions, panelElement('small', 'Sending another message leaves this draft out.'));
    return box;
  }
  return { dialog, pin, update, close, status };
}
