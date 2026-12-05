import { useMemo } from 'react';

// Nie przenoś jednoliterowego przyimka na koniec frazy.
function phrases(words: string[]) {
  const starts = [0];
  let length = 0;
  for (let i=0; i<words.length; i++) {
    const count = i-starts[starts.length-1];
    if (count >= 2 && words[i-1].length > 1 &&
        (length+words[i].length > 33 || count >= 5 || /[,;:]$/.test(words[i-1]))) {
      starts.push(i);
      length = 0;
    }
    length += words[i].length+1;
  }
  return starts;
}

export function KaraokeCaptions({sentence, onsets, time}: {
  sentence:string; onsets:number[]; time:number;
}) {
  const words = useMemo(()=>sentence.split(/\s+/),[sentence]);
  const breaks = useMemo(()=>phrases(words),[words]);
  const next = onsets.findIndex(ms=>ms>time*1000);
  const active = next === -1 ? words.length-1 : next-1;
  const start = breaks.filter(i=>i<=active).at(-1) ?? 0;
  const stop = breaks.find(i=>i>start) ?? words.length;
  return <div className="film-captions" lang="pl">
    <span className="film-transcript">{sentence}</span>
    <div key={sentence+start} className="film-caption-phrase" aria-hidden="true">
      {words.slice(start,stop).map((word,i)=><span key={start+i} className="film-caption-word"
        data-phase={start+i===active?'active':start+i<active?'past':'next'}>{word}</span>)}
    </div>
  </div>;
}
