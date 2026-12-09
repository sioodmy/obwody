import React, { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { KatexMath } from '../common/KatexMath';

interface MarkdownRendererProps {
  text: string;
}

function renderInline(line: string, keyPrefix: string): React.ReactNode[] {
  const tokens: React.ReactNode[] = [];
  // Matches: $inline math$, `inline code`, **bold**, *italic*
  const regex = /\$([^$\n]+?)\$|`([^`\n]+?)`|\*\*([^*\n]+?)\*\*|\*([^*\n]+?)\*/g;
  let last = 0;
  let match: RegExpExecArray | null;
  let idx = 0;

  while ((match = regex.exec(line)) !== null) {
    if (match.index > last) {
      tokens.push(<React.Fragment key={`${keyPrefix}_t${idx++}`}>{line.slice(last, match.index)}</React.Fragment>);
    }
    if (match[1] !== undefined) {
      tokens.push(<KatexMath key={`${keyPrefix}_m${idx++}`} tex={match[1]} />);
    } else if (match[2] !== undefined) {
      tokens.push(
        <code key={`${keyPrefix}_c${idx++}`} className="ai-inline-code">
          {match[2]}
        </code>
      );
    } else if (match[3] !== undefined) {
      tokens.push(<strong key={`${keyPrefix}_b${idx++}`}>{match[3]}</strong>);
    } else if (match[4] !== undefined) {
      tokens.push(<em key={`${keyPrefix}_i${idx++}`}>{match[4]}</em>);
    }
    last = regex.lastIndex;
  }

  if (last < line.length) {
    tokens.push(<React.Fragment key={`${keyPrefix}_e${idx++}`}>{line.slice(last)}</React.Fragment>);
  }
  return tokens;
}

const CodeFenceBlock: React.FC<{ lang: string; code: string }> = ({ lang, code }) => {
  const [copied, setCopied] = useState(false);
  const handleCopy = () => {
    navigator.clipboard?.writeText(code).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1400);
  };
  return (
    <div className="ai-code-block">
      <div className="ai-code-block-header">
        <span>{lang || 'kod'}</span>
        <button type="button" className="ai-copy-btn" onClick={handleCopy}>
          {copied ? <Check size={12} /> : <Copy size={12} />}
          <span>{copied ? 'Skopiowano' : 'Kopiuj'}</span>
        </button>
      </div>
      <pre>
        <code>{code}</code>
      </pre>
    </div>
  );
};

export const MarkdownRenderer: React.FC<MarkdownRendererProps> = React.memo(({ text }) => {
  if (!text) return null;

  const blocks: React.ReactNode[] = [];
  const lines = text.split(/\r?\n/);
  let i = 0;
  let bKey = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    // Fenced code block ```lang ... ```
    if (trimmed.startsWith('```')) {
      const lang = trimmed.slice(3).trim();
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i++;
      }
      if (i < lines.length) i++;
      blocks.push(<CodeFenceBlock key={`cb_${bKey++}`} lang={lang} code={codeLines.join('\n')} />);
      continue;
    }

    // Display math $$ ... $$
    if (trimmed.startsWith('$$')) {
      let tex = trimmed.slice(2);
      if (tex.endsWith('$$') && tex.length >= 2) {
        tex = tex.slice(0, -2).trim();
        i++;
      } else {
        const mathLines: string[] = tex ? [tex] : [];
        i++;
        while (i < lines.length) {
          const l = lines[i];
          const closeIdx = l.indexOf('$$');
          if (closeIdx !== -1) {
            const before = l.slice(0, closeIdx).trim();
            if (before) mathLines.push(before);
            i++;
            break;
          }
          mathLines.push(l);
          i++;
        }
        tex = mathLines.join('\n').trim();
      }
      if (tex) {
        blocks.push(
          <div key={`dm_${bKey++}`} className="ai-display-math">
            <KatexMath tex={tex} displayMode />
          </div>
        );
      }
      continue;
    }

    // Heading ### / ## / #
    const headingMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const content = renderInline(headingMatch[2], `h_${bKey}`);
      blocks.push(
        <div key={`h_${bKey++}`} className={`ai-md-heading ai-md-h${level}`}>
          {content}
        </div>
      );
      i++;
      continue;
    }

    // Unordered list
    if (/^[-*•]\s+/.test(trimmed)) {
      const items: React.ReactNode[] = [];
      while (i < lines.length && /^[-*•]\s+/.test(lines[i].trim())) {
        const itemText = lines[i].trim().replace(/^[-*•]\s+/, '');
        items.push(<li key={`li_${i}`}>{renderInline(itemText, `ul_${bKey}_${i}`)}</li>);
        i++;
      }
      blocks.push(
        <ul key={`ul_${bKey++}`} className="ai-md-list">
          {items}
        </ul>
      );
      continue;
    }

    // Ordered list
    if (/^\d+[.)]\s+/.test(trimmed)) {
      const items: React.ReactNode[] = [];
      while (i < lines.length && /^\d+[.)]\s+/.test(lines[i].trim())) {
        const itemText = lines[i].trim().replace(/^\d+[.)]\s+/, '');
        items.push(<li key={`oli_${i}`}>{renderInline(itemText, `ol_${bKey}_${i}`)}</li>);
        i++;
      }
      blocks.push(
        <ol key={`ol_${bKey++}`} className="ai-md-list ai-md-ol">
          {items}
        </ol>
      );
      continue;
    }

    // Blockquote
    if (trimmed.startsWith('>')) {
      const qLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        qLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i++;
      }
      blocks.push(
        <blockquote key={`bq_${bKey++}`} className="ai-md-quote">
          {renderInline(qLines.join(' '), `bq_${bKey}`)}
        </blockquote>
      );
      continue;
    }

    // Paragraph (coalesce contiguous plain lines)
    const pLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !lines[i].trim().startsWith('```') &&
      !lines[i].trim().startsWith('$$') &&
      !/^#{1,4}\s+/.test(lines[i].trim()) &&
      !/^[-*•]\s+/.test(lines[i].trim()) &&
      !/^\d+[.)]\s+/.test(lines[i].trim()) &&
      !lines[i].trim().startsWith('>')
    ) {
      pLines.push(lines[i].trim());
      i++;
    }
    blocks.push(
      <p key={`p_${bKey++}`} className="ai-md-p">
        {renderInline(pLines.join(' '), `p_${bKey}`)}
      </p>
    );
  }

  return <div className="ai-markdown">{blocks}</div>;
});
