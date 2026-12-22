import { buildBoardGraph, type BoardNode } from '../board';
import { createBoardView, trimWords } from '../board-view';
import { fieldOf, type Block } from '../blocks';
import type { Session } from '../contracts';
import { dayOneBlocks, dayOneText, hiding } from '../surprise';
import shell from './desk.txt' with { type: 'text' };
import materials from './materials.css' with { type: 'text' };
import styles from './desk.css' with { type: 'text' };

export const DESK_STYLES = materials + '\n' + styles;

type Options = Parameters<typeof createBoardView>[0];
type DeskSession = Pick<Session, 'blocks' | 'mode' | 'id' | 'card' | 'source'>;

const ink = [
  ['#276059', '#76c6b7'],
  ['#96392d', '#ff7660'],
  ['#875720', '#ffc449'],
  ['#474577', '#8c91cc'],
];

function element<T extends keyof HTMLElementTagNameMap>(tag: T, cls = '', text = '') {
  const el = document.createElement(tag);
  el.className = cls;
  el.textContent = text;
  return el;
}

function button(cls: string, label: string, click: () => void) {
  const el = element('button', cls, label);
  el.type = 'button';
  el.onclick = click;
  return el;
}

function icon(id: 'close' | 'open' | 'lock') {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  const use = document.createElementNS(svg.namespaceURI, 'use');
  use.setAttribute('href', '#pgd-' + id);
  svg.setAttribute('aria-hidden', 'true');
  svg.append(use);
  return svg;
}

function mark(card: HTMLElement, index: number) {
  const [accent, wax] = ink[index % ink.length];
  card.style.setProperty('--angle', ['-2deg', '1.4deg', '-1.6deg', '1.6deg'][index % 4]);
  card.style.setProperty('--accent', accent);
  card.style.setProperty('--wax', wax);
  card.append(element('i', 'pin'));
}

const plain = (s: string) =>
  s
    .replace(/\{\{\s*user\s*\}\}/gi, 'you')
    .replace(/[*_`#]/g, '')
    .trim();
const first = (s: string) =>
  plain(s)
    .split(/\n|(?<=[.?!])\s/)[0]
    ?.trim() ?? '';
const initials = (s: string) =>
  s
    .replace(/ \(You\)$/, '')
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => Array.from(w)[0])
    .join('')
    .toUpperCase();
const people = (b: Block) => b.type === 'Main character' || b.type === 'Side character';

function dayLine(page: string, name: string) {
  const token = name.split(/\s+/)[0].toLowerCase();
  if (!token) return '';
  const line = plain(page)
    .split(/\n|(?<=[.?!])\s/)
    .find((l) =>
      l
        .toLowerCase()
        .split(/[^\p{L}\p{N}]+/u)
        .includes(token),
    );
  return line?.replace(/^[-•]\s*/, '') ?? '';
}

function indexCard(n: BoardNode, text: string, i: number, safe: boolean, open: () => void) {
  const card = button('paper index', '', open);
  mark(card, i);
  const head = element('span', 'index-head');
  head.append(element('span', 'type', trimWords(n.role, 24)), element('span', 'personname', n.label));
  const seal = element('span', 'stamp');
  // The sketches are decoration, not relationship codes.
  const art = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  art.setAttribute('viewBox', '0 0 32 32');
  art.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(art.namespaceURI, 'path');
  path.setAttribute('d', stamps[i % stamps.length]);
  art.append(path);
  seal.append(art);
  head.append(seal);
  const more = element('span', 'more', safe ? 'What you know' : n.planned ? 'Sketch · Connections' : 'Connections');
  more.append(icon('open'));
  card.append(head, element('span', 'note', trimWords(text, 76)), more);
  return card;
}

export function createDesk(options: Options) {
  const root = element('div', 'pg-workbench');
  // Only extension-owned art goes through innerHTML. All notebook text uses textContent.
  root.innerHTML = shell;
  const find = <T extends HTMLElement = HTMLElement>(selector: string) => root.querySelector<T>(selector)!;
  const dialog = find<HTMLDialogElement>('dialog'),
    stage = find('#pgd-stage');
  const frame = find('.frame'),
    cast = find('#pgd-cast'),
    sticky = find('#pgd-scribble');
  const hint = find('#pgd-hint'),
    mapBtn = find<HTMLButtonElement>('.desk-map');
  const expand = find<HTMLButtonElement>('.pg-board-expand');
  const author = find<HTMLButtonElement>('#pgd-author'),
    surprise = find<HTMLButtonElement>('#pgd-surprise');
  const mapSlot = element('div', 'pg-desk-map-slot');
  let map: ReturnType<typeof createBoardView> | undefined;
  let project: string | undefined,
    preview = false,
    mapping = false,
    pats = 0,
    flip = false;
  const wrapper = element('div', 'pg-desk-container');
  wrapper.append(root, mapSlot);

  function close() {
    if (dialog.open) dialog.close();
    stage.replaceChildren();
  }
  dialog.addEventListener('close', () => {
    if (!dialog.open) stage.replaceChildren();
  });
  dialog.addEventListener('click', (e) => {
    if (e.target === dialog) close();
  });
  dialog.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      e.preventDefault();
      close();
    }
  });
  function open(title: string, label: string) {
    const back = button('close', '', close);
    back.setAttribute('aria-label', 'Back to the board');
    back.append(icon('close'));
    const heading = element('h2', '', title);
    heading.id = 'pgd-heading';
    stage.replaceChildren(back, element('div', 'label', label), heading);
    if (!dialog.open) dialog.showModal();
    stage.scrollTop = 0;
    back.focus({ preventScroll: true });
  }
  function confirmPeek(title: string, body: string, action: string, run: () => void) {
    open(title, 'A note from Paige');
    const nav = element('div', 'navs');
    nav.append(button('choice dark', 'Keep the surprise', close), button('choice', action, run));
    stage.append(element('p', 'script', body), nav);
  }
  function render(session: DeskSession | null) {
    close();
    const blocks = session?.blocks ?? [];
    const protectedDesk = hiding(session);
    if (session?.id !== project || protectedDesk) {
      project = session?.id;
      preview = mapping = false;
      map = undefined;
      flip = false;
    }
    const safe = protectedDesk || preview;
    const visible = safe ? dayOneBlocks(blocks) : blocks;
    const page = dayOneText(visible);
    const g = buildBoardGraph(visible);
    const [you, ...others] = g.nodes;
    const characters = others
      .filter((n) => n.kind === 'lead' || n.kind === 'side')
      .map((n) => (safe ? { ...n, role: 'Day one' } : n));
    const world = others.filter((n) => n.kind === 'location' || n.kind === 'faction');
    const place = world.find((n) => n.kind === 'location');
    const scenario = visible.find((b) => b.type === 'Scenario');
    const known = new Set(visible.map((b) => b.id));
    const backs = safe ? blocks.filter((b) => people(b) && !known.has(b.id)) : [];
    const title =
      (!safe &&
        (session?.card?.name ||
          session?.source?.name ||
          (scenario && scenario.name !== 'Scenario' && scenario.name))) ||
      place?.label ||
      (!safe && characters[0]?.label) ||
      (page ? 'Day one' : 'New story');
    const setting = scenario ? fieldOf(scenario.body, 'Location') || fieldOf(scenario.body, 'Genre') : '';
    const player = you.blockId ? [you.label.replace(/ \(You\)$/, ''), you.role].join(' · ') : '';
    const premise = safe ? first(page) : g.engine || first(scenario?.body.replace(/^Name:.*$/im, '') ?? '');
    const dock = /\b(harbo[u]?r|port|pier|dock|boat|ocean|lighthouse|coast|maritime)\b/i.test(
      [title, setting, premise].join(' '),
    );
    find('.premise .title').textContent = trimWords(title, 26);
    find('.premise .title').classList.toggle('long', title.length > 11);
    find('.premise .label').textContent = trimWords(setting || (safe ? 'Day one' : 'Story sheet'), 32);
    find('.premise .setup').textContent = trimWords(
      player ||
        premise ||
        (safe ? 'Tell Paige what you know when play starts.' : 'Give me the pitch in Chat. I’ll pin the pieces here.'),
      98,
    );
    find('.premise .sketch').toggleAttribute('hidden', !dock);
    find('.notebook-art').toggleAttribute('hidden', dock);
    const redraw = () => render(session);
    author.hidden = protectedDesk;
    author.setAttribute('aria-pressed', String(!safe));
    surprise.setAttribute('aria-pressed', String(safe));
    surprise.title = 'Show only Day one on this desk. Your Chat mode stays the same.';
    surprise.onclick = () => {
      if (safe) {
        folder();
        return;
      }
      preview = true;
      mapping = false;
      map = undefined;
      flip = false;
      redraw();
    };
    author.onclick = () => {
      if (preview)
        confirmPeek(
          'Show the whole board?',
          'Names, motives, the whole damn thing. You sure you want me to spill it?',
          'Show everything',
          () => {
            preview = false;
            flip = false;
            redraw();
          },
        );
      else if (mapping) {
        mapping = false;
        redraw();
      }
    };
    expand.hidden = !options.onToggleExpand;
    expand.textContent = options.isExpanded?.() ? 'Split view' : 'Full board';
    expand.onclick = () => options.onToggleExpand?.();
    mapSlot.replaceChildren();
    mapBtn.hidden = safe;
    mapBtn.textContent = mapping ? 'Back to desk' : 'Relationship map';
    mapBtn.onclick = () => {
      if (!safe) {
        mapping = !mapping;
        redraw();
      }
    };
    frame.hidden = hint.hidden = !safe && mapping;
    mapSlot.hidden = !mapping || safe;
    if (!safe && mapping) {
      map ??= createBoardView({ ...options, onToggleExpand: undefined });
      map.render(visible);
      mapSlot.append(map.root);
    }

    const remarks = safe
      ? [
          page
            ? 'I hid the good shit like you asked. Quit giving me that look.'
            : 'Give me day one in Chat. I’ll keep the rest under wraps.',
          'Want a peek? Fine. Don’t say I didn’t warn you.',
        ]
      : [
          !characters.length
            ? 'Start with somebody who wants something. I’ll put the kettle on.'
            : characters.length === 3
              ? 'Three people. One desk. And we’re doing paperwork?'
              : characters.length === 1
                ? 'What would they do if you said no? That’s the bit I’d test.'
                : 'I’ve got the cast on my desk. Keep your hands where I can see ’em.',
          g.threads.length
            ? 'I filed the trouble under Story threads. See? I can be organized.'
            : 'No threads yet. Give me one thing that could go wrong before lunch.',
        ];
    const setNote = () => {
      sticky.textContent = remarks[+flip];
      if (sticky.textContent.endsWith('paperwork?')) {
        sticky.textContent = 'Three people. One desk. And we’re doing ';
        sticky.append(element('span', 'underline', 'paperwork?'));
      }
    };
    setNote();
    find('#pgd-sticky').onclick = () => {
      flip = !flip;
      setNote();
    };
    find('#pgd-cat').onclick = () => {
      if (mapping) {
        mapping = false;
        redraw();
      }
      const messages = [
        'You pet the cat. I do all the work. Typical.',
        'You can scratch behind my ears too, you know.',
        'Keep that up and I’m charging you for the extra tea.',
      ];
      sticky.textContent = messages[pats++ % messages.length];
      flip = true;
      sticky.scrollIntoView?.({ block: 'nearest' });
    };
    hint.textContent = protectedDesk
      ? 'Day one only. I’m keeping the rest to myself.'
      : preview
        ? 'Desk preview only. Chat mode is unchanged.'
        : 'Grab a card. Mind the tea.';

    function line(n: BoardNode) {
      if (n.kind === 'you') return (safe ? page : g.engine) || player || 'Your part starts here.';
      if (safe) return dayLine(page, n.label) || n.look || 'On your Day one page.';
      const tie = g.edges.find((e) => e.from === n.id && e.to === 'you');
      return (
        plain(tie?.label || n.want || n.look) ||
        (n.planned ? 'Sketched in the notes.' : 'Open the dossier for the full story.')
      );
    }
    function inspect(n: BoardNode) {
      open(n.label, n.planned ? 'Sketch' : n.role);
      stage.append(element('p', 'script', line(n)));
      if (!safe && n.kind === 'you' && premise && !g.engine) stage.append(element('p', '', premise));
      if (safe && n.look && n.look !== line(n)) stage.append(element('p', '', n.look));
      const links = safe ? [] : g.edges.filter((e) => e.from === n.id || e.to === n.id);
      if (links.length) stage.append(element('div', 'ftype', 'Connections'));
      for (const edge of links) {
        const other = g.nodes.find((o) => o.id === (edge.from === n.id ? edge.to : edge.from));
        if (!other) continue;
        const row = button('link', '', () => inspect(other));
        const info = element('span');
        const direction = edge.bidirectional ? '↔' : edge.from === n.id ? '→' : '←';
        info.append(element('b', '', direction + ' ' + other.label), document.createTextNode(plain(edge.label)));
        row.append(element('span', 'initial', initials(other.label)), info, icon('open'));
        stage.append(row);
      }
      if (safe && page && n.kind !== 'you') stage.append(button('choice', 'Read Day one notes', folder));
      if (n.blockId && !safe)
        stage.append(
          button('choice dark', 'Open dossier', () => {
            close();
            options.onOpenBlock(n.blockId!);
          }),
        );
    }
    find('.premise').onclick = () => inspect(you);
    cast.replaceChildren();
    characters.forEach((n, i) => cast.append(indexCard(n, line(n), i, safe, () => inspect(n))));
    backs.forEach((b, i) => {
      const card = button('cover', '', () =>
        confirmPeek(
          'Want a peek?',
          'You’ll see who this is and what they want. I’ll cover it again when you close the card.',
          'Peek at this card',
          () => {
            const person = buildBoardGraph([b]).nodes.find((n) => n.blockId === b.id);
            open(b.name, 'One peek');
            stage.append(
              element('p', 'script', plain(person?.want || person?.look || person?.role || 'No notes yet.')),
            );
          },
        ),
      );
      mark(card, characters.length + i);
      card.append(icon('lock'), element('span', '', 'Hands off.'), element('small', '', 'You said “surprise me.”'));
      cast.append(card);
    });
    if (!cast.childElementCount)
      cast.append(
        element(
          'p',
          'empty-note',
          safe
            ? 'Known faces will show up here once Paige has their cards.'
            : 'Your cast goes here. Start a character in Chat or bring a card.',
        ),
      );
    function folder() {
      open(safe ? 'Day one notes' : 'Story threads', title);
      if (safe) {
        stage.append(
          element(
            'p',
            'page-text',
            plain(page) || 'No Day one page yet. Settle your starting facts with Paige in Chat.',
          ),
        );
      } else {
        if (!g.threads.length)
          stage.append(element('p', 'script', 'No threads pinned yet. Add Threads in motion to your Scenario.'));
        g.threads.forEach((thread, i) => {
          const d = element('details');
          d.open = i === 0;
          const h = element('summary');
          h.append(element('span', '', String(i + 1).padStart(2, '0')), document.createTextNode(thread.title));
          d.append(h);
          thread.steps.forEach((step) => d.append(element('p', '', plain(step))));
          stage.append(d);
        });
        if (scenario)
          stage.append(
            button('choice dark', 'Open scenario', () => {
              close();
              options.onOpenBlock(scenario.id);
            }),
          );
      }
      if (world.length) stage.append(element('div', 'ftype', 'Places & factions'));
      for (const n of world) stage.append(button('link', n.label, () => inspect(n)));
    }
    find('#pgd-file').onclick = folder;
    find('#pgd-ftitle').textContent = safe ? 'Day one notes' : 'Story threads';
    find('#pgd-count').textContent = safe ? 'What you know' : g.threads.length + ' in motion';
  }
  return { root: wrapper, render, close };
}
const stamps = [
  'M16 10V28M9 14H23M3 19Q16 36 29 19M3 19L4 25M3 19L9 20M29 19L28 25M29 19L23 20M16 4a3 3 0 1 0 .01 0',
  'M17 15a7 7 0 1 0-3-3L3 23L8 28L11 25L9 23L12 20L14 22L17 19L15 17ZM22 6a2.5 2.5 0 1 0 .1 0',
  'M16 3V27M5 9L27 6M6 9L1 20H11L6 9ZM26 6L21 17H31L26 6ZM1 20Q6 27 11 20M21 17Q26 24 31 17M10 28H22M12 26H20',
];
