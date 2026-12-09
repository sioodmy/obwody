import React, { useMemo } from 'react';
import type { StepDiagram, StepDiagramBranch, StepDiagramNode } from '../../engine/solver/types';

interface StepCircuitDiagramProps {
  diagram: StepDiagram;
}

interface PlacedElement {
  branch: StepDiagramBranch;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  mx: number;
  my: number;
  vertical: boolean;
  /** Direction along the rendered segment: +1 means fromNode is at (x1,y1), -1 means fromNode is at (x2,y2) */
  forward: boolean;
}

interface Chain {
  startNode: number;
  endNode: number;
  /** Ordered sequence of (branch, dir=+1 means branch.u -> branch.v along chain start->end) */
  edges: Array<{ branch: StepDiagramBranch; dir: 1 | -1 }>;
  avgHintX: number;
}

function getStrokeColor(hl: StepDiagramBranch['highlight']): string {
  switch (hl) {
    case 'changed':
      return 'var(--accent)';
    case 'target':
      return 'var(--teal)';
    case 'active_source':
      return 'var(--amber)';
    case 'muted':
      return 'var(--ink-faint)';
    default:
      return 'var(--ink)';
  }
}

/**
 * Extract maximal series chains between "hub" nodes (degree != 2, ground, terminals, or nodes with potential badges).
 */
function extractChains(nodes: StepDiagramNode[], branches: StepDiagramBranch[]): {
  hubIds: Set<number>;
  chains: Chain[];
} {
  const deg = new Map<number, number>();
  const inc = new Map<number, StepDiagramBranch[]>();
  for (const n of nodes) {
    deg.set(n.id, 0);
    inc.set(n.id, []);
  }
  for (const b of branches) {
    deg.set(b.fromNode, (deg.get(b.fromNode) ?? 0) + 1);
    deg.set(b.toNode, (deg.get(b.toNode) ?? 0) + 1);
    inc.set(b.fromNode, [...(inc.get(b.fromNode) ?? []), b]);
    inc.set(b.toNode, [...(inc.get(b.toNode) ?? []), b]);
  }

  const hubIds = new Set<number>();
  for (const n of nodes) {
    const d = deg.get(n.id) ?? 0;
    if (d !== 2 || n.isGround || n.isTerminalA || n.isTerminalB || n.potentialBadge) {
      hubIds.add(n.id);
    }
  }
  // If pure single loop (all nodes deg 2 and no ground), pick 2 hubs (leftmost & rightmost / bottom)
  if (hubIds.size === 0 && nodes.length >= 2) {
    hubIds.add(nodes[0].id);
    hubIds.add(nodes[Math.floor(nodes.length / 2)].id);
  }

  const visitedBranch = new Set<string>();
  const chains: Chain[] = [];

  for (const startHub of hubIds) {
    for (const firstBr of inc.get(startHub) ?? []) {
      if (visitedBranch.has(firstBr.id)) continue;
      visitedBranch.add(firstBr.id);

      const edges: Array<{ branch: StepDiagramBranch; dir: 1 | -1 }> = [];
      let curDir: 1 | -1 = firstBr.fromNode === startHub ? 1 : -1;
      let curNode = curDir === 1 ? firstBr.toNode : firstBr.fromNode;
      edges.push({ branch: firstBr, dir: curDir });

      while (!hubIds.has(curNode)) {
        const nextBr = (inc.get(curNode) ?? []).find((b) => !visitedBranch.has(b.id));
        if (!nextBr) break;
        visitedBranch.add(nextBr.id);
        curDir = nextBr.fromNode === curNode ? 1 : -1;
        curNode = curDir === 1 ? nextBr.toNode : nextBr.fromNode;
        edges.push({ branch: nextBr, dir: curDir });
      }

      const hintXs = edges.map((e) => e.branch.hintX).filter((v): v is number => v !== undefined);
      const avgHintX = hintXs.length > 0 ? hintXs.reduce((a, b) => a + b, 0) / hintXs.length : 0;
      chains.push({ startNode: startHub, endNode: curNode, edges, avgHintX });
    }
  }

  return { hubIds, chains };
}

/**
 * Clean, deterministic planar layout for any StepDiagram:
 * - Bottom reference rail (ground / terminal B)
 * - Top main nodes spaced cleanly left-to-right
 * - Parallel vertical chains between top & bottom spread into tidy columns
 * - Horizontal chains between adjacent top hubs run along the top bus
 * - Non-adjacent top hubs route cleanly above the top rail
 */
function layoutDiagram(diagram: StepDiagram) {
  const { nodes, branches } = diagram;
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));

  const { hubIds, chains } = extractChains(nodes, branches);
  const hubs = Array.from(hubIds)
    .map((id) => nodeMap.get(id))
    .filter((n): n is StepDiagramNode => Boolean(n));

  // Identify bottom reference rail hub (prefer ground -> terminal B -> max hintY)
  let bottomHub =
    hubs.find((n) => n.isGround) ??
    hubs.find((n) => n.isTerminalB) ??
    [...hubs].sort((a, b) => (b.hintY ?? 0) - (a.hintY ?? 0))[0];

  const topHubs = hubs
    .filter((n) => n.id !== bottomHub?.id)
    .sort((a, b) => {
      if (a.isTerminalA && !b.isTerminalA) return -1;
      if (b.isTerminalA && !a.isTerminalA) return 1;
      const dx = (a.hintX ?? 0) - (b.hintX ?? 0);
      if (Math.abs(dx) > 5) return dx;
      return a.id - b.id;
    });

  // Fallback if only 1 hub exists
  if (!bottomHub) {
    return {
      width: 320,
      height: 150,
      wires: [] as Array<{ x1: number; y1: number; x2: number; y2: number }>,
      elements: [] as PlacedElement[],
      nodeDots: [] as Array<{ node: StepDiagramNode; x: number; y: number; showGround?: boolean }>,
      meshBadges: [] as Array<{ x: number; y: number; label: string; color: string }>,
    };
  }

  // Separate vertical chains (touching bottomHub) vs horizontal chains (between topHubs)
  const verticalChainsByTop = new Map<number, Chain[]>();
  for (const th of topHubs) verticalChainsByTop.set(th.id, []);
  const horizChains: Chain[] = [];

  for (const ch of chains) {
    if (ch.startNode === bottomHub.id && ch.endNode !== bottomHub.id) {
      // Orient top -> bottom!
      const reversed: Chain = {
        startNode: ch.endNode,
        endNode: ch.startNode,
        edges: [...ch.edges].reverse().map((e) => ({ branch: e.branch, dir: (e.dir === 1 ? -1 : 1) as 1 | -1 })),
        avgHintX: ch.avgHintX,
      };
      const list = verticalChainsByTop.get(reversed.startNode) ?? [];
      list.push(reversed);
      verticalChainsByTop.set(reversed.startNode, list);
    } else if (ch.endNode === bottomHub.id && ch.startNode !== bottomHub.id) {
      const list = verticalChainsByTop.get(ch.startNode) ?? [];
      list.push(ch);
      verticalChainsByTop.set(ch.startNode, list);
    } else if (ch.startNode !== bottomHub.id && ch.endNode !== bottomHub.id) {
      horizChains.push(ch);
    }
  }

  // Sort vertical chains within each top hub left-to-right by hintX (sources left/right cleanly!)
  for (const [, list] of verticalChainsByTop.entries()) {
    list.sort((a, b) => {
      const dx = a.avgHintX - b.avgHintX;
      if (Math.abs(dx) > 5) return dx;
      const aSrc = a.edges.some((e) => e.branch.kind === 'voltage_source') ? -1 : 0;
      const bSrc = b.edges.some((e) => e.branch.kind === 'voltage_source') ? -1 : 0;
      return aSrc - bSrc;
    });
  }

  // Compute column x-positions for every vertical chain and every top hub!
  const COL_GAP = 104;
  const PAD_X = 62;
  const maxVertLen = Math.max(
    1,
    ...Array.from(verticalChainsByTop.values()).flatMap((list) => list.map((c) => c.edges.length))
  );
  const TOP_Y = horizChains.length > 1 ? 66 : 46;
  const SEG_H = maxVertLen >= 2 ? 72 : 112;
  const BOT_Y = TOP_Y + maxVertLen * SEG_H;

  // Map each topHub to a span of columns [xStart, xEnd]
  const topHubAnchorX = new Map<number, number>();
  const topHubBusSpan = new Map<number, { minX: number; maxX: number }>();
  const placedVertChains: Array<{ chain: Chain; x: number }> = [];

  let cursorX = PAD_X;
  for (let hi = 0; hi < topHubs.length; hi++) {
    const th = topHubs[hi];
    const vList = verticalChainsByTop.get(th.id) ?? [];
    if (vList.length === 0) {
      topHubAnchorX.set(th.id, cursorX);
      topHubBusSpan.set(th.id, { minX: cursorX, maxX: cursorX });
      cursorX += COL_GAP;
    } else {
      const startX = cursorX;
      for (const vc of vList) {
        placedVertChains.push({ chain: vc, x: cursorX });
        cursorX += COL_GAP;
      }
      const endX = cursorX - COL_GAP;
      topHubAnchorX.set(th.id, (startX + endX) / 2);
      topHubBusSpan.set(th.id, { minX: startX, maxX: endX });
    }
    // Add extra horizontal gap if there is a horizontal chain leaving this hub to the next hub
    if (hi < topHubs.length - 1) {
      const nextHub = topHubs[hi + 1];
      const hasBridge = horizChains.some(
        (hc) =>
          (hc.startNode === th.id && hc.endNode === nextHub.id) ||
          (hc.startNode === nextHub.id && hc.endNode === th.id)
      );
      if (hasBridge) cursorX += 24;
    }
  }

  const wires: Array<{ x1: number; y1: number; x2: number; y2: number }> = [];
  const elements: PlacedElement[] = [];
  const nodeDots: Array<{ node: StepDiagramNode; x: number; y: number; showGround?: boolean }> = [];

  // 1) Draw top horizontal rails within each hub's vertical branches
  for (const th of topHubs) {
    const span = topHubBusSpan.get(th.id);
    if (span && span.maxX > span.minX) {
      wires.push({ x1: span.minX, y1: TOP_Y, x2: span.maxX, y2: TOP_Y });
    }
    const ax = topHubAnchorX.get(th.id) ?? PAD_X;
    nodeDots.push({ node: th, x: ax, y: TOP_Y });
  }

  // 2) Draw vertical chains cleanly
  for (const { chain, x } of placedVertChains) {
    const k = chain.edges.length;
    const stepH = (BOT_Y - TOP_Y) / k;
    for (let i = 0; i < k; i++) {
      const e = chain.edges[i];
      const y1 = TOP_Y + i * stepH;
      const y2 = TOP_Y + (i + 1) * stepH;
      elements.push({
        branch: e.branch,
        x1: x,
        y1,
        x2: x,
        y2,
        mx: x,
        my: (y1 + y2) / 2,
        vertical: true,
        forward: e.dir === 1,
      });
    }
  }

  // 3) Draw horizontal chains between top hubs
  let archLevel = 0;
  for (const hc of horizChains) {
    const idxA = topHubs.findIndex((h) => h.id === hc.startNode);
    const idxB = topHubs.findIndex((h) => h.id === hc.endNode);
    const leftId = idxA <= idxB ? hc.startNode : hc.endNode;
    const rightId = idxA <= idxB ? hc.endNode : hc.startNode;
    const orientedEdges =
      idxA <= idxB
        ? hc.edges
        : [...hc.edges].reverse().map((e) => ({ branch: e.branch, dir: (e.dir === 1 ? -1 : 1) as 1 | -1 }));

    const spanL = topHubBusSpan.get(leftId);
    const spanR = topHubBusSpan.get(rightId);
    const xL = spanL ? spanL.maxX : topHubAnchorX.get(leftId) ?? PAD_X;
    const xR = spanR ? spanR.minX : topHubAnchorX.get(rightId) ?? PAD_X + COL_GAP;
    const isAdjacent = Math.abs(idxA - idxB) === 1;
    const y = isAdjacent ? TOP_Y : TOP_Y - 34 * (++archLevel);

    if (!isAdjacent) {
      wires.push({ x1: xL, y1: TOP_Y, x2: xL, y2: y });
      wires.push({ x1: xR, y1: TOP_Y, x2: xR, y2: y });
    }
    const k = orientedEdges.length;
    const stepW = (xR - xL) / k;
    for (let i = 0; i < k; i++) {
      const e = orientedEdges[i];
      const sx1 = xL + i * stepW;
      const sx2 = xL + (i + 1) * stepW;
      elements.push({
        branch: e.branch,
        x1: sx1,
        y1: y,
        x2: sx2,
        y2: y,
        mx: (sx1 + sx2) / 2,
        my: y,
        vertical: false,
        forward: e.dir === 1,
      });
    }
  }

  // 4) Draw bottom reference bus connecting all vertical columns
  const allBottomXs = placedVertChains.map((p) => p.x);
  if (allBottomXs.length > 0) {
    const minBX = Math.min(...allBottomXs);
    const maxBX = Math.max(...allBottomXs);
    if (maxBX > minBX) {
      wires.push({ x1: minBX, y1: BOT_Y, x2: maxBX, y2: BOT_Y });
    }
    const gndX = allBottomXs[Math.floor(allBottomXs.length / 2)];
    nodeDots.push({ node: bottomHub, x: gndX, y: BOT_Y, showGround: bottomHub.isGround });
  } else if (topHubs.length > 0) {
    const minX = PAD_X;
    const maxX = Math.max(PAD_X + COL_GAP, cursorX - COL_GAP);
    wires.push({ x1: minX, y1: BOT_Y, x2: maxX, y2: BOT_Y });
    nodeDots.push({ node: bottomHub, x: (minX + maxX) / 2, y: BOT_Y, showGround: bottomHub.isGround });
  }

  // 5) Compute curved mesh loop badge positions (centroids of each mesh's elements!)
  const elById = new Map(elements.map((el) => [el.branch.id, el]));
  const meshBadges: Array<{ x: number; y: number; label: string; color: string }> = [];
  if (diagram.meshes && diagram.meshes.length > 0) {
    for (const ms of diagram.meshes) {
      const mEls = ms.branchIds.map((id) => elById.get(id)).filter((e): e is PlacedElement => Boolean(e));
      if (mEls.length === 0) continue;
      const xs = mEls.map((e) => e.mx);
      const minX = Math.min(...xs);
      const maxX = Math.max(...xs);
      const cx = (minX + maxX) / 2;
      const cy = (TOP_Y + BOT_Y) / 2;
      meshBadges.push({
        x: cx,
        y: cy,
        label: ms.label,
        color: ms.color ?? 'var(--accent)',
      });
    }
  }

  const maxX = Math.max(
    260,
    ...elements.map((e) => Math.max(e.x1, e.x2) + 74),
    ...nodeDots.map((d) => d.x + 60)
  );
  const minY = Math.min(0, TOP_Y - 34 * archLevel - 28);
  const height = BOT_Y + 42 - minY;

  return {
    minY,
    width: maxX,
    height,
    wires,
    elements,
    nodeDots,
    meshBadges,
  };
}

export const StepCircuitDiagram: React.FC<StepCircuitDiagramProps> = React.memo(({ diagram }) => {
  const layout = useMemo(() => layoutDiagram(diagram), [diagram]);

  return (
    <div className="solver-diagram-card">
      <div className="solver-diagram-header">
        <span className="solver-diagram-title">{diagram.title}</span>
        <span className="solver-diagram-mode">
          {diagram.mode === 'phasor' ? 'jω' : diagram.mode === 'laplace' ? 's' : 'DC'}
        </span>
      </div>

      <svg
        className="solver-diagram-svg"
        viewBox={`0 ${layout.minY ?? 0} ${layout.width} ${layout.height}`}
        preserveAspectRatio="xMidYMid meet"
        role="img"
        aria-label={diagram.title}
      >
        {/* Connecting Wires */}
        {layout.wires.map((w, idx) => (
          <line
            key={`w_${idx}`}
            x1={w.x1}
            y1={w.y1}
            x2={w.x2}
            y2={w.y2}
            stroke="var(--ink-muted)"
            strokeWidth="1.7"
            strokeLinecap="round"
          />
        ))}

        {/* Curved Mesh Current Arrows */}
        {layout.meshBadges.map((mb, idx) => (
          <g key={`mesh_${idx}`} transform={`translate(${mb.x}, ${mb.y})`}>
            <path
              d="M -14 -7 A 16 16 0 1 1 -10 12"
              fill="none"
              stroke={mb.color}
              strokeWidth="1.6"
              strokeLinecap="round"
              opacity="0.88"
            />
            <polygon points="-14,9 -7,14 -13,17" fill={mb.color} opacity="0.92" />
            <text
              x="0"
              y="4"
              textAnchor="middle"
              fontSize="11.5"
              fontWeight="600"
              fontFamily="var(--font-mono)"
              fill={mb.color}
            >
              {mb.label}
            </text>
          </g>
        ))}

        {/* Circuit Elements */}
        {layout.elements.map((el) => {
          const { branch, x1, y1, x2, y2, mx, my, vertical, forward } = el;
          const stroke = getStrokeColor(branch.highlight);
          const sw = branch.highlight && branch.highlight !== 'none' ? 2.05 : 1.65;

          // Compute rotation so symbol local -x -> +x goes from (x1,y1) -> (x2,y2)
          const baseAngle = vertical ? 90 : 0;
          // For sources, local arrow points -x -> +x (fromNode -> toNode), so flip 180 if !forward
          const symAngle =
            branch.kind === 'voltage_source' || branch.kind === 'current_source' || branch.kind === 'dep_v' || branch.kind === 'dep_i'
              ? (forward ? baseAngle : baseAngle + 180)
              : baseAngle;

          // Lead wires from endpoints to symbol body (body spans ±20px)
          const bodyHalf = branch.kind === 'capacitor' ? 5 : branch.kind === 'open' ? 12 : 18;
          const lead1 = vertical
            ? { x1, y1, x2: mx, y2: my - bodyHalf }
            : { x1, y1, x2: mx - bodyHalf, y2: my };
          const lead2 = vertical
            ? { x1: mx, y1: my + bodyHalf, x2, y2 }
            : { x1: mx + bodyHalf, y1: my, x2, y2 };

          // Label placement (to the right of vertical elements, above horizontal elements)
          const labelX = vertical ? mx + 22 : mx;
          const labelY = vertical ? my - 2 : my - 18;
          const subY = vertical ? my + 11 : my + 24;
          const anchor: 'start' | 'middle' = vertical ? 'start' : 'middle';

          // Target current arrow indicator
          const showCurrArrow = Boolean(branch.currentArrow);
          // Effective arrow direction along (x1,y1)->(x2,y2)
          const arrowGoesForward = showCurrArrow
            ? (forward ? branch.currentArrow!.dir === 1 : branch.currentArrow!.dir === -1)
            : true;

          return (
            <g key={branch.id}>
              {/* Highlight halo for newly simplified / target elements */}
              {(branch.highlight === 'changed' || branch.highlight === 'target') && (
                <rect
                  x={mx - 22}
                  y={my - 22}
                  width="44"
                  height="44"
                  rx="8"
                  fill={branch.highlight === 'changed' ? 'var(--accent-soft)' : 'rgba(15, 118, 110, 0.11)'}
                />
              )}

              {/* Leads */}
              <line x1={lead1.x1} y1={lead1.y1} x2={lead1.x2} y2={lead1.y2} stroke={stroke} strokeWidth={sw} />
              <line x1={lead2.x1} y1={lead2.y1} x2={lead2.x2} y2={lead2.y2} stroke={stroke} strokeWidth={sw} />

              {/* Symbol body */}
              <g transform={`translate(${mx}, ${my}) rotate(${symAngle})`}>
                {(branch.kind === 'resistor' || branch.kind === 'impedance' || branch.kind === 'load') && (
                  <rect
                    x="-18"
                    y="-7"
                    width="36"
                    height="14"
                    rx="2"
                    fill={branch.kind === 'impedance' ? 'var(--accent-soft)' : 'var(--bg-surface-solid)'}
                    stroke={stroke}
                    strokeWidth={sw}
                  />
                )}

                {branch.kind === 'inductor' && (
                  <path
                    d="M -18 0 A 6 6 0 0 1 -6 0 A 6 6 0 0 1 6 0 A 6 6 0 0 1 18 0"
                    fill="none"
                    stroke={stroke}
                    strokeWidth={sw + 0.15}
                  />
                )}

                {branch.kind === 'capacitor' && (
                  <>
                    <line x1="-5" y1="-12" x2="-5" y2="12" stroke={stroke} strokeWidth={sw + 0.4} />
                    <line x1="5" y1="-12" x2="5" y2="12" stroke={stroke} strokeWidth={sw + 0.4} />
                  </>
                )}

                {branch.kind === 'voltage_source' && (
                  <>
                    <circle cx="0" cy="0" r="15" fill="var(--bg-surface-solid)" stroke={stroke} strokeWidth={sw} />
                    <line x1="-8" y1="0" x2="8" y2="0" stroke={stroke} strokeWidth="1.5" />
                    <polygon points="9,0 3,-3.5 3,3.5" fill={stroke} />
                  </>
                )}

                {branch.kind === 'current_source' && (
                  <>
                    <circle cx="0" cy="0" r="15" fill="var(--bg-surface-solid)" stroke={stroke} strokeWidth={sw} />
                    <line x1="0" y1="-15" x2="0" y2="15" stroke={stroke} strokeWidth="1.4" opacity="0.55" />
                    <line x1="-9" y1="0" x2="8" y2="0" stroke={stroke} strokeWidth="1.6" />
                    <polygon points="10,0 4,-3.5 4,3.5" fill={stroke} />
                  </>
                )}

                {(branch.kind === 'dep_v' || branch.kind === 'dep_i') && (
                  <>
                    <polygon
                      points="0,-15 15,0 0,15 -15,0"
                      fill="var(--bg-surface-solid)"
                      stroke={stroke}
                      strokeWidth={sw}
                    />
                    <line x1="-7" y1="0" x2="6" y2="0" stroke={stroke} strokeWidth="1.4" />
                    <polygon points="8,0 3,-3 3,3" fill={stroke} />
                  </>
                )}

                {branch.kind === 'open' && (
                  <>
                    <circle cx="-11" cy="0" r="2.8" fill="var(--bg-surface-solid)" stroke={stroke} strokeWidth="1.4" />
                    <circle cx="11" cy="0" r="2.8" fill="var(--bg-surface-solid)" stroke={stroke} strokeWidth="1.4" />
                    <line x1="-6" y1="-6" x2="6" y2="6" stroke="var(--danger)" strokeWidth="1.2" opacity="0.7" />
                    <line x1="-6" y1="6" x2="6" y2="-6" stroke="var(--danger)" strokeWidth="1.2" opacity="0.7" />
                  </>
                )}

                {branch.kind === 'short' && (
                  <line x1="-18" y1="0" x2="18" y2="0" stroke={stroke} strokeWidth={sw} strokeDasharray="4 3" />
                )}
              </g>

              {/* Current direction arrow for target branch */}
              {showCurrArrow && vertical && (
                <g transform={`translate(${mx - 15}, ${my})`}>
                  <line x1="0" y1="-12" x2="0" y2="12" stroke="var(--teal)" strokeWidth="1.7" />
                  {arrowGoesForward ? (
                    <polygon points="0,15 -3.5,8 3.5,8" fill="var(--teal)" />
                  ) : (
                    <polygon points="0,-15 -3.5,-8 3.5,-8" fill="var(--teal)" />
                  )}
                  <text
                    x="-6"
                    y="3"
                    textAnchor="end"
                    fontSize="10"
                    fontWeight="600"
                    fontFamily="var(--font-mono)"
                    fill="var(--teal)"
                  >
                    {branch.currentArrow!.label}
                  </text>
                </g>
              )}

              {/* Component label & value */}
              <text
                x={labelX}
                y={labelY}
                textAnchor={anchor}
                fontSize="11"
                fontWeight="600"
                fontFamily="var(--font-mono)"
                fill={stroke}
              >
                {branch.label}
              </text>
              {branch.sublabel && (
                <text
                  x={labelX}
                  y={subY}
                  textAnchor={anchor}
                  fontSize="9.8"
                  fontFamily="var(--font-mono)"
                  fill="var(--ink-muted)"
                >
                  {branch.sublabel}
                </text>
              )}
            </g>
          );
        })}

        {/* Hub node dots, ground symbol, A/B terminal rings, and MNW potential badges */}
        {layout.nodeDots.map((d, idx) => (
          <g key={`nd_${idx}`} transform={`translate(${d.x}, ${d.y})`}>
            {d.node.isTerminalA || d.node.isTerminalB ? (
              <>
                <circle r="4.5" fill="var(--bg-surface-solid)" stroke="var(--accent)" strokeWidth="2" />
                <text
                  x="0"
                  y={d.node.isTerminalB ? 16 : -10}
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight="700"
                  fontFamily="var(--font-mono)"
                  fill="var(--accent)"
                >
                  {d.node.isTerminalA ? 'A' : 'B'}
                </text>
              </>
            ) : (
              <circle r="3" fill="var(--ink)" />
            )}

            {d.showGround && (
              <g transform="translate(0, 2)">
                <line x1="0" y1="0" x2="0" y2="9" stroke="var(--ink)" strokeWidth="1.6" />
                <line x1="-10" y1="9" x2="10" y2="9" stroke="var(--ink)" strokeWidth="1.6" />
                <line x1="-6" y1="13" x2="6" y2="13" stroke="var(--ink)" strokeWidth="1.5" />
                <line x1="-2.5" y1="17" x2="2.5" y2="17" stroke="var(--ink)" strokeWidth="1.4" />
              </g>
            )}

            {d.node.potentialBadge && (
              <g transform="translate(0, -14)">
                <rect
                  x="-54"
                  y="-12"
                  width="108"
                  height="17"
                  rx="4"
                  fill="var(--accent-soft)"
                  stroke="var(--accent)"
                  strokeWidth="0.8"
                />
                <text
                  x="0"
                  y="0"
                  textAnchor="middle"
                  fontSize="9.5"
                  fontWeight="600"
                  fontFamily="var(--font-mono)"
                  fill="var(--accent)"
                >
                  {d.node.potentialBadge}
                </text>
              </g>
            )}
          </g>
        ))}
      </svg>

      {diagram.caption && <div className="solver-diagram-caption">{diagram.caption}</div>}
    </div>
  );
});
