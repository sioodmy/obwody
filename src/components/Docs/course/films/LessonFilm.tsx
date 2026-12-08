import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { Gamepad2, Pause, Play, RotateCcw, Volume2, VolumeX, X } from 'lucide-react';
import { KatexMath } from '../../../common/KatexMath';
import type { Topic } from '../lessons';
import { films } from './storyboards';
import { FilmDrawing } from './FilmDrawing';
import { Gameplay } from './Gameplay';
import { KaraokeCaptions } from './KaraokeCaptions';
import wordTimings from './audio/words.json';
import timings from './audio/timings.json';
import '../../../../styles/lesson-film.css';

const cues: Record<string,number[][]> = timings;
const words: Record<string,number[][][]> = wordTimings;
const stamp = (s:number) => Math.floor(s/60)+':'+String(Math.floor(s%60)).padStart(2,'0');

export function LessonFilm({topic, onClose}:{topic:Topic;onClose:()=>void}) {
  const dialog=useRef<HTMLDialogElement>(null);
  const audio=useRef<HTMLAudioElement>(null);
  const position=useRef(0);
  const [time,setTime]=useState(0);
  const [playing,setPlaying]=useState(true);
  const [brainrot,setBrainrot]=useState(false);
  const [muted,setMuted]=useState(false);
  const [silent,setSilent]=useState(false);
  const shots=films[topic.id];
  const ends=cues[topic.id];
  const duration=ends.at(-1)!.at(-1)!;
  const sceneIndex=ends.findIndex(scene=>time<scene.at(-1)!);
  const index=sceneIndex<0 ? shots.length-1 : sceneIndex;
  const start=index===0?0:ends[index-1].at(-1)!;
  const stop=ends[index].at(-1)!;
  const local=Math.max(0,time-start);
  const sceneSpan=Math.max(0.1,stop-start);
  const settle=index<shots.length-1?Math.min(0.65,sceneSpan*0.15):Math.min(0.45,sceneSpan*0.12);
  const progress=Math.min(1,local/Math.max(0.2,sceneSpan-settle));
  const eqReveal=Math.min(1,Math.max(0,local*1.4));
  const shot=shots[index];
  const lines=shot.caption.split(/(?<=[.!?])\s+/u);
  const next=ends[index].findIndex(end=>time<end);
  const line=next<0 ? lines.length-1 : next;
  const blend=index===0?1:Math.min(1,local/0.48);
  const ended=time>=duration;
  const source=useMemo(()=>new URL(`./audio/${topic.id}.mp3`, import.meta.url).href,[topic.id]);

  useEffect(()=>{
    const el=dialog.current!;
    el.showModal();
    return ()=>el.close();
  },[]);

  useEffect(()=>{
    const el=audio.current!;
    if (silent || !playing) return;
    let active=true;
    el.play().catch((err:DOMException)=>{
      if (!active || err.name==='AbortError') return;
      if (err.name==='NotAllowedError' && !el.muted) {
        el.muted=true;
        setMuted(true);
        el.play().catch(()=>{if(active)setSilent(true);});
      } else setSilent(true);
    });
    return ()=>{active=false;el.pause();};
  },[playing,silent]);

  // Obraz i napisy korzystają z zegara dekodera, także po przewinięciu i buforowaniu.
  useEffect(()=>{
    if (!playing) return;
    let frame=0, previous=performance.now(), lastPaint=previous-40;
    const update=(now:number)=>{
      if (now-lastPaint>=1000/30) {
        const t=Math.min(duration,silent ? position.current+(now-previous)/1000 : audio.current!.currentTime);
        position.current=t;
        setTime(t);
        previous=lastPaint=now;
        if (t>=duration) {setPlaying(false);return;}
      }
      frame=requestAnimationFrame(update);
    };
    frame=requestAnimationFrame(update);
    return ()=>cancelAnimationFrame(frame);
  },[duration,playing,silent]);

  function seek(t:number) {
    position.current=t;
    setTime(t);
    if (!silent) audio.current!.currentTime=t;
  }
  function toggle() {
    if (ended) {seek(0);setPlaying(true);}
    else setPlaying(v=>!v);
  }
  const action=ended?'Odtwórz ponownie':playing?'Wstrzymaj':'Odtwórz';
  return <dialog ref={dialog} className={"lesson-film"+(brainrot?" film-with-gameplay":"")} aria-labelledby="lesson-film-title"
    onCancel={onClose} onClick={e=>{if(e.target===dialog.current)onClose();}}
    onKeyDown={e=>{
      e.stopPropagation();
      if (e.key===' ' && !(e.target instanceof HTMLButtonElement) && !(e.target instanceof HTMLInputElement)) {
        e.preventDefault();toggle();
      }
    }}>
    <div className="film-screen">
      <header className="film-heading"><h2 id="lesson-film-title">{topic.title}</h2>
        <button type="button" aria-label="Zamknij film" onClick={onClose}><X size={19}/></button>
      </header>
      <audio ref={audio} src={source} preload="auto" muted={muted} onError={()=>setSilent(true)}
        onEnded={()=>{position.current=duration;setTime(duration);setPlaying(false);}}/>
      <div className="film-panes">
      <div className="film-stage" onClick={toggle}>
        <div className="film-grid" aria-hidden="true"/>
        <div className="film-step">Scena {index+1} z {shots.length}{shot.title ? ' · ' + shot.title : ''}</div>
        {blend<1 && <div className="film-frame" aria-hidden="true" style={{opacity:1-blend,transform:`translateY(${-9*blend}px)`}}>
          <FilmDrawing drawing={shots[index-1].drawing} progress={1}/><div className="film-equation"><KatexMath tex={shots[index-1].equation}/></div>
        </div>}
        <div className="film-frame" style={{opacity:blend,transform:`translateY(${9*(1-blend)}px)`}}>
          <FilmDrawing drawing={shot.drawing} progress={progress}/>
          <div className="film-equation" key={index} style={{opacity:0.25+0.75*eqReveal,transform:`translateY(${5*(1-eqReveal)}px)`}}>
            <KatexMath tex={shot.equation}/>
          </div>
        </div>
      </div>
      {brainrot && <Gameplay time={time} playing={playing}/>}
      </div>
      <KaraokeCaptions sentence={lines[line]} onsets={words[topic.id][index][line]} time={time}/>
      <footer className="film-controls">
        <input aria-label="Pozycja filmu" aria-valuetext={stamp(time)+' z '+stamp(duration)} type="range" min={0} max={duration} step="0.05" value={time}
          style={{'--played':time/duration*100+'%'} as CSSProperties} onChange={e=>seek(e.target.valueAsNumber)}/>
        <div className="film-transport">
          <button autoFocus type="button" onClick={toggle} aria-label={action} title={action}>{ended?<RotateCcw/>:playing?<Pause/>:<Play/>}</button>
          <span className="film-clock">{stamp(time)} / {stamp(duration)}</span>
          <button type="button" className="film-brainrot" aria-pressed={brainrot} title="Gameplay Subway Surfers obok lekcji"
            onClick={()=>setBrainrot(v=>!v)}><Gamepad2/> Brainrot</button>
          {silent?<span className="film-audio-status">Dźwięk niedostępny</span>:
          <button type="button" className="film-volume" aria-label={muted?'Włącz lektora':'Wycisz lektora'} title={muted?'Włącz lektora':'Wycisz lektora'} onClick={()=>setMuted(v=>!v)}>
            {muted?<VolumeX/>:<Volume2/>}
          </button>}
        </div>
      </footer>
    </div>
  </dialog>;
}
