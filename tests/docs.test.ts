import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToString } from 'react-dom/server';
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
