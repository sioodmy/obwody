import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Menu,
  Moon,
  Search,
  Sun,
  X,
} from 'lucide-react';
import '../../styles/docs.css';
import { DOCS_PAGES, DOCS_SIDEBAR_GROUPS } from './docsConfig';
import { buildDocsHash, type DocsPageId } from './docsRoute';
import { DocsSearchModal } from './DocsSearchModal';
import { CoursePage, ExamPage } from './course/CoursePage';
import { ConceptMap } from './course/ConceptMap';
import { chapters } from './course/lessons';
import { Kbd } from './DocsPrimitives';
import { WprowadzeniePage, SzybkiStartPage } from './pages/StartPages';
import { EdytorSchematowPage, SymulacjaISondaPage } from './pages/EditorPages';
import { MetodyAnalizyPage, LaplacePage } from './pages/AnalysisPages';
import { ArkuszPage, WykresyINotatkiPage, SciagaPage } from './pages/WorksheetPages';

interface DocsLayoutProps {
  pageId: DocsPageId;
  sectionId: string | null;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onNavigateDocs: (pageId: DocsPageId, sectionId?: string | null) => void;
  onBackToApp: () => void;
  onOpenPreset: (presetId: string, openInspector?: boolean) => void;
}

export const DocsLayout: React.FC<DocsLayoutProps> = ({
  pageId,
  sectionId,
  theme,
  onToggleTheme,
  onNavigateDocs,
  onBackToApp,
  onOpenPreset,
}) => {
  const [searchOpen, setSearchOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeTocId, setActiveTocId] = useState<string>('');
  const shellRef = useRef<HTMLDivElement | null>(null);

  const pageIndex = DOCS_PAGES.findIndex((p) => p.id === pageId);
  const currentPage = DOCS_PAGES[pageIndex >= 0 ? pageIndex : 0];
  const prevPage = pageIndex > 0 ? DOCS_PAGES[pageIndex - 1] : null;
  const nextPage = pageIndex >= 0 && pageIndex < DOCS_PAGES.length - 1 ? DOCS_PAGES[pageIndex + 1] : null;

  const pageMap = useMemo(() => new Map(DOCS_PAGES.map((p) => [p.id, p])), []);

  // Keyboard shortcut Ctrl+K / Cmd+K or "/" to open search
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditing =
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement ||
        Boolean(target?.isContentEditable);

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((v) => !v);
        return;
      }
      if (!isEditing && e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Scroll to target section or top when route changes
  useEffect(() => {
    if (typeof document === 'undefined') return;
    setMobileMenuOpen(false);
    if (sectionId) {
      setActiveTocId(sectionId);
      const timer = window.setTimeout(() => {
        const el = document.getElementById(sectionId);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      }, 30);
      return () => window.clearTimeout(timer);
    }
    setActiveTocId(currentPage.toc[0]?.id ?? '');
    if (shellRef.current) {
      shellRef.current.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, [pageId, sectionId, currentPage.toc]);

  // Observe section headings for active right-hand TOC highlight
  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined' || typeof document === 'undefined') return;
    const rootEl = shellRef.current;
    if (!rootEl) return;

    const ids = currentPage.toc.map((t) => t.id);
    const elements = ids
      .map((id) => document.getElementById(id))
      .filter((el): el is HTMLElement => Boolean(el));

    if (elements.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((en) => en.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible.length > 0) {
          setActiveTocId(visible[0].target.id);
        }
      },
      {
        root: rootEl,
        rootMargin: '-70px 0px -65% 0px',
        threshold: [0, 1],
      }
    );

    for (const el of elements) observer.observe(el);
    return () => observer.disconnect();
  }, [currentPage]);

  const handleSelectSection = (secId: string) => {
    onNavigateDocs(currentPage.id, secId);
    if (typeof document !== 'undefined') {
      const el = document.getElementById(secId);
      el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const renderSidebarNav = () => (
    <nav aria-label="Spis treści dokumentacji">
      {DOCS_SIDEBAR_GROUPS.map((group) => (
        <div key={group.title} className="docs-nav-group">
          <div className="docs-nav-group-title">{group.title}</div>
          <ul className="docs-nav-list">
            {group.pages.map((pid) => {
              const p = pageMap.get(pid);
              if (!p) return null;
              const isActive = p.id === currentPage.id;
              return (
                <li key={p.id}>
                  <a
                    href={buildDocsHash(p.id)}
                    className={`docs-nav-link ${isActive ? 'active' : ''}`}
                    onClick={(e) => {
                      if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
                        e.preventDefault();
                        onNavigateDocs(p.id, null);
                      }
                    }}
                  >
                    <span>{p.title}</span>
                  </a>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );

  const pageProps = {
    theme,
    onSelectSection: handleSelectSection,
    onNavigatePage: onNavigateDocs,
    onOpenPreset,
  };

  const renderPageContent = () => {
    const chapter = chapters.find(c => c.id === currentPage.id);
    if (chapter) return <CoursePage key={chapter.id} chapter={chapter} onSelectSection={handleSelectSection} onOpenPreset={onOpenPreset} />;
    switch (currentPage.id) {
      case 'mapa-pojec':
        return <ConceptMap onSelectSection={handleSelectSection} />;
      case 'kurs-egzamin':
        return <ExamPage onSelectSection={handleSelectSection} />;
      case 'wprowadzenie':
        return <WprowadzeniePage {...pageProps} />;
      case 'szybki-start':
        return <SzybkiStartPage {...pageProps} />;
      case 'edytor-schematow':
        return <EdytorSchematowPage {...pageProps} />;
      case 'symulacja-i-sonda':
        return <SymulacjaISondaPage {...pageProps} />;
      case 'metody-analizy':
        return <MetodyAnalizyPage {...pageProps} />;
      case 'laplace':
        return <LaplacePage {...pageProps} />;
      case 'arkusz':
        return <ArkuszPage {...pageProps} />;
      case 'wykresy-i-notatki':
        return <WykresyINotatkiPage {...pageProps} />;
      case 'sciaga':
        return <SciagaPage {...pageProps} />;
    }
  };

  return (
    <div ref={shellRef} className="docs-shell">
      {/* Top Navbar */}
      <header className="docs-navbar">
        <div className="docs-navbar-inner">
          <div className="docs-brand-group">
            <button
              type="button"
              className="docs-icon-btn docs-mobile-menu-btn"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Menu nawigacji"
            >
              {mobileMenuOpen ? <X size={16} /> : <Menu size={16} />}
            </button>

            <a
              href={buildDocsHash('wprowadzenie')}
              className="docs-brand-link"
              onClick={(e) => {
                if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
                  e.preventDefault();
                  onNavigateDocs('wprowadzenie', null);
                }
              }}
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <line x1="1" y1="12" x2="5" y2="12" />
                <rect x="5" y="8" width="14" height="8" rx="1" />
                <line x1="19" y1="12" x2="23" y2="12" />
              </svg>
              <span>obwody</span>
              <span className="docs-brand-badge">docs</span>
            </a>
          </div>

          <div className="docs-nav-actions">
            <button
              type="button"
              className="docs-search-btn"
              onClick={() => setSearchOpen(true)}
              aria-label="Szukaj w dokumentacji"
            >
              <Search size={14} />
              <span className="docs-search-btn-label">Szukaj w dokumentacji...</span>
              <span className="docs-search-kbd">
                <Kbd>Ctrl K</Kbd>
              </span>
            </button>

            <button
              type="button"
              className="docs-icon-btn"
              onClick={onToggleTheme}
              title={theme === 'light' ? 'Tryb ciemny' : 'Tryb jasny'}
              aria-label="Przełącz motyw"
            >
              {theme === 'light' ? <Moon size={15} /> : <Sun size={15} />}
            </button>

            <a
              href="#/"
              className="docs-cta-btn"
              onClick={(e) => {
                if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
                  e.preventDefault();
                  onBackToApp();
                }
              }}
            >
              <ArrowLeft size={14} />
              <span>Otwórz symulator</span>
            </a>
          </div>
        </div>
      </header>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <>
          <div className="docs-mobile-backdrop" onClick={() => setMobileMenuOpen(false)} />
          <div className="docs-mobile-drawer">{renderSidebarNav()}</div>
        </>
      )}

      {/* 3-Column Body */}
      <div className="docs-body">
        <aside className="docs-sidebar">{renderSidebarNav()}</aside>

        <main className="docs-main">
          <article className="docs-article">
            <div className="docs-eyebrow">{currentPage.group}</div>
            <h1 className="docs-h1">{currentPage.title}</h1>
            <p className="docs-lead">{currentPage.description}</p>

            {renderPageContent()}

            {/* Prev / Next Pager */}
            <nav className="docs-pager" aria-label="Poprzednia i następna strona">
              {prevPage ? (
                <a
                  href={buildDocsHash(prevPage.id)}
                  className="docs-pager-card"
                  onClick={(e) => {
                    if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
                      e.preventDefault();
                      onNavigateDocs(prevPage.id, null);
                    }
                  }}
                >
                  <span className="docs-pager-label">
                    <ChevronLeft size={13} />
                    <span>Poprzednia</span>
                  </span>
                  <span className="docs-pager-title">{prevPage.title}</span>
                </a>
              ) : (
                <div />
              )}

              {nextPage ? (
                <a
                  href={buildDocsHash(nextPage.id)}
                  className="docs-pager-card next"
                  onClick={(e) => {
                    if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
                      e.preventDefault();
                      onNavigateDocs(nextPage.id, null);
                    }
                  }}
                >
                  <span className="docs-pager-label">
                    <span>Następna</span>
                    <ChevronRight size={13} />
                  </span>
                  <span className="docs-pager-title">{nextPage.title}</span>
                </a>
              ) : (
                <div />
              )}
            </nav>
          </article>
        </main>

        {/* Right Sticky TOC */}
        <aside className="docs-toc" aria-label="Na tej stronie">
          <div className="docs-toc-title">Na tej stronie</div>
          <ul className="docs-toc-list">
            {currentPage.toc.map((item) => (
              <li key={item.id}>
                <a
                  href={buildDocsHash(currentPage.id, item.id)}
                  className={`docs-toc-link ${item.level === 3 ? 'level-3' : ''} ${
                    activeTocId === item.id ? 'active' : ''
                  }`}
                  onClick={(e) => {
                    if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
                      e.preventDefault();
                      handleSelectSection(item.id);
                    }
                  }}
                >
                  {item.label}
                </a>
              </li>
            ))}
          </ul>
        </aside>
      </div>

      <DocsSearchModal
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        onSelect={(pid, sec) => onNavigateDocs(pid, sec ?? null)}
      />
    </div>
  );
};
