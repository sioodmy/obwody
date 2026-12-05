import { useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { Move, RotateCcw } from 'lucide-react';
import { SectionHeading } from '../DocsPrimitives';
import { buildDocsHash } from '../docsRoute';
import { connections, lectureSources, mapNodes, topicIndex, type MapId } from './lectureIndex';

const WIDTH = 900;
const HEIGHT = 560;
const PAD_X = 80;
const PAD_Y = 28;

type Point = { x: number; y: number };
type DragState = {
  id: MapId;
  pointerId: number;
  startX: number;
  startY: number;
  origin: Point;
  moved: boolean;
};

const initialPositions = Object.fromEntries(
  mapNodes.map(({ id, x, y }) => [id, { x, y }])
) as Record<MapId, Point>;

const nodeOrder = new Map(mapNodes.map((node, index) => [node.id, index]));
const degree = new Map<MapId, number>(mapNodes.map(node => [node.id, 0]));
for (const [a, b] of connections) {
  degree.set(a, degree.get(a)! + 1);
  degree.set(b, degree.get(b)! + 1);
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

function TopicLink({ id }: { id: string }) {
  const topic = topicIndex.get(id)!;
  return <a href={buildDocsHash(topic.chapter, id)}>{topic.title}</a>;
}

export function ConceptMap({ onSelectSection }: { onSelectSection: (id: string) => void }) {
  const [selected, setSelected] = useState<MapId>('impedancja');
  const [positions, setPositions] = useState<Record<MapId, Point>>(initialPositions);
  const [dragging, setDragging] = useState<MapId | null>(null);
  const canvas = useRef<HTMLDivElement>(null);
  const drag = useRef<DragState | null>(null);

  const links = connections.filter(([a, b]) => a === selected || b === selected);
  const related = new Set<MapId>();
  for (const [a, b] of links) related.add(a === selected ? b : a);

  const edges = useMemo(() => connections.map(([a, b, reason]) => {
    const from = positions[a];
    const to = positions[b];
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const length = Math.hypot(dx, dy) || 1;
    const bend = ((nodeOrder.get(a)! + nodeOrder.get(b)!) % 2 ? 1 : -1) * Math.min(28, length * 0.08);
    const cx = (from.x + to.x) / 2 - (dy / length) * bend;
    const cy = (from.y + to.y) / 2 + (dx / length) * bend;
    return {
      a, b, reason,
      path: `M${from.x.toFixed(1)} ${from.y.toFixed(1)} Q${cx.toFixed(1)} ${cy.toFixed(1)} ${to.x.toFixed(1)} ${to.y.toFixed(1)}`,
    };
  }), [positions]);

  function startDrag(event: ReactPointerEvent<HTMLButtonElement>, id: MapId) {
    if (event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    const origin = positions[id];
    drag.current = {
      id, pointerId: event.pointerId, startX: event.clientX, startY: event.clientY,
      origin: { ...origin }, moved: false,
    };
    setDragging(id);
  }

  function moveDrag(event: ReactPointerEvent<HTMLButtonElement>) {
    const state = drag.current;
    if (!state || state.pointerId !== event.pointerId) return;
    const dx = event.clientX - state.startX;
    const dy = event.clientY - state.startY;
    if (!state.moved && Math.hypot(dx, dy) < 4) return;
    state.moved = true;
    const rect = canvas.current?.getBoundingClientRect();
    if (!rect) return;
    const x = clamp(state.origin.x + dx / rect.width * WIDTH, PAD_X, WIDTH - PAD_X);
    const y = clamp(state.origin.y + dy / rect.height * HEIGHT, PAD_Y, HEIGHT - PAD_Y);
    setPositions(previous => {
      const point = previous[state.id];
      if (point.x === x && point.y === y) return previous;
      return { ...previous, [state.id]: { x, y } };
    });
  }

  function endDrag(event: ReactPointerEvent<HTMLButtonElement>) {
    const state = drag.current;
    if (!state || state.pointerId !== event.pointerId) return;
    drag.current = null;
    setDragging(null);
    setSelected(state.id);
  }

  function resetLayout() {
    setPositions(initialPositions);
    setDragging(null);
  }

  return <>
    <SectionHeading id="graf" pageId="mapa-pojec" onSelectSection={onSelectSection}>Połączenia między pojęciami</SectionHeading>
    <p>Chwyć węzeł i przeciągnij go, żeby ułożyć graf po swojemu. Kliknięcie wyróżni sąsiedztwo pojęcia, a pod grafem znajdziesz objaśnienie każdego związku.</p>
    <div className="concept-map-shell">
      <div className="concept-map-bar">
        <span><Move size={14} aria-hidden="true"/> Przeciągaj węzły. Kliknięcie pokazuje połączenia.</span>
        <button type="button" onClick={resetLayout}><RotateCcw size={13} aria-hidden="true"/> Przywróć układ</button>
      </div>
      <div className="concept-map-scroll" role="region" aria-label="Interaktywny graf pojęć" tabIndex={0}>
        <div className="concept-map" ref={canvas}>
          <svg className="concept-map-edges" viewBox={`0 0 ${WIDTH} ${HEIGHT}`} preserveAspectRatio="none" aria-hidden="true">
            {edges.map(({ a, b, path }) => <path key={a + b} d={path}
              className={a === selected || b === selected ? 'is-active' : 'is-dim'}/>)}
          </svg>
          {mapNodes.map(node => {
            const point = positions[node.id];
            const isSelected = node.id === selected;
            const isRelated = related.has(node.id);
            const classes = ['concept-map-node',
              isSelected && 'is-selected',
              isRelated && 'is-related',
              !isSelected && !isRelated && 'is-dimmed',
              dragging === node.id && 'is-dragging',
            ].filter(Boolean).join(' ');
            const size = 8 + Math.min(degree.get(node.id)!, 4) * 1.1;
            return <button key={node.id} type="button" className={classes}
              style={{ left: point.x / WIDTH * 100 + '%', top: point.y / HEIGHT * 100 + '%' }}
              aria-pressed={isSelected}
              aria-label={`${node.label}: przeciągnij, aby przenieść; kliknij, aby wyróżnić połączenia`}
              onPointerDown={event => startDrag(event, node.id)}
              onPointerMove={moveDrag}
              onPointerUp={endDrag}
              onPointerCancel={endDrag}
              onClick={() => setSelected(node.id)}>
              <span className="concept-node-dot" style={{ width: size, height: size }} aria-hidden="true"/>
              <span className="concept-node-label">{node.label}</span>
            </button>;
          })}
        </div>
      </div>
    </div>
    <section className="concept-detail" aria-live="polite">
      <h3><TopicLink id={selected}/></h3>
      <ul>{links.map(([a, b, reason]) => <li key={a + b}>{reason} <TopicLink id={a === selected ? b : a}/></li>)}</ul>
    </section>
    <SectionHeading id="wyklady" pageId="mapa-pojec" onSelectSection={onSelectSection}>Lekcje według materiałów z wykładów</SectionHeading>
    {lectureSources.map(source => <section key={source.title} className="lecture-index"><h3>{source.title}</h3>
      <p>{source.source}</p><dl>{source.readings.map(([pages, ...ids]) => <div key={pages}>
        <dt>s. {pages}</dt><dd>{ids.map(id => <TopicLink key={id} id={id}/>)}</dd>
      </div>)}</dl></section>)}
  </>;
}
