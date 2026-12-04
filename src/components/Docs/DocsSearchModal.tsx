import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CornerDownLeft, Search, X } from 'lucide-react';
import { DOCS_SEARCH_ITEMS, type DocsSearchItem } from './docsConfig';
import type { DocsPageId } from './docsRoute';
import { Kbd } from './DocsPrimitives';

interface DocsSearchModalProps {
  open: boolean;
  onClose: () => void;
  onSelect: (pageId: DocsPageId, sectionId?: string | null) => void;
}

function normalizePolish(text: string): string {
  return text
    .toLowerCase()
    .replace(/ł/g, 'l')
    .normalize('NFD')
    .replace(/\p{M}/gu, '');
}

export const DocsSearchModal: React.FC<DocsSearchModalProps> = ({ open, onClose, onSelect }) => {
  const [query, setQuery] = useState('');
  const [activeIdx, setActiveIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIdx(0);
      window.setTimeout(() => inputRef.current?.focus(), 0);
    }
  }, [open]);

  const results = useMemo<DocsSearchItem[]>(() => {
    const q = normalizePolish(query.trim());
    if (!q) return DOCS_SEARCH_ITEMS.slice(0, 10);
    const words = q.split(/\s+/).filter(Boolean);
    return DOCS_SEARCH_ITEMS.filter((item) => {
      const hay = normalizePolish(
        `${item.title} ${item.category} ${item.snippet} ${item.keywords}`
      );
      return words.every((w) => hay.includes(w));
    });
  }, [query]);

  useEffect(() => {
    setActiveIdx(0);
  }, [query]);

  if (!open) return null;

  const choose = (item: DocsSearchItem | undefined) => {
    if (!item) return;
    onSelect(item.pageId, item.sectionId ?? null);
    onClose();
  };

  return (
    <div
      className="docs-search-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Szukaj w dokumentacji"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="docs-search-modal"
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.preventDefault();
            onClose();
          } else if (e.key === 'ArrowDown') {
            e.preventDefault();
            setActiveIdx((i) => (results.length === 0 ? 0 : (i + 1) % results.length));
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setActiveIdx((i) =>
              results.length === 0 ? 0 : (i - 1 + results.length) % results.length
            );
          } else if (e.key === 'Enter') {
            e.preventDefault();
            choose(results[activeIdx]);
          }
        }}
      >
        <div className="docs-search-input-row">
          <Search size={16} style={{ color: 'var(--ink-muted)', flexShrink: 0 }} />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Szukaj stron, funkcji (solve, ilaplace), elementów, skrótów..."
            aria-label="Szukaj w dokumentacji"
          />
          <button
            type="button"
            className="tool-btn"
            style={{ width: 26, height: 26 }}
            onClick={onClose}
            aria-label="Zamknij wyszukiwanie"
          >
            <X size={14} />
          </button>
        </div>

        <div className="docs-search-results">
          {results.length === 0 ? (
            <div style={{ padding: '20px 12px', textAlign: 'center', fontSize: 13, color: 'var(--ink-muted)' }}>
              Brak pasujących tematów. Spróbuj wpisać np. <code>solve</code>, <code>laplace</code> lub <code>Thevenin</code>.
            </div>
          ) : (
            results.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                className={`docs-search-item ${idx === activeIdx ? 'active' : ''}`}
                onMouseEnter={() => setActiveIdx(idx)}
                onClick={() => choose(item)}
              >
                <div className="docs-search-item-head">
                  <span className="docs-search-item-title">{item.title}</span>
                  <span className="docs-search-item-cat">{item.category}</span>
                </div>
                <span className="docs-search-item-snippet">{item.snippet}</span>
              </button>
            ))
          )}
        </div>

        <div
          style={{
            padding: '7px 14px',
            borderTop: '1px solid var(--border)',
            background: 'var(--bg-subtle)',
            fontSize: 11.5,
            color: 'var(--ink-muted)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <CornerDownLeft size={12} /> Enter otwiera temat
          </span>
          <span>
            <Kbd>Esc</Kbd> zamyka
          </span>
        </div>
      </div>
    </div>
  );
};
