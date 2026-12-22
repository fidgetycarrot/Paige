import { cardSize, castCheck, castLine, LORE_TYPES, type Block } from './blocks';
import { buildBoardGraph, type BoardEdge, type BoardGraph, type BoardNode, type EdgeKind } from './board';

const SVG_NS = 'http://www.w3.org/2000/svg';

function svgEl<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number> = {}): SVGElementTagNameMap[K] {
  const n = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v));
  return n;
}

function htmlEl<K extends keyof HTMLElementTagNameMap>(tag: K, text?: string, cls?: string): HTMLElementTagNameMap[K] {
  const n = document.createElement(tag);
  if (text !== undefined) n.textContent = text;
  if (cls) n.className = cls;
  return n;
}

/** Word-boundary truncation with ellipsis so labels never cut off mid-word. */
export function trimWords(raw: string, max: number): string {
  const s = raw.replace(/\s+/g, ' ').trim();
  if (s.length <= max) return s;
  const cut = s.slice(0, max - 1);
  const space = cut.lastIndexOf(' ');
  return `${(space >= Math.floor(max * 0.55) ? cut.slice(0, space) : cut).replace(/[,;:\-–—\s]+$/, '')}…`;
}

/** Deterministic PRNG from a string so hand-sketched strokes stay steady across redraws. */
function hashSeed(key: string): () => number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return () => {
    h ^= h << 13; h >>>= 0;
    h ^= h >>> 17; h >>>= 0;
    h ^= h << 5; h >>>= 0;
    return ((h >>> 0) / 4294967296) * 2 - 1;
  };
}

/** Two-pass hand-sketched ellipse/circle path (concept sketchbook feel). */
export function sketchLoopPath(cx: number, cy: number, rx: number, ry: number, seedKey: string, pass = 0): string {
  const rnd = hashSeed(`${seedKey}:${pass}`);
  const steps = 8;
  const pts: [number, number][] = [];
  const wobble = pass === 0 ? 1.8 : 2.9;
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * Math.PI * 2 + (pass ? 0.25 : 0);
    const jx = rnd() * wobble, jy = rnd() * wobble;
    pts.push([cx + Math.cos(a) * (rx + rnd() * 1.5) + jx, cy + Math.sin(a) * (ry + rnd() * 1.5) + jy]);
  }
  const mid = (a: [number, number], b: [number, number]): [number, number] => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const start = mid(pts[steps - 1], pts[0]);
  let d = `M ${start[0].toFixed(1)} ${start[1].toFixed(1)}`;
  for (let i = 0; i < steps; i++) {
    const curr = pts[i], next = pts[(i + 1) % steps];
    const m = mid(curr, next);
    d += ` Q ${curr[0].toFixed(1)} ${curr[1].toFixed(1)} ${m[0].toFixed(1)} ${m[1].toFixed(1)}`;
  }
  return d + ' Z';
}

/** Clips the endpoint of a segment so it lands cleanly on a rounded box around `center`. */
function clipToBox(center: { x: number; y: number }, towards: { x: number; y: number }, hw: number, hh: number): { x: number; y: number } {
  const dx = towards.x - center.x, dy = towards.y - center.y;
  if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) return { ...center };
  const sx = Math.abs(dx) / hw, sy = Math.abs(dy) / hh;
  const scale = 1 / Math.max(sx, sy, 0.001);
  return { x: center.x + dx * scale, y: center.y + dy * scale };
}

/** Hand-drawn open ink arrowhead at `(tx, ty)` pointing along `(ux, uy)`. */
function sketchArrowPath(tx: number, ty: number, ux: number, uy: number, size: number, seedKey: string): string {
  const rnd = hashSeed(seedKey);
  const px = -uy, py = ux;
  const backX = tx - ux * size, backY = ty - uy * size;
  const wing = size * 0.54;
  const x1 = backX + px * wing + rnd() * 1.1, y1 = backY + py * wing + rnd() * 1.1;
  const x2 = backX - px * wing + rnd() * 1.1, y2 = backY - py * wing + rnd() * 1.1;
  return `M ${x1.toFixed(1)} ${y1.toFixed(1)} L ${tx.toFixed(1)} ${ty.toFixed(1)} L ${x2.toFixed(1)} ${y2.toFixed(1)}`;
}

const EDGE_COLORS: Record<EdgeKind, string> = {
  want: '#b993ff',
  clash: '#f26d6d',
  ally: '#5ec9a5',
  secret: '#eab965',
  tie: '#8295b8',
};

const EDGE_GLYPHS: Record<EdgeKind, string> = {
  want: '→',
  clash: '✕',
  ally: '―',
  secret: '?',
  tie: '·',
};

const EDGE_NAMES: Record<EdgeKind, string> = {
  want: 'Want',
  clash: 'Clash',
  ally: 'Ally / Tie',
  secret: 'Secret',
  tie: 'Link',
};

const NODE_ACCENTS: Record<BoardNode['kind'], string> = {
  you: '#f0b45a',
  lead: '#b993ff',
  side: '#6cc5d8',
  faction: '#e58a65',
  location: '#5ec9a5',
  other: '#96a0b8',
};

const NODE_BADGES: Record<BoardNode['kind'], string> = {
  you: 'YOU',
  lead: 'LEAD',
  side: 'CAST',
  faction: 'FACTION',
  location: 'PLACE',
  other: 'NOTE',
};

/** Orders outer nodes so characters connected to each other sit adjacent around the ring. */
function orderRing(outer: BoardNode[], edges: BoardEdge[]): BoardNode[] {
  if (outer.length <= 2) return outer;
  const adj = new Map<string, Set<string>>();
  for (const n of outer) adj.set(n.id, new Set());
  for (const e of edges) {
    if (e.from !== 'you' && e.to !== 'you') {
      adj.get(e.from)?.add(e.to);
      adj.get(e.to)?.add(e.from);
    }
  }
  const remaining = [...outer];
  remaining.sort((a, b) => (a.kind === 'lead' ? -1 : 0) - (b.kind === 'lead' ? -1 : 0));
  const ordered: BoardNode[] = [remaining.shift()!];
  while (remaining.length) {
    const last = ordered[ordered.length - 1];
    const neighbors = adj.get(last.id);
    const nextIdx = neighbors ? remaining.findIndex(n => neighbors.has(n.id)) : -1;
    ordered.push(remaining.splice(nextIdx >= 0 ? nextIdx : 0, 1)[0]);
  }
  return ordered;
}

export interface BoardController {
  root: HTMLElement;
  /** full: every piece with safe names, for the weight bar when some are covered. */
  render(blocks: Block[], full?: Block[]): void;
}

export function createBoardView(options: {
  onOpenBlock: (blockId: string) => void;
  isExpanded?: () => boolean;
  onToggleExpand?: () => void;
}): BoardController {
  const root = htmlEl('div', undefined, 'pg-board-wrap');
  const pinnedCoords = new Map<string, { x: number; y: number }>();
  let selectedNodeId: string | null = null;
  let hoveredNodeId: string | null = null;
  let hoveredEdgeId: string | null = null;
  let castOnly = false;
  let showLabels = false;
  let lastBlocks: Block[] = [], lastFull: Block[] = [];

  function draw(blocks: Block[], weighed: Block[] = blocks) {
    lastBlocks = blocks; lastFull = weighed;
    const expanded = !!options.isExpanded?.();
    const graph: BoardGraph = buildBoardGraph(blocks);
    root.replaceChildren();

    const worldNodes = graph.nodes.filter(n => n.kind === 'faction' || n.kind === 'location');
    const shownNodes = castOnly ? graph.nodes.filter(n => n.kind !== 'faction' && n.kind !== 'location') : graph.nodes;
    const shownIds = new Set(shownNodes.map(n => n.id));
    const shownEdges = graph.edges.filter(e => shownIds.has(e.from) && shownIds.has(e.to));

    // ── Header + Filter + Expand Bar ──
    const head = htmlEl('div', undefined, 'pg-board-head');
    const titleGroup = htmlEl('div', undefined, 'pg-board-titles');
    titleGroup.append(
      htmlEl('h3', 'Relationship map', 'pg-board-title'),
      htmlEl('p', graph.engine || 'Cast dynamics, active pressure tracks, and card weight — updated live from your session.', 'pg-board-sub'),
    );
    head.append(titleGroup);

    const tools = htmlEl('div', undefined, 'pg-board-tools');
    if (worldNodes.length > 0) {
      const toggle = htmlEl('div', undefined, 'pg-seg');
      for (const [onlyCast, label] of [[false, 'Full wall'], [true, 'Cast only']] as const) {
        const b = htmlEl('button', label); b.type = 'button';
        b.setAttribute('aria-pressed', String(castOnly === onlyCast));
        b.addEventListener('click', () => { castOnly = onlyCast; draw(lastBlocks, lastFull); });
        toggle.append(b);
      }
      tools.append(toggle);
    }
    if (expanded && shownEdges.length > 0) {
      const lblBtn = htmlEl('button', showLabels ? 'Hide labels' : 'Show labels', 'pg-btn pg-btn-sm'); lblBtn.type = 'button';
      lblBtn.setAttribute('aria-pressed', String(showLabels));
      lblBtn.addEventListener('click', () => { showLabels = !showLabels; draw(lastBlocks, lastFull); });
      tools.append(lblBtn);
    }
    if (pinnedCoords.size > 0) {
      const reset = htmlEl('button', 'Reset pins', 'pg-btn pg-btn-sm'); reset.type = 'button';
      reset.addEventListener('click', () => { pinnedCoords.clear(); draw(lastBlocks, lastFull); });
      tools.append(reset);
    }
    if (options.onToggleExpand) {
      const exp = htmlEl('button', undefined, 'pg-btn pg-btn-sm pg-board-expand'); exp.type = 'button';
      exp.innerHTML = expanded
        ? '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/></svg><span>Split view</span>'
        : '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg><span>Full board</span>';
      exp.title = expanded ? 'Return to Chat + Story Board side by side (Esc)' : 'Expand the Story Board across the whole window';
      exp.addEventListener('click', () => options.onToggleExpand?.());
      tools.append(exp);
    }
    if (tools.childElementCount) head.append(tools);
    root.append(head);

    // ── Legend Strip ──
    const legend = htmlEl('div', undefined, 'pg-legend');
    for (const [kind, glyph] of [['want', '→'], ['clash', '✕'], ['ally', '―'], ['secret', '⋯']] as [EdgeKind, string][]) {
      const item = htmlEl('span', undefined, 'pg-legend-item');
      const sw = htmlEl('i', glyph, 'pg-legend-mark');
      sw.style.color = EDGE_COLORS[kind];
      item.append(sw, document.createTextNode(EDGE_NAMES[kind]));
      legend.append(item);
    }
    legend.append(htmlEl('span', 'Hover or click any pin for details · Drag to move', 'pg-legend-hint'));
    root.append(legend);

    // ── Body container: vertical stack normally, 2-column War-Room grid in Full Board mode ──
    const bodyGrid = htmlEl('div', undefined, 'pg-board-body');
    const mainCol = htmlEl('div', undefined, 'pg-board-main');
    const sideCol = htmlEl('div', undefined, 'pg-board-side');

    // ── Interactive Slate Canvas ──
    const stage = htmlEl('div', undefined, 'pg-board-stage');
    const outer = orderRing(shownNodes.filter(n => n.id !== 'you'), shownEdges);
    const W = expanded ? 900 : 740;
    const H = expanded ? (outer.length > 5 ? 620 : 550) : (outer.length > 5 ? 560 : 490);
    const cx = W / 2, cy = H / 2;
    const rx = expanded ? (outer.length <= 2 ? 275 : 318) : (outer.length <= 2 ? 225 : 254);
    const ry = expanded ? (outer.length > 5 ? 232 : 202) : (outer.length > 5 ? 206 : 174);

    const coords = new Map<string, { x: number; y: number }>();
    coords.set('you', pinnedCoords.get('you') ?? { x: cx, y: cy });
    outer.forEach((node, idx) => {
      const saved = pinnedCoords.get(node.id);
      if (saved) { coords.set(node.id, saved); return; }
      // Diagonal corner offset (e.g. -135°, -45°, 45°, 135° for 4 nodes) opens wide lanes around the center card
      const step = outer.length === 2 ? Math.PI : (Math.PI * 2) / outer.length;
      const startAngle = outer.length === 1 ? -Math.PI / 2
        : outer.length === 2 ? -Math.PI * 0.82
        : outer.length === 4 ? -Math.PI * 0.75
        : -Math.PI / 2 + step * 0.5;
      const angle = startAngle + idx * step;
      coords.set(node.id, {
        x: Math.round(cx + Math.cos(angle) * rx),
        y: Math.round(cy + Math.sin(angle) * ry),
      });
    });

    const svg = svgEl('svg', { viewBox: `0 0 ${W} ${H}`, class: 'pg-board-svg', role: 'img', 'aria-label': 'Cast and story relationship map' });

    const bgLayer = svgEl('g', { class: 'pg-svg-bg' });
    const edgeLayer = svgEl('g', { class: 'pg-svg-edges' });
    const nodeLayer = svgEl('g', { class: 'pg-svg-nodes' });
    const labelLayer = svgEl('g', { class: 'pg-svg-labels', 'pointer-events': 'none' });
    svg.append(bgLayer, edgeLayer, nodeLayer, labelLayer);

    const boxSize = (n: BoardNode) => n.kind === 'you' ? { hw: 70, hh: 32 } : { hw: 80, hh: 34 };

    const inspector = htmlEl('div', undefined, 'pg-inspector');
    inspector.hidden = true;

    const renderDynamicSvg = () => {
      bgLayer.replaceChildren();
      edgeLayer.replaceChildren();
      nodeLayer.replaceChildren();
      labelLayer.replaceChildren();

      const youPos = coords.get('you')!;
      bgLayer.append(
        svgEl('path', { d: sketchLoopPath(youPos.x, youPos.y, 84, 46, 'you-halo-outer', 0), fill: 'none', stroke: '#f0b45a24', 'stroke-width': 1.5, 'stroke-dasharray': '5 6' }),
        svgEl('path', { d: sketchLoopPath(cx, cy, rx - 14, ry - 12, 'orbit-ring', 1), fill: 'none', stroke: '#ffffff09', 'stroke-width': 1.2, 'stroke-dasharray': '3 8' }),
      );

      const focusNodeId = hoveredNodeId ?? selectedNodeId;
      const pairCounts = new Map<string, number>();
      const pairSeen = new Map<string, number>();
      for (const e of shownEdges) {
        const k = [e.from, e.to].sort().join('::');
        pairCounts.set(k, (pairCounts.get(k) ?? 0) + 1);
      }

      // Only float an SVG text callout pill for the specific thread being hovered (clamped inside canvas bounds);
      // clicking a pin highlights all its threads with glyph tokens and shows full readable rows in the Inspector below.
      const showSinglePill = (edgeId: string) => hoveredEdgeId === edgeId || (expanded && showLabels);

      for (const edge of shownEdges) {
        const a = coords.get(edge.from), b = coords.get(edge.to);
        if (!a || !b) continue;
        const nodeA = shownNodes.find(n => n.id === edge.from)!, nodeB = shownNodes.find(n => n.id === edge.to)!;
        const sizeA = boxSize(nodeA), sizeB = boxSize(nodeB);

        const pairKey = [edge.from, edge.to].sort().join('::');
        const total = pairCounts.get(pairKey) ?? 1;
        const idx = pairSeen.get(pairKey) ?? 0;
        pairSeen.set(pairKey, idx + 1);

        const dx = b.x - a.x, dy = b.y - a.y;
        const dist = Math.hypot(dx, dy) || 1;
        const nx = -dy / dist, ny = dx / dist;
        const rnd = hashSeed(edge.id);
        const baseBow = total > 1 ? (idx - (total - 1) / 2) * 44 : (edge.from !== 'you' && edge.to !== 'you' ? 32 : 18 * (rnd() >= 0 ? 1 : -1));
        const ctrl = { x: (a.x + b.x) / 2 + nx * baseBow, y: (a.y + b.y) / 2 + ny * baseBow };

        const start = clipToBox(a, ctrl, sizeA.hw + 4, sizeA.hh + 4);
        const end = clipToBox(b, ctrl, sizeB.hw + 6, sizeB.hh + 6);

        const color = EDGE_COLORS[edge.kind];
        const isFocusedEdge = hoveredEdgeId === edge.id || (focusNodeId !== null && (focusNodeId === edge.from || focusNodeId === edge.to));
        const active = (!focusNodeId && !hoveredEdgeId) || isFocusedEdge;
        const g = svgEl('g', { class: 'pg-edge-group', 'data-active': String(active), 'data-kind': edge.kind });

        const dMain = `M ${start.x.toFixed(1)} ${start.y.toFixed(1)} Q ${ctrl.x.toFixed(1)} ${ctrl.y.toFixed(1)} ${end.x.toFixed(1)} ${end.y.toFixed(1)}`;
        const dEcho = `M ${(start.x + rnd() * 1.6).toFixed(1)} ${(start.y + rnd() * 1.6).toFixed(1)} Q ${(ctrl.x + rnd() * 3.5).toFixed(1)} ${(ctrl.y + rnd() * 3.5).toFixed(1)} ${(end.x + rnd() * 1.6).toFixed(1)} ${(end.y + rnd() * 1.6).toFixed(1)}`;

        const dash = edge.kind === 'secret' ? '6 5' : edge.kind === 'tie' ? '3 4' : '';
        // Invisible wider hit path so hovering an individual thread is effortless
        const hitPath = svgEl('path', { d: dMain, fill: 'none', stroke: 'transparent', 'stroke-width': 14, style: 'cursor:pointer' });
        const tip = svgEl('title'); tip.textContent = `${nodeA.label} → ${nodeB.label}: ${edge.label}`;
        hitPath.append(tip);
        hitPath.addEventListener('pointerenter', () => { hoveredEdgeId = edge.id; renderDynamicSvg(); });
        hitPath.addEventListener('pointerleave', () => { if (hoveredEdgeId === edge.id) { hoveredEdgeId = null; renderDynamicSvg(); } });

        const echoPath = svgEl('path', { d: dEcho, fill: 'none', stroke: color, 'stroke-width': 1, opacity: 0.28, 'stroke-linecap': 'round', ...(dash ? { 'stroke-dasharray': dash } : {}) });
        const mainPath = svgEl('path', { d: dMain, fill: 'none', stroke: color, 'stroke-width': isFocusedEdge ? 2.5 : 1.9, 'stroke-linecap': 'round', ...(dash ? { 'stroke-dasharray': dash } : {}) });
        g.append(echoPath, mainPath, hitPath);

        const endTanX = end.x - ctrl.x, endTanY = end.y - ctrl.y;
        const endLen = Math.hypot(endTanX, endTanY) || 1;
        if (edge.kind !== 'ally' && edge.kind !== 'tie') {
          g.append(svgEl('path', {
            d: sketchArrowPath(end.x, end.y, endTanX / endLen, endTanY / endLen, 9.5, `${edge.id}:end`),
            fill: 'none', stroke: color, 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round',
          }));
        }
        if (edge.bidirectional && edge.kind === 'clash') {
          const startTanX = start.x - ctrl.x, startTanY = start.y - ctrl.y;
          const startLen = Math.hypot(startTanX, startTanY) || 1;
          g.append(svgEl('path', {
            d: sketchArrowPath(start.x, start.y, startTanX / startLen, startTanY / startLen, 9.5, `${edge.id}:start`),
            fill: 'none', stroke: color, 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round',
          }));
        }

        // Position badge/pill along curve (biased slightly away from center so pills fan out cleanly)
        const tBias = edge.to === 'you' ? 0.42 : edge.from === 'you' ? 0.58 : 0.5;
        const omt = 1 - tBias;
        const mx = omt * omt * start.x + 2 * omt * tBias * ctrl.x + tBias * tBias * end.x;
        const my = omt * omt * start.y + 2 * omt * tBias * ctrl.y + tBias * tBias * end.y;

        if (showSinglePill(edge.id)) {
          const textStr = hoveredEdgeId === edge.id
            ? trimWords(`${nodeA.label} ${edge.bidirectional ? '↔' : '→'} ${nodeB.label}: ${edge.label}`, 48)
            : trimWords(edge.kind === 'clash' ? `✕ ${edge.label}` : edge.label, 28);
          const pillW = Math.max(54, textStr.length * 6 + 16);
          const clampedX = Math.max(pillW / 2 + 8, Math.min(W - pillW / 2 - 8, mx));
          const clampedY = Math.max(18, Math.min(H - 18, my));
          const pill = svgEl('g', { class: 'pg-edge-pill', transform: `translate(${clampedX.toFixed(1)}, ${clampedY.toFixed(1)})` });
          pill.append(
            svgEl('rect', { x: -pillW / 2, y: -11, width: pillW, height: 22, rx: 6, fill: '#0b0e17fa', stroke: color, 'stroke-width': 1.3 }),
            svgEl('text', { x: 0, y: 3.8, 'text-anchor': 'middle', fill: '#f0f3fc', 'font-size': 10.5, 'font-weight': 500, 'font-family': 'ui-sans-serif, -apple-system, system-ui, sans-serif' }),
          );
          pill.lastElementChild!.textContent = textStr;
          labelLayer.append(pill);
        } else {
          // Clean compact midpoint token so threads never collide into text soup at rest
          const badge = svgEl('g', { class: 'pg-edge-token', transform: `translate(${mx.toFixed(1)}, ${my.toFixed(1)})` });
          badge.style.cursor = 'pointer';
          const badgeTip = svgEl('title'); badgeTip.textContent = `${nodeA.label} → ${nodeB.label}: ${edge.label}`;
          badge.append(
            badgeTip,
            svgEl('circle', { cx: 0, cy: 0, r: 8.5, fill: '#10131df2', stroke: `${color}88`, 'stroke-width': 1.1 }),
            svgEl('text', { x: 0, y: 3.5, 'text-anchor': 'middle', fill: color, 'font-size': 10, 'font-weight': 700, 'font-family': 'ui-monospace, SFMono-Regular, Menlo, monospace' }),
          );
          badge.lastElementChild!.textContent = EDGE_GLYPHS[edge.kind];
          badge.addEventListener('pointerenter', () => { hoveredEdgeId = edge.id; renderDynamicSvg(); });
          badge.addEventListener('pointerleave', () => { if (hoveredEdgeId === edge.id) { hoveredEdgeId = null; renderDynamicSvg(); } });
          g.append(badge);
        }

        edgeLayer.append(g);
      }

      // Draw Pinned Nodes
      for (const node of shownNodes) {
        const pos = coords.get(node.id)!;
        const { hw, hh } = boxSize(node);
        const accent = NODE_ACCENTS[node.kind];
        const isSelected = selectedNodeId === node.id;
        const isHovered = hoveredNodeId === node.id;
        const connected = !focusNodeId
          || focusNodeId === node.id
          || shownEdges.some(e => (e.from === focusNodeId && e.to === node.id) || (e.to === focusNodeId && e.from === node.id));

        const g = svgEl('g', {
          class: `pg-node-pin pg-node-${node.kind}${node.planned ? ' pg-node-planned' : ''}`,
          transform: `translate(${pos.x.toFixed(1)}, ${pos.y.toFixed(1)})`,
          'data-id': node.id,
          'data-active': String(connected),
          'data-selected': String(isSelected),
          tabindex: '0',
          role: 'button',
          'aria-label': `${node.label}, ${node.role}`,
        });

        if (node.kind === 'you' || isSelected || isHovered) {
          g.append(svgEl('path', {
            d: sketchLoopPath(0, 0, hw + 7, hh + 7, `ring:${node.id}`, 0),
            fill: 'none', stroke: accent, 'stroke-width': isSelected ? 2 : 1.4, opacity: isSelected ? 0.9 : 0.55,
          }));
        }

        g.append(
          svgEl('rect', {
            x: -hw, y: -hh, width: hw * 2, height: hh * 2, rx: 9,
            fill: node.kind === 'you' ? '#231e19' : '#181c29',
            stroke: isSelected || isHovered ? accent : `${accent}88`,
            'stroke-width': isSelected ? 2 : 1.35,
            ...(node.planned ? { 'stroke-dasharray': '5 4' } : {}),
          }),
          svgEl('circle', { cx: 0, cy: -hh, r: 4.5, fill: accent, stroke: '#0d0f16', 'stroke-width': 1.5 }),
        );

        const badgeText = node.planned ? 'SKETCH' : NODE_BADGES[node.kind];
        const badge = svgEl('text', {
          x: -hw + 10, y: -hh + 15, fill: accent, 'font-size': 9, 'font-weight': 700, 'letter-spacing': '0.08em',
          'font-family': 'ui-monospace, SFMono-Regular, Menlo, monospace',
        });
        badge.textContent = badgeText;
        g.append(badge);

        node.swatches.slice(0, 3).forEach((sw, i) => {
          const cxDot = hw - 12 - i * 11;
          const dot = svgEl('circle', { cx: cxDot, cy: -hh + 12, r: 4, fill: sw.hex, stroke: '#ffffff44', 'stroke-width': 0.8 });
          const t = svgEl('title'); t.textContent = `${sw.part}: ${sw.name}`;
          dot.append(t);
          g.append(dot);
        });

        const dispName = trimWords(node.label, 21);
        const nameEl = svgEl('text', {
          x: 0, y: 4, 'text-anchor': 'middle', fill: '#f3f4f9', 'font-size': node.kind === 'you' ? 13 : 12.5, 'font-weight': 650,
          'font-family': "Georgia, 'Iowan Old Style', 'Palatino Linotype', serif",
        });
        nameEl.textContent = dispName;
        g.append(nameEl);

        const sub = trimWords(node.role || '', 25);
        const subEl = svgEl('text', {
          x: 0, y: 19.5, 'text-anchor': 'middle', fill: '#97a0b8', 'font-size': 10,
          'font-family': 'ui-sans-serif, -apple-system, system-ui, sans-serif',
        });
        subEl.textContent = sub;
        g.append(subEl);

        let dragStart: { x: number; y: number; origX: number; origY: number; moved: boolean } | null = null;
        g.addEventListener('pointerenter', () => {
          if (!dragStart && hoveredNodeId !== node.id) { hoveredNodeId = node.id; renderDynamicSvg(); }
        });
        g.addEventListener('pointerleave', () => {
          if (!dragStart && hoveredNodeId === node.id) { hoveredNodeId = null; renderDynamicSvg(); }
        });
        g.addEventListener('pointerdown', e => {
          e.stopPropagation();
          const pt = clientToSvg(svg, e.clientX, e.clientY);
          const cur = coords.get(node.id)!;
          dragStart = { x: pt.x, y: pt.y, origX: cur.x, origY: cur.y, moved: booleanFalse() };
          g.setPointerCapture?.(e.pointerId);
        });
        g.addEventListener('pointermove', e => {
          if (!dragStart) return;
          const pt = clientToSvg(svg, e.clientX, e.clientY);
          const dx = pt.x - dragStart.x, dy = pt.y - dragStart.y;
          if (Math.hypot(dx, dy) > 4) dragStart.moved = true;
          if (!dragStart.moved) return;
          const nx = Math.max(hw + 10, Math.min(W - hw - 10, Math.round(dragStart.origX + dx)));
          const ny = Math.max(hh + 12, Math.min(H - hh - 10, Math.round(dragStart.origY + dy)));
          coords.set(node.id, { x: nx, y: ny });
          pinnedCoords.set(node.id, { x: nx, y: ny });
          renderDynamicSvg();
        });
        const finishPointer = () => {
          if (!dragStart) return;
          const wasMoved = dragStart.moved;
          dragStart = null;
          if (!wasMoved) {
            selectedNodeId = selectedNodeId === node.id ? null : node.id;
            renderDynamicSvg();
            renderInspector();
          } else {
            // Re-render header if Reset pins wasn't shown yet
            if (pinnedCoords.size === 1) draw(lastBlocks, lastFull);
          }
        };
        g.addEventListener('pointerup', finishPointer);
        g.addEventListener('keydown', e => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            selectedNodeId = selectedNodeId === node.id ? null : node.id;
            renderDynamicSvg();
            renderInspector();
          }
        });

        nodeLayer.append(g);
      }
    };

    const renderInspector = () => {
      const node = shownNodes.find(n => n.id === selectedNodeId);
      if (!node) { inspector.hidden = true; inspector.replaceChildren(); return; }
      inspector.hidden = false;
      inspector.replaceChildren();

      const top = htmlEl('div', undefined, 'pg-insp-head');
      const badge = htmlEl('span', node.planned ? 'SKETCHED' : NODE_BADGES[node.kind], 'pg-badge');
      badge.style.color = NODE_ACCENTS[node.kind];
      badge.style.borderColor = `${NODE_ACCENTS[node.kind]}55`;
      top.append(badge, htmlEl('strong', node.label, 'pg-insp-name'), htmlEl('span', node.role, 'pg-insp-role'));

      if (node.blockId) {
        const jump = htmlEl('button', 'Open dossier →', 'pg-btn pg-btn-sm'); jump.type = 'button';
        jump.addEventListener('click', () => options.onOpenBlock(node.blockId!));
        top.append(jump);
      }
      const close = htmlEl('button', '×', 'pg-insp-close'); close.type = 'button'; close.setAttribute('aria-label', 'Close details');
      close.addEventListener('click', () => { selectedNodeId = null; renderDynamicSvg(); renderInspector(); });
      top.append(close);
      inspector.append(top);

      if (node.swatches.length) {
        const swWrap = htmlEl('div', undefined, 'pg-swatches');
        for (const sw of node.swatches) {
          const pill = htmlEl('span', undefined, 'pg-swatch-pill');
          const dot = htmlEl('i'); dot.style.background = sw.hex;
          pill.append(dot, document.createTextNode(`${sw.part}: ${sw.name}`));
          swWrap.append(pill);
        }
        inspector.append(swWrap);
      }

      if (node.want) {
        const w = htmlEl('p', undefined, 'pg-insp-want');
        w.append(htmlEl('span', 'WANTS', 'pg-mini-tag'), document.createTextNode(' ' + node.want));
        inspector.append(w);
      }
      if (node.look) inspector.append(htmlEl('p', node.look, 'pg-insp-look'));

      const related = shownEdges.filter(e => e.from === node.id || e.to === node.id);
      if (related.length) {
        const list = htmlEl('div', undefined, 'pg-insp-edges');
        for (const e of related) {
          const otherId = e.from === node.id ? e.to : e.from;
          const other = shownNodes.find(n => n.id === otherId);
          if (!other) continue;
          const row = htmlEl('div', undefined, 'pg-insp-edge');
          const tag = htmlEl('span', EDGE_NAMES[e.kind], 'pg-mini-tag');
          tag.style.color = EDGE_COLORS[e.kind];
          tag.style.borderColor = `${EDGE_COLORS[e.kind]}55`;
          const dir = e.bidirectional ? '↔' : e.from === node.id ? '→' : '←';
          row.append(tag, htmlEl('strong', `${dir} ${other.label}`), htmlEl('span', e.label ? ` — ${e.label}` : ''));
          list.append(row);
        }
        inspector.append(list);
      }
    };

    svg.addEventListener('click', e => {
      if (e.target === svg && selectedNodeId) {
        selectedNodeId = null;
        renderDynamicSvg();
        renderInspector();
      }
    });

    renderDynamicSvg();
    renderInspector();
    stage.append(svg);

    if (outer.length === 0) {
      stage.append(htmlEl('p', 'Pitch your idea in Chat — as Paige maps your cast, their wants, and where they collide, she pins everyone around you here.', 'pg-board-empty-hint'));
    }
    mainCol.append(stage, inspector);

    // ── Section 2: Ticking "Threads in motion" Tracks ──
    const threadsSec = htmlEl('section', undefined, 'pg-board-sec');
    threadsSec.append(htmlEl('h4', 'Threads in Motion', 'pg-sec-label'));
    if (!graph.threads.length) {
      threadsSec.append(htmlEl('p', weighed !== blocks ? 'Things are moving behind the scenes. You’ll find out as you play.' : 'Once the Scenario settles, the 2–3 active pressures moving behind the scenes show up here as step-by-step tracks.', 'pg-board-muted'));
    } else {
      const tracks = htmlEl('div', undefined, 'pg-tracks');
      graph.threads.forEach((thread, idx) => {
        const card = htmlEl('div', undefined, 'pg-track-card');
        const thHead = htmlEl('div', undefined, 'pg-track-head');
        thHead.append(htmlEl('span', `0${idx + 1}`, 'pg-track-num'), htmlEl('strong', thread.title, 'pg-track-title'));
        card.append(thHead);
        const lane = htmlEl('div', undefined, 'pg-track-steps');
        thread.steps.forEach((step, sIdx) => {
          const stop = htmlEl('div', undefined, `pg-track-step${sIdx === 0 ? ' pg-step-now' : ''}`);
          const stepLabel = sIdx === 0 ? '01 · NOW' : `0${sIdx + 1} · ${sIdx === 1 ? 'NEXT' : 'THEN'}`;
          stop.append(htmlEl('span', stepLabel, 'pg-step-tag'), htmlEl('span', step, 'pg-step-text'));
          lane.append(stop);
        });
        card.append(lane);
        tracks.append(card);
      });
      threadsSec.append(tracks);
    }

    // ── Section 3: Visual Card Weight & Cast Meter ──
    const meterSec = htmlEl('section', undefined, 'pg-board-sec');
    meterSec.append(htmlEl('h4', 'Card Weight & Cast Roster', 'pg-sec-label'), renderWeightMeter(weighed));
    sideCol.append(threadsSec, meterSec);
    bodyGrid.append(mainCol, sideCol);
    root.append(bodyGrid);
  }

  return { root, render: draw };
}

const booleanFalse = () => false;

function clientToSvg(svg: SVGSVGElement, clientX: number, clientY: number): { x: number; y: number } {
  const ctm = svg.getScreenCTM?.();
  if (ctm && typeof svg.createSVGPoint === 'function') {
    const pt = svg.createSVGPoint();
    pt.x = clientX; pt.y = clientY;
    const out = pt.matrixTransform(ctm.inverse());
    return { x: out.x, y: out.y };
  }
  const rect = svg.getBoundingClientRect();
  const vb = svg.viewBox.baseVal;
  const w = vb?.width || 740, h = vb?.height || 490;
  return {
    x: rect.width ? ((clientX - rect.left) / rect.width) * w : w / 2,
    y: rect.height ? ((clientY - rect.top) / rect.height) * h : h / 2,
  };
}

/** Visual segmented token budget + cast size gauge (used on both Board and Notebook's Make section). */
export function renderWeightMeter(blocks: Block[]): HTMLElement {
  const box = htmlEl('div', undefined, 'pg-meter-card');
  const size = cardSize(blocks);
  const total = size.always + Math.max(0, size.people) + Math.max(0, size.lore);
  const budgetCap = Math.max(6000, total);
  const pct = (n: number) => `${Math.min(100, Math.max(n > 0 ? 3 : 0, (n / budgetCap) * 100)).toFixed(1)}%`;
  const fmt = (n: number) => n >= 1000 ? `${(n / 1000).toFixed(1).replace(/\.0$/, '')}k` : String(n);

  const barWrap = htmlEl('div', undefined, 'pg-meter-bar-wrap');
  const bar = htmlEl('div', undefined, 'pg-meter-bar');
  if (size.always > 0) { const s = htmlEl('span', undefined, 'pg-seg-always'); s.style.width = pct(size.always); s.title = `Always on: ~${size.always} tokens`; bar.append(s); }
  if (size.people > 0) { const s = htmlEl('span', undefined, 'pg-seg-people'); s.style.width = pct(size.people); s.title = `People (when triggered): ~${size.people} tokens`; bar.append(s); }
  if (size.lore > 0) { const s = htmlEl('span', undefined, 'pg-seg-lore'); s.style.width = pct(size.lore); s.title = `Lore (when triggered): ~${size.lore} tokens`; bar.append(s); }
  barWrap.append(bar);

  const markPct = Math.min(98, (6000 / budgetCap) * 100);
  const marker = htmlEl('div', '6k comfort line', 'pg-meter-mark');
  marker.style.transform = markPct > 80 ? 'translateX(-100%)' : markPct < 20 ? 'none' : 'translateX(-50%)';
  marker.style.left = `${markPct.toFixed(1)}%`;
  barWrap.style.setProperty('--pg-cap', marker.style.left);
  barWrap.append(marker);
  box.append(barWrap);

  const stats = htmlEl('div', undefined, 'pg-meter-stats');
  const stat = (cls: string, label: string, val: string) => {
    const el = htmlEl('span', undefined, `pg-meter-stat ${cls}`);
    el.append(htmlEl('i'), htmlEl('strong', val), document.createTextNode(` ${label}`));
    return el;
  };
  stats.append(
    stat('pg-st-always', 'always on', `~${fmt(size.always)}`),
    stat('pg-st-people', 'when people come up', `${size.people < 0 ? "" : "+"}${fmt(size.people)}`),
    stat('pg-st-lore', 'lore on trigger', `${size.lore < 0 ? "" : "+"}${fmt(size.lore)}`),
  );
  box.append(stats);
  if (size.pairs) {
    const examples = htmlEl('div', undefined, 'pg-scenes');
    const scene = (label: string, n: number) => {
      const cell = htmlEl('div');
      cell.append(htmlEl('strong', '~' + fmt(n)), htmlEl('span', label));
      examples.append(cell);
    };
    scene('Quiet', size.always);
    if (size.pairs > 2) scene('Two largest', size.two!);
    scene('Full cast', size.always + size.people);
    box.append(examples, htmlEl('div', 'Estimated card tokens, before extra lore. Each active Long replaces its Short.', 'pg-note'));
  }

  const leads = blocks.filter(b => b.type === 'Main character').length;
  const sides = blocks.filter(b => b.type === 'Side character').length;
  const loreCount = blocks.filter(b => LORE_TYPES.includes(b.type) || b.type === 'Lore').length;
  const greetings = blocks.filter(b => b.type === 'First message' && b.keep !== false).length;

  const roster = htmlEl('div', undefined, 'pg-roster-pills');
  for (const [count, one, many] of [
    [blocks.filter(b => b.type === 'Narrator').length, 'narrator', 'narrators'],
    [leads, 'lead', 'leads'],
    [sides, 'side character', 'side cast'],
    [loreCount, 'world piece', 'world pieces'],
    [greetings, 'greeting', 'greetings'],
  ] as [number, string, string][]) {
    if (!count) continue;
    roster.append(htmlEl('span', `${count} ${count === 1 ? one : many}`, 'pg-roster-pill'));
  }
  box.append(roster);

  const check = castCheck(blocks);
  if (check) {
    const warn = htmlEl('div', castLine(check), check.keep && !check.heavy ? 'pg-note' : 'pg-meter-warn');
    box.append(warn);
  }
  return box;
}
