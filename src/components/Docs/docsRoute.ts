import { courseIds, type CourseId } from './course/lessons';

export type DocsPageId =
  | CourseId
  | 'kurs-egzamin'
  | 'mapa-pojec'
  | 'wprowadzenie'
  | 'szybki-start'
  | 'edytor-schematow'
  | 'symulacja-i-sonda'
  | 'metody-analizy'
  | 'laplace'
  | 'arkusz'
  | 'wykresy-i-notatki'
  | 'sciaga';

export const DEFAULT_DOCS_PAGE: DocsPageId = 'wprowadzenie';

export const VALID_DOCS_PAGES: ReadonlySet<DocsPageId> = new Set<DocsPageId>([
  ...courseIds, 'mapa-pojec', 'kurs-egzamin',
  'wprowadzenie',
  'szybki-start',
  'edytor-schematow',
  'symulacja-i-sonda',
  'metody-analizy',
  'laplace',
  'arkusz',
  'wykresy-i-notatki',
  'sciaga',
]);

export type AppRoute =
  | { view: 'app'; scriptPayload?: string; openSplit?: boolean }
  | { view: 'docs'; pageId: DocsPageId; sectionId: string | null };

export function parseAppHash(hash: string): AppRoute {
  const cleaned = hash.replace(/^#/, '');
  if (!cleaned || cleaned === '/') {
    return { view: 'app' };
  }

  const normalized = cleaned.startsWith('/') ? cleaned : `/${cleaned}`;

  // Direct ObwodyScript share/CLI route: #/script=<encoded>[&split=1]
  if (normalized.startsWith('/script=')) {
    const rest = normalized.slice('/script='.length);
    const ampIdx = rest.indexOf('&');
    const payload = ampIdx >= 0 ? rest.slice(0, ampIdx) : rest;
    const params = ampIdx >= 0 ? new URLSearchParams(rest.slice(ampIdx + 1)) : null;
    const openSplit = params ? params.get('split') !== '0' : true;
    return { view: 'app', scriptPayload: payload, openSplit };
  }

  if (normalized === '/docs' || normalized === '/docs/') {
    return { view: 'docs', pageId: DEFAULT_DOCS_PAGE, sectionId: null };
  }

  if (normalized.startsWith('/docs/')) {
    const rest = normalized.slice('/docs/'.length);
    const hashIdx = rest.indexOf('#');
    const rawPage = (hashIdx >= 0 ? rest.slice(0, hashIdx) : rest).replace(/\/+$/, '');
    const rawSection = hashIdx >= 0 ? rest.slice(hashIdx + 1) : '';
    const pageId = VALID_DOCS_PAGES.has(rawPage as DocsPageId)
      ? (rawPage as DocsPageId)
      : DEFAULT_DOCS_PAGE;
    const sectionId = rawSection.trim() ? decodeURIComponent(rawSection.trim()) : null;
    return { view: 'docs', pageId, sectionId };
  }

  return { view: 'app' };
}

export function buildDocsHash(
  pageId: DocsPageId = DEFAULT_DOCS_PAGE,
  sectionId?: string | null
): string {
  const base = `#/docs/${pageId}`;
  return sectionId ? `${base}#${encodeURIComponent(sectionId)}` : base;
}

export function readCurrentRoute(): AppRoute {
  if (typeof window === 'undefined') {
    return { view: 'app' };
  }
  return parseAppHash(window.location.hash);
}
