/// <reference types="vite/client" />
import { describe, expect, it } from 'vitest';
import { chapters } from '../src/components/Docs/course/lessons';
import { films } from '../src/components/Docs/course/films/storyboards';
import timings from '../src/components/Docs/course/films/audio/timings.json';

describe('Filmy do zagadnień',()=>{
  it('gives each topic a storyboard, a voice track and strictly increasing sentence cues',()=>{
    const tracks=import.meta.glob("../src/components/Docs/course/films/audio/*.mp3", {query:"?url"});
    const ids=chapters.flatMap(chapter=>chapter.topics.map(topic=>topic.id)).sort();
    expect(Object.keys(films).sort()).toEqual(ids);
    expect(Object.keys(timings).sort()).toEqual(ids);
    for(const [id,scenes] of Object.entries(films)) {
      expect(tracks['../src/components/Docs/course/films/audio/'+id+'.mp3'],id).toBeDefined();
      const cues=timings[id as keyof typeof timings];
      expect(cues).toHaveLength(scenes.length);
      let previous=0;
      for(const [i,scene] of scenes.entries()) {
        expect(cues[i]).toHaveLength(scene.caption.split(/(?<=[.!?])\s+/u).length);
        for(const end of cues[i]) {
          expect(end).toBeGreaterThan(previous);
          previous=end;
        }
      }
    }
  });
});
