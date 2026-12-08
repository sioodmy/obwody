/// <reference types="vite/client" />
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import katex from 'katex';
import { describe, expect, it } from 'vitest';
import { chapters } from '../src/components/Docs/course/lessons';
import { FilmDrawing } from '../src/components/Docs/course/films/FilmDrawing';
import { films } from '../src/components/Docs/course/films/storyboards';
import timings from '../src/components/Docs/course/films/audio/timings.json';
import wordTimings from '../src/components/Docs/course/films/audio/words.json';

describe('Filmy do zagadnień', () => {
  it('gives each topic a storyboard, a voice track, word onsets, pauses and strictly increasing sentence cues', () => {
    const tracks = import.meta.glob('../src/components/Docs/course/films/audio/*.mp3', { query: '?url' });
    const ids = chapters.flatMap(chapter => chapter.topics.map(topic => topic.id)).sort();
    expect(Object.keys(films).sort()).toEqual(ids);
    expect(Object.keys(timings).sort()).toEqual(ids);
    expect(Object.keys(wordTimings).sort()).toEqual(ids);
    for (const [id, scenes] of Object.entries(films)) {
      expect(tracks['../src/components/Docs/course/films/audio/' + id + '.mp3'], id).toBeDefined();
      const cues = timings[id as keyof typeof timings];
      const wordsPerScene = wordTimings[id as keyof typeof wordTimings];
      expect(cues).toHaveLength(scenes.length);
      expect(wordsPerScene).toHaveLength(scenes.length);
      expect(wordsPerScene[0][0][0], `${id} lead-in`).toBeGreaterThanOrEqual(250);
      let previous = 0;
      for (const [i, scene] of scenes.entries()) {
        const sentences = scene.caption.split(/(?<=[.!?])\s+/u);
        expect(cues[i]).toHaveLength(sentences.length);
        expect(wordsPerScene[i]).toHaveLength(sentences.length);
        for (const [sIdx, end] of cues[i].entries()) {
          expect(end).toBeGreaterThan(previous);
          previous = end;
          const words = sentences[sIdx].split(/\s+/);
          expect(wordsPerScene[i][sIdx]).toHaveLength(words.length);
        }
        if (i < scenes.length - 1) {
          const lastEndMs = cues[i][cues[i].length - 1] * 1000;
          const lastSentenceOnsets = wordsPerScene[i][wordsPerScene[i].length - 1];
          const lastWordStartMs = lastSentenceOnsets[lastSentenceOnsets.length - 1];
          expect(lastEndMs - lastWordStartMs, `${id}[${i}] scene-end pause`).toBeGreaterThanOrEqual(900);
        }
      }
    }
  });

  it('keeps all film captions in clean spoken Polish without digits, symbols, abbreviations or em dashes', () => {
    for (const [id, scenes] of Object.entries(films)) {
      for (const [i, scene] of scenes.entries()) {
        const caption = scene.caption;
        expect(caption, `${id}[${i}]`).not.toContain('—');
        expect(caption, `${id}[${i}]`).toMatch(/^[a-ząćęłńóśźżA-ZĄĆĘŁŃÓŚŹŻ.,?! ]+$/);
        expect(caption, `${id}[${i}]`).not.toMatch(/  |\s[.,?!]/);
        expect(caption, `${id}[${i}]`).not.toMatch(/\b(?:np|tzn|ok|itp|itd|m\.in|pkt|ryc|rys)\./i);
      }
    }
  });

  it('renders every film equation cleanly with KaTeX and without raw ASCII/Unicode hacks', () => {
    for (const [id, scenes] of Object.entries(films)) {
      for (const [i, scene] of scenes.entries()) {
        expect(scene.equation, `${id}[${i}] raw unicode/matrix`).not.toMatch(/[₀-₉²³⁺⁻½⅔]|\[\[/);
        const html = katex.renderToString(scene.equation, {
          displayMode: false,
          throwOnError: true,
          strict: false,
        });
        expect(html, `${id}[${i}] katex`).not.toContain('katex-error');
      }
    }
  });

  it('renders every film SVG drawing in SSR without throws or raw underscores inside text labels', () => {
    for (const [id, scenes] of Object.entries(films)) {
      for (const [i, scene] of scenes.entries()) {
        const markup = renderToStaticMarkup(
          React.createElement(FilmDrawing, { drawing: scene.drawing, progress: 0.5 })
        );
        expect(markup, `${id}[${i}]`).toContain('<svg');
        const strippedTags = markup.replace(/<tspan[^>]*>/g, '').replace(/<\/tspan>/g, '');
        const textNodes = strippedTags.match(/<text[^>]*>[\s\S]*?<\/text>/g) ?? [];
        for (const node of textNodes) {
          expect(node, `${id}[${i}] ${node}`).not.toMatch(/[A-Za-z0-9]_[A-Za-z0-9]/);
        }
      }
    }
  });
});
