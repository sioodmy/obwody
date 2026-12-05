import { useEffect, useRef, useState } from 'react';

// A silent 42 s excerpt starting at 00:25. The uploader marks the footage CC0.
// https://archive.org/details/subway-surfers-2024-gameplay-4-k-9x-16-no-copyright-1
const src = new URL('./media/subway-surfers.webm', import.meta.url).href;

export function Gameplay({time,playing}:{time:number;playing:boolean}) {
  const ref = useRef<HTMLVideoElement>(null);
  const [ready,setReady] = useState(false);
  const [failed,setFailed] = useState(false);
  useEffect(()=>{
    const video=ref.current;
    if (!video || !ready || !Number.isFinite(video.duration) || !video.duration) return;
    const target=time%video.duration;
    if (Math.abs(video.currentTime-target)>(playing?0.35:0.05)) video.currentTime=target;
  },[time,ready,playing]);

  useEffect(()=>{
    const video=ref.current;
    if (!video || !ready || !playing) return;
    let active=true;
    video.play().catch(err=>{if(active && err.name!=='AbortError')setFailed(true);});
    return ()=>{active=false;video.pause();};
  },[ready,playing]);

  return <aside className="film-gameplay" aria-label="Gameplay Subway Surfers">
    {failed ? <span>Gameplay niedostępny</span> : <video src={src} ref={ref} muted playsInline loop
      disablePictureInPicture onLoadedMetadata={()=>setReady(true)} onError={()=>setFailed(true)} />}
  </aside>;
}
