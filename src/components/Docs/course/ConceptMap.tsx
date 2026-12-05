import { useState } from 'react';
import { SectionHeading } from '../DocsPrimitives';
import { buildDocsHash } from '../docsRoute';
import { connections, lectureSources, mapNodes, topicIndex, type MapId } from './lectureIndex';

function TopicLink({ id }: { id: string }) {
  const topic = topicIndex.get(id)!;
  return <a href={buildDocsHash(topic.chapter, id)}>{topic.title}</a>;
}

export function ConceptMap({ onSelectSection }: { onSelectSection: (id: string) => void }) {
  const [selected, setSelected] = useState<MapId>('impedancja');
  const links = connections.filter(([a,b]) => a === selected || b === selected);
  const related = new Set(links.map(([a,b]) => a === selected ? b : a));

  return <>
    <SectionHeading id="graf" pageId="mapa-pojec" onSelectSection={onSelectSection}>Połączenia między pojęciami</SectionHeading>
    <p>Wybierz pojęcie na grafie, żeby wyróżnić jego połączenia. Pod grafem znajdziesz objaśnienie każdego związku i odnośniki do lekcji.</p>
    <div className="concept-map-scroll" role="region" aria-label="Graf pojęć" tabIndex={0}>
      <div className="concept-map">
        <svg viewBox="0 0 640 480" preserveAspectRatio="none" aria-hidden="true">
          {connections.map(([a,b]) => {
            const from = mapNodes.find(n => n.id === a)!;
            const to = mapNodes.find(n => n.id === b)!;
            return <line key={a+b} x1={from.x} x2={to.x} y1={from.y} y2={to.y} className={a === selected || b === selected ? 'connected' : ''}/>;
          })}
        </svg>
        {mapNodes.map(node => <button key={node.id} type="button" className={related.has(node.id) ? 'related' : ''}
          aria-pressed={selected === node.id} onClick={() => setSelected(node.id)}
          style={{left: node.x/640*100+'%', top: node.y/480*100+'%'}}>{node.label}</button>)}
      </div>
    </div>
    <section className="concept-detail" aria-live="polite">
      <h3><TopicLink id={selected}/></h3>
      <ul>{links.map(([a,b,reason]) => <li key={a+b}>{reason} <TopicLink id={a === selected ? b : a}/></li>)}</ul>
    </section>
    <SectionHeading id="wyklady" pageId="mapa-pojec" onSelectSection={onSelectSection}>Lekcje według materiałów z wykładów</SectionHeading>
    {lectureSources.map(source => <section key={source.title} className="lecture-index"><h3>{source.title}</h3>
      <p>{source.source}</p><dl>{source.readings.map(([pages,...ids]) => <div key={pages}>
        <dt>s. {pages}</dt><dd>{ids.map(id => <TopicLink key={id} id={id}/>)}</dd>
      </div>)}</dl></section>)}
  </>;
}
