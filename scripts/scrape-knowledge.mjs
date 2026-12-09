#!/usr/bin/env node
/**
 * Hacky local knowledge scraper & indexer ("fake web search" corpus builder).
 *
 * Usage:
 *   node scripts/scrape-knowledge.mjs                       # rebuild src/ai/scrapedKnowledge.ts from knowledge/*.txt
 *   node scripts/scrape-knowledge.mjs https://pl.wikipedia.org/wiki/Twierdzenie_Th%C3%A9venina
 *   node scripts/scrape-knowledge.mjs --urls knowledge/urls.txt
 *
 * How it works:
 *   1. Optionally fetches web pages via HTTP, strips HTML/scripts/nav to clean plain text,
 *      and saves them as .txt files in knowledge/scraped/.
 *   2. Scans every .txt / .md file in knowledge/ (recursively), splits them into searchable
 *      chunks with metadata (TITLE, SOURCE_URL, TAGS), and writes src/ai/scrapedKnowledge.ts
 *      so the browser AI chatbot can search them offline at <2ms latency with zero CORS issues.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const KNOWLEDGE_DIR = path.join(ROOT, 'knowledge');
const SCRAPED_DIR = path.join(KNOWLEDGE_DIR, 'scraped');
const OUT_TS = path.join(ROOT, 'src', 'ai', 'scrapedKnowledge.ts');

function slugify(input) {
  return input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ł/g, 'l')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64) || 'doc';
}

function decodeHtmlEntities(str) {
  return str
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&ndash;|&mdash;/gi, '–')
    .replace(/&minus;/gi, '−')
    .replace(/&times;/gi, '×')
    .replace(/&Omega;/g, 'Ω')
    .replace(/&omega;/g, 'ω')
    .replace(/&pi;/g, 'π')
    .replace(/&phi;|&varphi;/g, 'φ')
    .replace(/&mu;/g, 'μ')
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)));
}

function htmlToCleanText(html) {
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleMatch ? decodeHtmlEntities(titleMatch[1].replace(/\s+/g, ' ').trim()) : '';

  // Try to isolate <main> or <article> or Wikipedia #mw-content-text if present
  let body = html;
  const mainMatch =
    html.match(/<div[^>]+id=["']mw-content-text["'][^>]*>([\s\S]*?)<div[^>]+class=["'][^"']*printfooter/i) ||
    html.match(/<article[^>]*>([\s\S]*?)<\/article>/i) ||
    html.match(/<main[^>]*>([\s\S]*?)<\/main>/i) ||
    html.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
  if (mainMatch) body = mainMatch[1];

  // Drop scripts, styles, nav, footer, svg, noscript
  body = body
    .replace(/<(script|style|noscript|svg|nav|footer|aside|header|table[^>]*class="[^"]*navbox[^"]*")[\s\S]*?<\/\1>/gi, '\n')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<h([1-4])[^>]*>([\s\S]*?)<\/h\1>/gi, '\n=== $2 ===\n')
    .replace(/<(p|div|li|br|tr)[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, ' ');

  const text = decodeHtmlEntities(body)
    .replace(/[ \t]+/g, ' ')
    .replace(/\n[ \t]+/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  return { title, text };
}

async function scrapeUrl(url) {
  console.log(`[scrape] Fetching ${url} ...`);
  const res = await fetch(url, {
    headers: {
      'User-Agent': 'obwody-knowledge-scraper/1.0 (+https://github.com/sioodmy/obwody)',
      Accept: 'text/html,text/plain;q=0.9,*/*;q=0.8',
    },
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} for ${url}`);
  }
  const contentType = res.headers.get('content-type') || '';
  const raw = await res.text();
  let title = url;
  let cleanText = raw;

  if (contentType.includes('html') || raw.trim().startsWith('<')) {
    const parsed = htmlToCleanText(raw);
    if (parsed.title) title = parsed.title;
    cleanText = parsed.text;
  }

  fs.mkdirSync(SCRAPED_DIR, { recursive: true });
  const fileName = `${slugify(title || url)}.txt`;
  const outPath = path.join(SCRAPED_DIR, fileName);
  const content = [
    `TITLE: ${title}`,
    `SOURCE_URL: ${url}`,
    `TAGS: scraped, web`,
    '',
    cleanText,
    '',
  ].join('\n');

  fs.writeFileSync(outPath, content, 'utf8');
  console.log(`[scrape] Saved ${path.relative(ROOT, outPath)} (${cleanText.length} chars)`);
}

function collectTextFiles(dir) {
  if (!fs.existsSync(dir)) return [];
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectTextFiles(full));
    } else if (/\.(txt|md)$/i.test(entry.name) && entry.name.toLowerCase() !== 'urls.txt') {
      results.push(full);
    }
  }
  return results.sort();
}

function parseKnowledgeFile(filePath) {
  const raw = fs.readFileSync(filePath, 'utf8');
  const lines = raw.split(/\r?\n/);
  let title = path.basename(filePath, path.extname(filePath));
  let sourceUrl = `local://${path.relative(ROOT, filePath).replace(/\\/g, '/')}`;
  let tags = [];
  let bodyStart = 0;

  for (let i = 0; i < Math.min(lines.length, 10); i++) {
    const line = lines[i].trim();
    if (/^TITLE:\s*/i.test(line)) {
      title = line.replace(/^TITLE:\s*/i, '').trim();
      bodyStart = i + 1;
    } else if (/^SOURCE_URL:\s*/i.test(line)) {
      sourceUrl = line.replace(/^SOURCE_URL:\s*/i, '').trim();
      bodyStart = i + 1;
    } else if (/^TAGS:\s*/i.test(line)) {
      tags = line
        .replace(/^TAGS:\s*/i, '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      bodyStart = i + 1;
    } else if (line === '' && i === bodyStart) {
      bodyStart = i + 1;
    } else {
      break;
    }
  }

  const body = lines.slice(bodyStart).join('\n').trim();
  const relPath = path.relative(KNOWLEDGE_DIR, filePath).replace(/\\/g, '/');
  const baseId = `txt:${slugify(relPath.replace(/\.(txt|md)$/i, ''))}`;

  // Split by === Section === headings first, then chunk large sections to ~900 chars
  const rawSections = body.split(/\n(?====\s+[^=]+\s+===)/);
  const chunks = [];

  for (let sIdx = 0; sIdx < rawSections.length; sIdx++) {
    const sec = rawSections[sIdx].trim();
    if (!sec) continue;
    const headingMatch = sec.match(/^===\s+([^=]+?)\s+===\s*\n?([\s\S]*)$/);
    const sectionTitle = headingMatch ? headingMatch[1].trim() : '';
    const sectionBody = (headingMatch ? headingMatch[2] : sec).trim();
    if (!sectionBody) continue;

    // Split long sections on paragraph boundaries
    const maxLen = 1100;
    if (sectionBody.length <= maxLen) {
      chunks.push({
        id: chunks.length === 0 && rawSections.length === 1 ? baseId : `${baseId}#${sIdx + 1}`,
        title: sectionTitle ? `${title} — ${sectionTitle}` : title,
        sourceUrl,
        sourceFile: relPath,
        tags,
        content: sectionBody,
      });
    } else {
      const paras = sectionBody.split(/\n{2,}/);
      let buf = '';
      let part = 1;
      for (const p of paras) {
        if (buf.length + p.length + 2 > maxLen && buf.length > 150) {
          chunks.push({
            id: `${baseId}#${sIdx + 1}-${part++}`,
            title: sectionTitle ? `${title} — ${sectionTitle} (cz. ${part - 1})` : `${title} (cz. ${part - 1})`,
            sourceUrl,
            sourceFile: relPath,
            tags,
            content: buf.trim(),
          });
          buf = p;
        } else {
          buf = buf ? `${buf}\n\n${p}` : p;
        }
      }
      if (buf.trim()) {
        chunks.push({
          id: `${baseId}#${sIdx + 1}-${part}`,
          title: sectionTitle ? `${title} — ${sectionTitle}${part > 1 ? ` (cz. ${part})` : ''}` : title,
          sourceUrl,
          sourceFile: relPath,
          tags,
          content: buf.trim(),
        });
      }
    }
  }

  return chunks;
}

function buildIndex() {
  const files = collectTextFiles(KNOWLEDGE_DIR);
  const entries = files.flatMap(parseKnowledgeFile);

  const ts = `// Auto-generated by scripts/scrape-knowledge.mjs — DO NOT EDIT BY HAND.
// Add .txt/.md files into knowledge/ or run \`npm run knowledge:scrape -- <url>\` to refresh.

export interface ScrapedKnowledgeEntry {
  id: string;
  title: string;
  sourceUrl: string;
  sourceFile: string;
  tags: string[];
  content: string;
}

export const SCRAPED_KNOWLEDGE: ScrapedKnowledgeEntry[] = ${JSON.stringify(entries, null, 2)};
`;

  fs.mkdirSync(path.dirname(OUT_TS), { recursive: true });
  fs.writeFileSync(OUT_TS, ts, 'utf8');
  console.log(`[index] Indexed ${files.length} files -> ${entries.length} chunks into ${path.relative(ROOT, OUT_TS)}`);
}

async function main() {
  const args = process.argv.slice(2);
  const urls = [];

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--urls' && args[i + 1]) {
      const listPath = path.resolve(args[++i]);
      const lines = fs.readFileSync(listPath, 'utf8').split(/\r?\n/);
      for (const line of lines) {
        const trimmed = line.trim();
        if (trimmed && !trimmed.startsWith('#')) urls.push(trimmed);
      }
    } else if (/^https?:\/\//i.test(arg)) {
      urls.push(arg);
    }
  }

  for (const url of urls) {
    try {
      await scrapeUrl(url);
    } catch (err) {
      console.error(`[scrape] Failed ${url}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  buildIndex();
}

main();
