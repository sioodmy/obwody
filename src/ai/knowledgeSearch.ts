import { chapters } from '../components/Docs/course/lessons';
import { SCRAPED_KNOWLEDGE } from './scrapedKnowledge';

export interface KnowledgeDoc {
  id: string;
  title: string;
  category: string;
  sourceLabel: string;
  sourceUrl?: string;
  docsPageId?: string;
  sectionId?: string;
  tags: string[];
  body: string;
  formula?: string;
  formulaNotes?: string[];
  tip?: string;
  workedProblem?: string;
  workedSteps?: string[];
}

export interface KnowledgeSearchHit {
  id: string;
  title: string;
  category: string;
  sourceLabel: string;
  score: number;
  snippet: string;
  formula?: string;
  docsPageId?: string;
  sectionId?: string;
  sourceUrl?: string;
}

function foldPolish(text: string): string {
  return text
    .toLowerCase()
    .replace(/ą/g, 'a')
    .replace(/ć/g, 'c')
    .replace(/ę/g, 'e')
    .replace(/ł/g, 'l')
    .replace(/ń/g, 'n')
    .replace(/ó/g, 'o')
    .replace(/ś/g, 's')
    .replace(/[źż]/g, 'z')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

const STOPWORDS = new Set([
  'i', 'w', 'z', 'na', 'do', 'o', 'a', 'od', 'po', 'za', 'ze', 'to', 'co', 'jak', 'czy', 'sie',
  'jest', 'sa', 'dla', 'lub', 'oraz', 'przez', 'przy', 'nad', 'pod', 'bez', 'nie', 'tak', 'ten',
  'ta', 'te', 'tym', 'tego', 'ktory', 'ktora', 'ktore', 'gdzie', 'kiedy', 'ile', 'jaki', 'jaka',
  'jakie', 'mi', 'mnie', 'prosze', 'wyjasnij', 'powiedz', 'opisz', 'co', 'to', 'czym', 'polega',
]);

function tokenize(text: string): string[] {
  return foldPolish(text)
    .split(/[^a-z0-9_]+/)
    .filter((tok) => tok.length >= 2 && !STOPWORDS.has(tok));
}

function stemPolishToken(tok: string): string {
  if (tok.length <= 4) return tok;
  return tok.replace(/(ami|ach|owi|ego|emu|ych|ymi|iej|iem|ium|cji|cja|cje|ow|om|em|ie|iu|ia|ej|ym|im|a|e|i|o|u|y)$/, '');
}

interface IndexedDoc {
  doc: KnowledgeDoc;
  titleTokens: Set<string>;
  tagTokens: Set<string>;
  tf: Map<string, number>;
  length: number;
  foldedBody: string;
}

let cachedIndex: {
  docs: IndexedDoc[];
  byId: Map<string, KnowledgeDoc>;
  df: Map<string, number>;
  avgLen: number;
} | null = null;

function buildKnowledgeDocs(): KnowledgeDoc[] {
  const docs: KnowledgeDoc[] = [];

  for (const ch of chapters) {
    for (const topic of ch.topics) {
      const bodyParts = [
        topic.metaphor ? `Intuicja: ${topic.metaphor}` : '',
        ...topic.text,
        topic.tip ? `Wskazówka: ${topic.tip}` : '',
      ].filter(Boolean);

      docs.push({
        id: `course:${ch.id}/${topic.id}`,
        title: topic.title,
        category: ch.title,
        sourceLabel: `Kurs: ${ch.title}`,
        docsPageId: ch.id,
        sectionId: topic.id,
        tags: [ch.id, topic.id],
        body: bodyParts.join('\n\n'),
        formula: topic.formula,
        formulaNotes: topic.formulaNotes,
        tip: topic.tip,
        workedProblem: topic.problem,
        workedSteps: topic.steps,
      });
    }
  }

  for (const entry of SCRAPED_KNOWLEDGE) {
    docs.push({
      id: entry.id,
      title: entry.title,
      category: entry.sourceUrl.startsWith('http') ? 'Zescrapowane strony (offline)' : 'Notatki lokalne (.txt)',
      sourceLabel: entry.sourceUrl.startsWith('http')
        ? new URL(entry.sourceUrl).hostname
        : `knowledge/${entry.sourceFile}`,
      sourceUrl: entry.sourceUrl,
      tags: entry.tags,
      body: entry.content,
    });
  }

  return docs;
}

function getIndex() {
  if (cachedIndex) return cachedIndex;

  const rawDocs = buildKnowledgeDocs();
  const byId = new Map<string, KnowledgeDoc>();
  const df = new Map<string, number>();
  const indexed: IndexedDoc[] = [];
  let totalLen = 0;

  for (const doc of rawDocs) {
    byId.set(doc.id, doc);
    const titleToks = tokenize(doc.title).map(stemPolishToken);
    const tagToks = tokenize(doc.tags.join(' ') + ' ' + doc.category).map(stemPolishToken);
    const bodyText = [
      doc.title,
      doc.category,
      doc.tags.join(' '),
      doc.body,
      doc.formula ?? '',
      (doc.formulaNotes ?? []).join(' '),
      doc.workedProblem ?? '',
    ].join(' ');

    const tokens = tokenize(bodyText).map(stemPolishToken);
    const tf = new Map<string, number>();
    for (const t of tokens) {
      tf.set(t, (tf.get(t) ?? 0) + 1);
    }
    for (const uniq of tf.keys()) {
      df.set(uniq, (df.get(uniq) ?? 0) + 1);
    }

    totalLen += tokens.length;
    indexed.push({
      doc,
      titleTokens: new Set(titleToks),
      tagTokens: new Set(tagToks),
      tf,
      length: Math.max(1, tokens.length),
      foldedBody: foldPolish(doc.body),
    });
  }

  cachedIndex = {
    docs: indexed,
    byId,
    df,
    avgLen: totalLen / Math.max(1, indexed.length),
  };
  return cachedIndex;
}

function buildBestSnippet(doc: KnowledgeDoc, rawQueryTerms: string[]): string {
  const cleanBody = doc.body.replace(/\s+/g, ' ').trim();
  if (cleanBody.length <= 280) return cleanBody;

  const folded = foldPolish(cleanBody);
  let bestPos = 0;
  for (const term of rawQueryTerms) {
    const idx = folded.indexOf(term);
    if (idx >= 0) {
      bestPos = Math.max(0, idx - 60);
      break;
    }
  }
  const slice = cleanBody.slice(bestPos, bestPos + 280).trim();
  return `${bestPos > 0 ? '…' : ''}${slice}${bestPos + 280 < cleanBody.length ? '…' : ''}`;
}

/**
 * Offline BM25 + Polish prefix search across built-in course chapters and scraped knowledge/*.txt files.
 */
export function searchKnowledge(query: string, topK = 4): KnowledgeSearchHit[] {
  const index = getIndex();
  const N = index.docs.length;
  const rawTerms = tokenize(query);
  const stemmedTerms = Array.from(new Set(rawTerms.map(stemPolishToken)));
  const foldedQuery = foldPolish(query).trim();

  if (stemmedTerms.length === 0 && !foldedQuery) {
    return index.docs.slice(0, topK).map(({ doc }) => ({
      id: doc.id,
      title: doc.title,
      category: doc.category,
      sourceLabel: doc.sourceLabel,
      score: 1,
      snippet: doc.body.slice(0, 240),
      formula: doc.formula,
      docsPageId: doc.docsPageId,
      sectionId: doc.sectionId,
      sourceUrl: doc.sourceUrl,
    }));
  }

  const k1 = 1.4;
  const b = 0.7;
  const scored: Array<{ doc: KnowledgeDoc; score: number }> = [];

  for (const item of index.docs) {
    let score = 0;
    for (const term of stemmedTerms) {
      let tf = item.tf.get(term) ?? 0;
      // Prefix fallback for Polish inflections
      if (tf === 0 && term.length >= 4) {
        for (const [k, v] of item.tf.entries()) {
          if (k.startsWith(term) || term.startsWith(k)) {
            tf += v * 0.65;
          }
        }
      }
      if (tf <= 0) continue;

      const docFreq = index.df.get(term) ?? 1;
      const idf = Math.log(1 + (N - docFreq + 0.5) / (docFreq + 0.5));
      const norm = tf * (k1 + 1) / (tf + k1 * (1 - b + b * (item.length / index.avgLen)));
      score += idf * norm;

      if (item.titleTokens.has(term)) score += 2.6 * idf;
      if (item.tagTokens.has(term)) score += 1.4 * idf;
    }

    // Exact phrase boost
    if (foldedQuery.length >= 4) {
      if (foldPolish(item.doc.title).includes(foldedQuery)) score += 6;
      else if (item.foldedBody.includes(foldedQuery)) score += 2.5;
    }

    if (score > 0.05) {
      scored.push({ doc: item.doc, score });
    }
  }

  scored.sort((a, bItem) => bItem.score - a.score);

  return scored.slice(0, Math.max(1, Math.min(8, topK))).map(({ doc, score }) => ({
    id: doc.id,
    title: doc.title,
    category: doc.category,
    sourceLabel: doc.sourceLabel,
    score: Math.round(score * 100) / 100,
    snippet: buildBestSnippet(doc, rawTerms),
    ...(doc.formula ? { formula: doc.formula } : {}),
    ...(doc.docsPageId ? { docsPageId: doc.docsPageId } : {}),
    ...(doc.sectionId ? { sectionId: doc.sectionId } : {}),
    ...(doc.sourceUrl ? { sourceUrl: doc.sourceUrl } : {}),
  }));
}

export function readKnowledgeEntry(id: string): KnowledgeDoc | null {
  return getIndex().byId.get(id) ?? null;
}

export function listKnowledgeStats(): { totalChunks: number; courseTopics: number; txtChunks: number } {
  const index = getIndex();
  const txtChunks = SCRAPED_KNOWLEDGE.length;
  return {
    totalChunks: index.docs.length,
    courseTopics: index.docs.length - txtChunks,
    txtChunks,
  };
}
