import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { CoursePage, gradeQuestion } from '../src/components/Docs/course/CoursePage';
import { CourseText } from '../src/components/Docs/course/CourseText';
import { chapters } from '../src/components/Docs/course/lessons';
import { exam, practice } from '../src/components/Docs/course/questions';
import { App } from '../src/App';
import { DocsLayout } from '../src/components/Docs/DocsLayout';
import {
  DOCS_MATH_SANDBOX_PRESETS,
  DOCS_PAGES,
  DOCS_SEARCH_ITEMS,
} from '../src/components/Docs/docsConfig';
import {
  buildDocsHash,
  DEFAULT_DOCS_PAGE,
  parseAppHash,
} from '../src/components/Docs/docsRoute';
import { evaluateWorksheet } from '../src/engine/math/evaluator';
import type { MathBlock } from '../src/types/canvas';

describe('Documentation routes, SSR rendering & interactive demos', () => {
  it('App SSR renders the Dokumentacja link to #/docs', () => {
    const html = renderToString(React.createElement(App));
    expect(html).toContain('Dokumentacja');
    expect(html).toContain('href="#/docs"');
  });

  it('parseAppHash and buildDocsHash handle all route forms cleanly', () => {
    expect(parseAppHash('')).toEqual({ view: 'app' });
    expect(parseAppHash('#')).toEqual({ view: 'app' });
    expect(parseAppHash('#/')).toEqual({ view: 'app' });

    expect(parseAppHash('#/docs')).toEqual({
      view: 'docs',
      pageId: DEFAULT_DOCS_PAGE,
      sectionId: null,
    });
    expect(parseAppHash('#docs/')).toEqual({
      view: 'docs',
      pageId: DEFAULT_DOCS_PAGE,
      sectionId: null,
    });
    expect(parseAppHash('#/docs/arkusz')).toEqual({
      view: 'docs',
      pageId: 'arkusz',
      sectionId: null,
    });
    expect(parseAppHash('#/docs/arkusz#laplace-w-arkuszu')).toEqual({
      view: 'docs',
      pageId: 'arkusz',
      sectionId: 'laplace-w-arkuszu',
    });
    expect(parseAppHash('#/docs/nieznana-strona')).toEqual({
      view: 'docs',
      pageId: DEFAULT_DOCS_PAGE,
      sectionId: null,
    });

    expect(buildDocsHash('sciaga')).toBe('#/docs/sciaga');
    expect(buildDocsHash('arkusz', 'jednostki-si')).toBe('#/docs/arkusz#jednostki-si');
  });

  for (const page of DOCS_PAGES) {
    it(`DocsLayout SSR renders page "${page.id}" without errors or em dashes`, () => {
      const html = renderToString(
        React.createElement(DocsLayout, {
          pageId: page.id,
          sectionId: null,
          theme: 'light',
          onToggleTheme: () => {},
          onNavigateDocs: () => {},
          onBackToApp: () => {},
          onOpenPreset: () => {},
        })
      );
      expect(html).toContain(page.title);
      expect(html).not.toContain('—');
      for (const toc of page.toc) {
        expect(html).toContain(`id="${toc.id}"`);
      }
    });
  }

  it('Docs config metadata and search index contain zero em dashes', () => {
    const serialized = JSON.stringify({
      DOCS_PAGES,
      DOCS_SEARCH_ITEMS,
      DOCS_MATH_SANDBOX_PRESETS,
    });
    expect(serialized).not.toContain('—');
  });

  for (const preset of DOCS_MATH_SANDBOX_PRESETS) {
    it(`Math sandbox preset "${preset.id}" evaluates all rows without errors`, () => {
      const blocks: MathBlock[] = preset.rows.map((r, i) => ({
        id: r.id,
        x: 0,
        y: i * 48,
        expr: r.expr,
        slider: r.slider,
      }));
      const res = evaluateWorksheet(blocks);
      for (const b of blocks) {
        expect(res.results[b.id]?.error, `Error in "${b.expr}"`).toBeUndefined();
      }
    });
  }
});

describe('Zapis matematyczny w kursie', () => {
  it('zamienia podkreślnik i daszek na indeksy', () => {
    const html = renderToString(React.createElement(CourseText, {
      text: 'E_Th = 12 V, U_AB oraz Z_{obc}, x^2, I_k^*, u_C(0^-), Z_g^*',
    }));
    expect(html).toContain('E<sub>Th</sub>');
    expect(html).toContain('U<sub>AB</sub>');
    expect(html).toContain('Z<sub>obc</sub>');
    expect(html).toContain('x<sup>2</sup>');
    expect(html).toContain('I<sub>k</sub><sup>*</sup>');
    expect(html).toContain('u<sub>C</sub>(0<sup>-</sup>)');
    expect(html).toContain('Z<sub>g</sub><sup>*</sup>');
  });

  it('renderuje zadania w .course-worked bez surowych oznaczeń', () => {
    const chapter = chapters.find(c => c.id === 'kurs-ac')!;
    const html = renderToString(React.createElement(CoursePage, {
      chapter,
      onSelectSection: () => {},
    }));
    expect(html).toContain('E<sub>Th</sub>');
    expect(html).toContain('Z<sub>C</sub>');
    const worked = html.match(/<div class="course-worked">[\s\S]*?<\/div>/g) ?? [];
    expect(worked.length).toBeGreaterThan(0);
    expect(worked.join('')).not.toMatch(/_[A-Za-z]/);
  });

  it('każdy temat ma metaforę, opis wzoru i kroki bez em dashy oraz renderuje zagadnienie wstępne', () => {
    for (const chapter of chapters) {
      for (const topic of chapter.topics) {
        expect(topic.metaphor.trim().length, topic.id).toBeGreaterThan(20);
        expect(topic.text.length, topic.id).toBeGreaterThanOrEqual(3);
        expect(topic.formulaNotes.length, topic.id).toBeGreaterThanOrEqual(2);
        expect(topic.problem.trim().length, topic.id).toBeGreaterThan(10);
        expect(topic.steps.length, topic.id).toBeGreaterThanOrEqual(2);
        const serialized = JSON.stringify(topic);
        expect(serialized, topic.id).not.toContain('—');
      }
    }
    const basics = chapters.find(c => c.id === 'kurs-podstawy')!;
    expect(basics.topics[0].id).toBe('wstep-obwod');
    const html = renderToString(React.createElement(CoursePage, {
      chapter: basics,
      onSelectSection: () => {},
    }));
    expect(html).toContain('id="wstep-obwod"');
    expect(html).toContain('course-metaphor');
    expect(html).toContain('course-formula-notes');
    expect(html).toContain('course-tip');
    expect(html).not.toContain('—');
    const blocks = html.match(/<div class="course-(?:metaphor|formula-notes|tip|worked)">[\s\S]*?<\/div>/g) ?? [];
    expect(blocks.length).toBeGreaterThan(0);
    expect(blocks.join('')).not.toMatch(/_[A-Za-z]/);
    expect(html).not.toMatch(/<figcaption>[^<]*_[A-Za-z]/);
  });

  it('nie zostawia surowych podkreślników w widocznym tekście StartPages ani etykietach SVG w Labs', () => {
    for (const id of ['wprowadzenie', 'kurs-widmo'] as const) {
      const pageHtml = renderToString(
        React.createElement(DocsLayout, {
          pageId: id,
          sectionId: null,
          theme: 'light',
          onToggleTheme: () => {},
          onNavigateDocs: () => {},
          onBackToApp: () => {},
          onOpenPreset: () => {},
        })
      );
      const visibleText = pageHtml
        .replace(/<code>[\s\S]*?<\/code>/g, '')
        .replace(/<annotation[\s\S]*?<\/annotation>/g, '')
        .replace(/<[^>]+>/g, ' ');
      expect(visibleText, id).not.toMatch(/\b[A-Za-z]_[A-Za-z0-9]/);
    }
  });
});

describe('Kurs egzaminacyjny', () => {
  it('requires every correct choice and rejects additional choices', () => {
    for (const q of [...practice, ...exam]) {
      expect(gradeQuestion(q, [...q.correct].reverse())).toBe(true);
      expect(gradeQuestion(q, q.correct.slice(1))).toBe(false);
      const distractor = q.choices.findIndex((_, i) => !q.correct.includes(i));
      expect(distractor).toBeGreaterThanOrEqual(0);
      expect(gradeQuestion(q, [...q.correct, distractor])).toBe(false);
    }
  });

  it('links every question to a reachable section of its lesson', () => {
    for (const q of [...practice, ...exam]) {
      const hash = buildDocsHash(q.chapter, q.topic);
      expect(parseAppHash(hash)).toEqual({ view: 'docs', pageId: q.chapter, sectionId: q.topic });
      expect(DOCS_PAGES.find(p => p.id === q.chapter)?.toc.some(t => t.id === q.topic)).toBe(true);
    }
  });
});

describe('Mapa pojęć', () => {
  it('resolves every graph node to a rendered, searchable section', async () => {
    const { mapNodes, connections, topicIndex } = await import('../src/components/Docs/course/conceptGraph');
    for (const id of new Set(mapNodes.map(n => n.id))) {
      const topic = topicIndex.get(id);
      expect(topic, id).toBeDefined();
      expect(DOCS_SEARCH_ITEMS.some(item => item.pageId === topic!.chapter && item.sectionId === id)).toBe(true);
      expect(DOCS_PAGES.find(page => page.id === topic!.chapter)?.toc.some(t => t.id === id)).toBe(true);
    }
    for (const node of mapNodes) {
      expect(connections.some(([a,b]) => a === node.id || b === node.id)).toBe(true);
    }
  });
});

describe('Losowane arkusze', () => {
  it('recreates a seed, varies circuits and targets, and keeps answers and review links valid', async () => {
    const { generateExam } = await import('../src/components/Docs/course/examGenerator');
    const { courseIds } = await import('../src/components/Docs/course/lessons');
    const starting = generateExam(125);
    expect(generateExam(125)).toEqual(starting);
    const orders = new Set<string>();
    const ladderVariants = new Set<boolean | undefined>();
    const targets = new Set<string>();
    const networks = new Set<string>();
    for (let seed = 1; seed <= 120; seed++) {
      const paper = generateExam(seed);
      expect(paper).toHaveLength(15);
      expect(new Set(paper.map(q => q.chapter))).toEqual(new Set(courseIds));
      expect(new Set(paper.map(q => q.title)).size).toBe(15);
      orders.add(paper.map(q => q.title).join('|'));
      for (const q of paper) {
        expect(new Set(q.choices).size).toBe(q.choices.length);
        expect(q.correct.length).toBeGreaterThan(0);
        expect(q.correct.length).toBeLessThan(q.choices.length);
        expect(q.correct.every(i => i >= 0 && i < q.choices.length)).toBe(true);
        expect(q.choices.join(' ')).not.toMatch(/NaN|Infinity|undefined/);
        expect(DOCS_PAGES.find(p=>p.id === q.chapter)?.toc.some(t=>t.id === q.topic)).toBe(true);
        if (q.circuit) {
          const {shuntFirst, mirrored, voltage, r1, r2, r3} = q.circuit;
          networks.add(String(shuntFirst)+String(mirrored));
          // Wyznacz napięcie na rozgałęzieniu bezpośrednio z KCL.
          const node = shuntFirst ? voltage : (voltage/r1)/(1/r1+1/r2+1/r3);
          const i3 = shuntFirst ? node/(r2+r3) : node/r3;
          const sourceCurrent = shuntFirst ? node/r1+i3 : (voltage-node)/r1;
          const expected = q.prompt.includes('opór') ? voltage/sourceCurrent :
            q.prompt.includes('zacisku') ? sourceCurrent : q.prompt.includes('prądu przez') ? i3 : i3*r3;
          const answer = parseFloat(q.choices[q.correct[0]].replace(',', '.'));
          expect(answer).toBeCloseTo(expected,3);
        }
        if (q.title === 'Pierwsze ogniwo drabinki') {
          ladderVariants.add(q.shuntFirst);
          const resistance = Number(q.prompt.match(/R = (\d+)/)![1]);
          expect(q.choices[q.correct[0]]).toBe(resistance*(q.shuntFirst ? 2 : 3)+' Ω');
        }
        if (q.title === 'Prądy dwóch oczek') targets.add(q.prompt.split('Oblicz ')[1].split(' dla')[0]);
      }
    }
    expect(networks.size).toBe(4);
    expect(orders.size).toBe(120);
    expect(ladderVariants.size).toBe(2);
    expect(targets.size).toBe(3);
  });
});
