import React, { useState, useRef, useEffect } from 'react';
import {
  Undo2,
  Redo2,
  PanelRight,
  Sun,
  Moon,
  BookOpen,
  FolderOpen,
  Download,
  Upload,
  FilePlus,
  FileText,
  ImageDown,
  ChevronDown,
  HelpCircle,
  Code2,
  SlidersHorizontal,
  Sparkles,
  Dice5,
  MessageSquare,
} from 'lucide-react';
import type { WorkspaceStore } from '../store/useWorkspaceStore';
import type { WorkspaceDocument } from '../types/canvas';
import { PRESETS } from '../data/presets';
import { AiConnectPill } from './AiConnectPill';

interface TopBarProps {
  store: WorkspaceStore;
  codeOpen: boolean;
  onToggleCode: () => void;
  chatOpen: boolean;
  onToggleChat: () => void;
  onToggleMobilePalette: () => void;
  onOpenConnectAi: () => void;
  onOpenPresets: () => void;
  onOpenGenerator: () => void;
  onOpenSolver: () => void;
  onOpenHelp: () => void;
  onOpenDocs: () => void;
  onExportSvg: () => void;
  onImportObw: (source: string) => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  store,
  codeOpen,
  onToggleCode,
  chatOpen,
  onToggleChat,
  onToggleMobilePalette,
  onOpenConnectAi,
  onOpenPresets,
  onOpenGenerator,
  onOpenSolver,
  onOpenHelp,
  onOpenDocs,
  onExportSvg,
  onImportObw,
}) => {
  const [fileOpen, setFileOpen] = useState(false);
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState(store.doc.title);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const obwInputRef = useRef<HTMLInputElement>(null);
  const fileMenuRef = useRef<HTMLDivElement>(null);
  const titleInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setTitleDraft(store.doc.title);
  }, [store.doc.title]);

  useEffect(() => {
    if (editingTitle && titleInputRef.current) {
      titleInputRef.current.focus();
      titleInputRef.current.select();
    }
  }, [editingTitle]);

  // Close file menu on outside click or Escape
  useEffect(() => {
    if (!fileOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (fileMenuRef.current && target && !fileMenuRef.current.contains(target)) {
        setFileOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFileOpen(false);
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [fileOpen]);

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(store.doc, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${store.doc.title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'obwod'}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setFileOpen(false);
  };

  const handleImportJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as WorkspaceDocument;
        if (parsed?.circuit?.components) {
          store.loadDocument(parsed);
        }
      } catch {
        alert('Nieprawidłowy plik arkusza JSON.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
    setFileOpen(false);
  };

  const handleImportObwFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      onImportObw(String(reader.result ?? ''));
    };
    reader.readAsText(file);
    e.target.value = '';
    setFileOpen(false);
  };

  const commitTitle = () => {
    setEditingTitle(false);
    if (titleDraft.trim() !== store.doc.title) {
      store.setDocumentTitle(titleDraft);
    } else {
      setTitleDraft(store.doc.title);
    }
  };

  return (
    <header className="studio-topbar" onPointerDown={(e) => e.stopPropagation()}>
      {/* LEFT: Brand, File Menu, Presets, Document Title */}
      <div className="topbar-left">
        <button
          type="button"
          className="studio-icon-btn mobile-palette-btn"
          title="Otwórz bibliotekę elementów"
          aria-label="Biblioteka elementów"
          onClick={onToggleMobilePalette}
        >
          <SlidersHorizontal size={15} />
        </button>

        <div className="topbar-brand" title="obwody — symulator i arkusz obliczeniowy">
          <span className="topbar-brand-dot" aria-hidden="true" />
          <span className="app-wordmark">obwody</span>
        </div>

        <div className="topbar-sep" />

        {/* File Menu */}
        <div ref={fileMenuRef} style={{ position: 'relative' }}>
          <button
            type="button"
            className={`topbar-btn ${fileOpen ? 'active' : ''}`}
            aria-label="Plik"
            aria-expanded={fileOpen}
            onClick={() => setFileOpen((v) => !v)}
          >
            <FolderOpen size={13.5} />
            <span className="file-button-label">Plik</span>
            <ChevronDown size={11} style={{ opacity: 0.65 }} />
          </button>
          {fileOpen && (
            <div className="studio-flyout" style={{ top: 'calc(100% + 6px)', left: 0, width: 220 }}>
              <button
                type="button"
                className="studio-menu-item"
                onClick={() => {
                  const blank = PRESETS.find((p) => p.id === 'blank')!;
                  store.loadDocument(blank.doc);
                  store.setInspectorOpen(false);
                  setFileOpen(false);
                }}
              >
                <FilePlus size={13.5} /> Pusty arkusz (od zera)
              </button>
              <button
                type="button"
                className="studio-menu-item"
                onClick={() => obwInputRef.current?.click()}
              >
                <Code2 size={13.5} /> Wczytaj skrypt (.obw)
              </button>
              <div className="context-menu-sep" />
              <button
                type="button"
                className="studio-menu-item"
                onClick={handleExportJson}
              >
                <Download size={13.5} /> Zapisz projekt (.json)
              </button>
              <button
                type="button"
                className="studio-menu-item"
                onClick={() => fileInputRef.current?.click()}
              >
                <Upload size={13.5} /> Wczytaj projekt (.json)
              </button>
              <div className="context-menu-sep" />
              <button
                type="button"
                className="studio-menu-item"
                onClick={() => {
                  onExportSvg();
                  setFileOpen(false);
                }}
              >
                <ImageDown size={13.5} /> Eksport schematu SVG
              </button>
            </div>
          )}
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            style={{ display: 'none' }}
            onChange={handleImportJson}
          />
          <input
            ref={obwInputRef}
            type="file"
            accept=".obw,.txt,text/plain"
            style={{ display: 'none' }}
            onChange={handleImportObwFile}
          />
        </div>

        <button
          type="button"
          className="topbar-btn"
          onClick={onOpenPresets}
          title="Rozwiązane przykłady i zadania z list"
        >
          <BookOpen size={13.5} />
          <span className="presets-button-label">Przykłady</span>
        </button>

        <button
          type="button"
          className="topbar-btn"
          onClick={onOpenGenerator}
          title="Wylosuj nowe zadanie z losowym układem i danymi"
        >
          <Dice5 size={13.5} />
          <span className="presets-button-label">Losuj</span>
        </button>

        {/* Editable Document Title */}
        <div className="topbar-title-wrap">
          <span className="topbar-title-slash" aria-hidden="true">/</span>
          {editingTitle ? (
            <input
              ref={titleInputRef}
              type="text"
              className="topbar-title-input"
              value={titleDraft}
              onChange={(e) => setTitleDraft(e.target.value)}
              onBlur={commitTitle}
              onKeyDown={(e) => {
                e.stopPropagation();
                if (e.key === 'Enter') commitTitle();
                if (e.key === 'Escape') {
                  setTitleDraft(store.doc.title);
                  setEditingTitle(false);
                }
              }}
              aria-label="Nazwa arkusza"
            />
          ) : (
            <button
              type="button"
              className="topbar-title-btn"
              title="Kliknij, aby zmienić nazwę arkusza"
              onClick={() => setEditingTitle(true)}
            >
              {store.doc.title || 'Nowy arkusz'}
            </button>
          )}
        </div>
      </div>

      {/* RIGHT: Undo/Redo, Code Split, AI, Help, Docs, Theme, Inspector */}
      <div className="topbar-right">
        <div className="topbar-group">
          <button
            type="button"
            className="studio-icon-btn"
            style={{ opacity: store.canUndo ? 1 : 0.35 }}
            disabled={!store.canUndo}
            title="Cofnij (Ctrl+Z)"
            aria-label="Cofnij"
            onClick={store.undo}
          >
            <Undo2 size={14} />
          </button>
          <button
            type="button"
            className="studio-icon-btn"
            style={{ opacity: store.canRedo ? 1 : 0.35 }}
            disabled={!store.canRedo}
            title="Ponów (Ctrl+Y)"
            aria-label="Ponów"
            onClick={store.redo}
          >
            <Redo2 size={14} />
          </button>
        </div>

        <button
          type="button"
          className={`topbar-btn ${codeOpen ? 'active' : ''}`}
          onClick={onToggleCode}
          title="Tryb side-by-side: kod ObwodyScript (.obw) po lewej, schemat po prawej (Ctrl+E)"
        >
          <Code2 size={13.5} />
          <span>Kod</span>
        </button>

        <div className="topbar-sep topbar-sep-hide-sm" />

        <button
          type="button"
          className={`topbar-btn ${chatOpen ? 'active' : ''}`}
          onClick={onToggleChat}
          title="Otwórz lokalny czat AI z narzędziami i widgetami (Ctrl+I)"
        >
          <MessageSquare size={13.5} />
          <span>Czat AI</span>
        </button>

        <AiConnectPill onClick={onOpenConnectAi} compact />

        <button
          type="button"
          className="topbar-btn"
          onClick={onOpenHelp}
          title="Szybki przewodnik w 30 sekund (?)"
          aria-label="Jak zacząć?"
        >
          <HelpCircle size={13.5} />
          <span className="help-button-label">Pomoc</span>
        </button>

        <a
          href="#/docs"
          className="topbar-btn"
          title="Pełna dokumentacja i kurs teorii obwodów"
          aria-label="Dokumentacja"
          onClick={(e) => {
            if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && e.button === 0) {
              e.preventDefault();
              onOpenDocs();
            }
          }}
        >
          <FileText size={13.5} />
          <span className="docs-button-label">Dokumentacja</span>
        </a>

        <button
          type="button"
          className="studio-icon-btn"
          title={store.theme === 'light' ? 'Przełącz na tryb ciemny' : 'Przełącz na tryb jasny'}
          aria-label="Przełącz motyw"
          onClick={() => store.setTheme(store.theme === 'light' ? 'dark' : 'light')}
        >
          {store.theme === 'light' ? <Moon size={14} /> : <Sun size={14} />}
        </button>

        <div className="topbar-sep" />

        <button
          type="button"
          className={`topbar-btn topbar-solve-btn ${store.inspectorOpen && store.analysisTab === 'solver' ? 'active' : ''}`}
          onClick={onOpenSolver}
          title="Rozwiąż narysowany obwód krok po kroku (Photomath)"
        >
          <Sparkles size={13.5} />
          <span>Rozwiąż</span>
        </button>

        <button
          type="button"
          className={`topbar-btn topbar-inspector-btn ${store.inspectorOpen && store.analysisTab !== 'solver' ? 'active' : ''}`}
          onClick={() => store.setInspectorOpen((v) => !v)}
          title="Pokaż lub ukryj prawy panel właściwości i analizy"
        >
          <PanelRight size={14} />
          <span className="analysis-button-label">Analiza</span>
          {store.diagnostics.hasActionableIssue && (
            <span
              className="drawer-tab-dot"
              style={{
                background: store.diagnostics.isBroken ? 'var(--danger)' : 'var(--amber)',
              }}
            />
          )}
        </button>
      </div>
    </header>
  );
};
