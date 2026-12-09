import React, { useEffect, useRef, useState } from 'react';
import { X, Copy, Check, Code2, Terminal, Sparkles, ExternalLink } from 'lucide-react';

interface ConnectAiModalProps {
  onClose: () => void;
  onOpenCodeEditor: () => void;
}

type AiTab = 'skill' | 'prompt' | 'mcp';

const REPO_URL = 'https://github.com/sioodmy/obwody';

const INSTALL_SKILLS_CLI = 'npx skills add sioodmy/obwody';

const INSTALL_LOCAL_CLONE = `git clone ${REPO_URL}.git ~/.local/share/obwody && ~/.local/share/obwody/scripts/install-skill.sh`;

const UNIVERSAL_AGENT_PROMPT = `Zainstaluj i użyj skilla "obwody" z repozytorium ${REPO_URL}:
1. Jeśli nie masz jeszcze repozytorium lokalnie, sklonuj ${REPO_URL}.git do ~/.local/share/obwody (lub użyj bieżącej kopii) i przeczytaj skills/obwody/SKILL.md.
2. Wygeneruj plik .obw z kompletnym, rozwiązanym zadaniem (treść zadania w note, schemat w circuit { ... }, a WSZYSTKIE kroki obliczeń — zmienne, impedancje, macierze, wyznaczniki, układy równań, Laplace, sondy U()/I()/V() — jako osobne, żywe bloki symboliczne w math { ... }, NIE jako jeden blok tekstu).
3. Zweryfikuj plik poleceniem ./scripts/obwody-circuit script zadanie.obw (musi przejść bez błędów topologii ani wzorów).
4. Otwórz gotowy arkusz w przeglądarce poleceniem ./scripts/obwody-open zadanie.obw.

Zadanie do wygenerowania: [WPISZ SWÓJ TEMAT LUB WKLEJ TREŚĆ ZADANIA]`;

const EXAMPLE_PROMPTS = [
  {
    label: 'AC + macierz MNW i wyznacznik',
    text: 'Użyj skilla obwody: stwórz zadanie z obwodem RLC zasilanym sinusoidalnie, z treścią, schematem, analizą metodą napięć węzłowych jako macierz admitancji Y, wyznacznikiem det(Y), rozwiązaniem cramer(Y, J), weryfikacją sondami V()/I() oraz wykresem przebiegów czasowych i wskazowym. Zweryfikuj i otwórz w przeglądarce.',
  },
  {
    label: 'Algebra macierzy (symbolicznie w s)',
    text: 'Użyj skilla obwody: przygotuj interaktywny arkusz z zadaniami na mnożenie macierzy, wyznaczniki, macierz odwrotną i metodę Cramera — zarówno dla macierzy zespolonych, jak i symbolicznej macierzy impedancji oczkowych Z(s) ze zmiennymi sym(s, R, L). Zweryfikuj i otwórz w przeglądarce.',
  },
  {
    label: 'Stan nieustalony Laplace’a (t ≥ 0)',
    text: 'Użyj skilla obwody: wygeneruj zadanie ze stanów nieustalonych w obwodzie RLC z kluczem otwieranym w chwili t = 0, obliczeniem transformaty odwrotnej ilaplace(...) krok po kroku w blokach math oraz wykresem odpowiedzi czasowej z dekompozycją. Zweryfikuj i otwórz w przeglądarce.',
  },
];

const MCP_SNIPPET = `{
  "mcpServers": {
    "obwody": {
      "command": "/ścieżka/do/obwody/scripts/obwody-mcp"
    }
  }
}`;

export const ConnectAiModal: React.FC<ConnectAiModalProps> = ({ onClose, onOpenCodeEditor }) => {
  const [tab, setTab] = useState<AiTab>('skill');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const el = dialog.current;
    el?.showModal();
    return () => el?.close();
  }, []);

  const copyText = (id: string, text: string) => {
    navigator.clipboard?.writeText(text).then(() => {
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((cur) => (cur === id ? null : cur)), 1800);
    });
  };

  return (
    <dialog
      ref={dialog}
      className="examples-dialog"
      aria-label="Połącz z agentem AI"
      onCancel={onClose}
      onKeyDown={(e) => e.stopPropagation()}
      onClick={(e) => {
        if (e.target === dialog.current) onClose();
      }}
    >
      <div className="modal-card" style={{ width: 700 }}>
        <header className="examples-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginRight: 'auto' }}>
            <Sparkles size={16} style={{ color: '#d97757' }} />
            <h2>Połącz Obwody z agentem AI</h2>
          </div>
          <button type="button" className="tool-btn" onClick={onClose} aria-label="Zamknij">
            <X size={15} />
          </button>
        </header>

        <div
          style={{
            display: 'flex',
            gap: 4,
            padding: '8px 16px',
            borderBottom: '1px solid var(--border)',
            background: 'var(--bg-subtle)',
            flexWrap: 'wrap',
          }}
        >
          {(
            [
              ['skill', '1. Zainstaluj Skill'],
              ['prompt', '2. Gotowy prompt'],
              ['mcp', '3. Edytor kodu .obw / MCP'],
            ] as Array<[AiTab, string]>
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={`text-btn ${tab === id ? 'active' : ''}`}
              onClick={() => setTab(id)}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="inspector-scroll" style={{ padding: '16px 18px', fontSize: 12.5, lineHeight: 1.55 }}>
          {tab === 'skill' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <p style={{ margin: 0, color: 'var(--ink-muted)' }}>
                Zainstaluj uniwersalny skill <strong>Obwody</strong> — działa w{' '}
                <strong style={{ color: 'var(--ink)' }}>Antigravity</strong>,{' '}
                <strong style={{ color: 'var(--ink)' }}>Claude Code</strong>,{' '}
                <strong style={{ color: 'var(--ink)' }}>OpenCode</strong>,{' '}
                <strong style={{ color: 'var(--ink)' }}>Codex</strong> i{' '}
                <strong style={{ color: 'var(--ink)' }}>Cursor</strong>. Agent sam wygeneruje kompletny arkusz{' '}
                <code>.obw</code> z treścią, schematem, <strong>żywymi obliczeniami symbolicznymi i macierzami</strong>{' '}
                (nie jednym blokiem tekstu!), zweryfikuje wyniki w silniku i otworzy gotowy projekt w przeglądarce.
              </p>

              <div className="ai-cmd-card">
                <div className="ai-cmd-head">
                  <span>
                    <strong>Opcja A · Agent Skills CLI</strong> (Claude Code, Codex, OpenCode, Cursor, Antigravity)
                  </span>
                  <button
                    type="button"
                    className="mini-chip-btn accent"
                    onClick={() => copyText('skills-cli', INSTALL_SKILLS_CLI)}
                  >
                    {copiedId === 'skills-cli' ? <Check size={11} /> : <Copy size={11} />}
                    <span>{copiedId === 'skills-cli' ? 'Skopiowano' : 'Kopiuj'}</span>
                  </button>
                </div>
                <pre className="ai-code-pre">{INSTALL_SKILLS_CLI}</pre>
              </div>

              <div className="ai-cmd-card">
                <div className="ai-cmd-head">
                  <span>
                    <strong>Opcja B · Lokalne repo + skrypt instalacyjny</strong> (z CLI i otwieraniem w przeglądarce)
                  </span>
                  <button
                    type="button"
                    className="mini-chip-btn accent"
                    onClick={() => copyText('local-clone', INSTALL_LOCAL_CLONE)}
                  >
                    {copiedId === 'local-clone' ? <Check size={11} /> : <Copy size={11} />}
                    <span>{copiedId === 'local-clone' ? 'Skopiowano' : 'Kopiuj'}</span>
                  </button>
                </div>
                <pre className="ai-code-pre">{INSTALL_LOCAL_CLONE}</pre>
              </div>

              <div className="help-callout">
                <div style={{ fontWeight: 600, color: 'var(--ink)', marginBottom: 4 }}>
                  Co agent robi krok po kroku?
                </div>
                <ol style={{ margin: '4px 0 0', paddingLeft: 18, display: 'flex', flexDirection: 'column', gap: 3 }}>
                  <li>
                    Pisze plik <code>zadanie.obw</code> z treścią zadania, schematem <code>circuit {'{ ... }'}</code>,
                    żywymi wzorami i macierzami w <code>math {'{ ... }'}</code> oraz wykresami <code>plot</code>.
                  </li>
                  <li>
                    Uruchamia <code>./scripts/obwody-circuit script zadanie.obw</code>, sprawdzając czy wszystkie
                    równania, wyznaczniki i symulacja obwodu zgadzają się co do znaku.
                  </li>
                  <li>
                    Odpala <code>./scripts/obwody-open zadanie.obw</code>, otwierając arkusz od razu w przeglądarce w
                    trybie side-by-side (jak Overleaf).
                  </li>
                </ol>
              </div>
            </div>
          )}

          {tab === 'prompt' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <p style={{ margin: 0, color: 'var(--ink-muted)' }}>
                Nie musisz nic wcześniej instalować — skopiuj poniższy prompt i wklej go bezpośrednio do swojego agenta
                AI (Antigravity, Claude Code, OpenCode, Codex):
              </p>

              <div className="ai-cmd-card">
                <div className="ai-cmd-head">
                  <span>
                    <strong>Uniwersalny prompt startowy</strong>
                  </span>
                  <button
                    type="button"
                    className="mini-chip-btn accent"
                    onClick={() => copyText('universal-prompt', UNIVERSAL_AGENT_PROMPT)}
                  >
                    {copiedId === 'universal-prompt' ? <Check size={11} /> : <Copy size={11} />}
                    <span>{copiedId === 'universal-prompt' ? 'Skopiowano' : 'Kopiuj prompt'}</span>
                  </button>
                </div>
                <pre className="ai-code-pre" style={{ whiteSpace: 'pre-wrap' }}>
                  {UNIVERSAL_AGENT_PROMPT}
                </pre>
              </div>

              <div style={{ fontWeight: 600, fontSize: 12, color: 'var(--ink)', marginTop: 4 }}>
                Gotowe przykłady poleceń (gdy skill jest już zainstalowany):
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                {EXAMPLE_PROMPTS.map((ex, idx) => (
                  <div key={ex.label} className="help-task-row" style={{ alignItems: 'flex-start' }}>
                    <div style={{ flex: 1 }}>
                      <strong style={{ color: 'var(--ink)', fontSize: 12 }}>{ex.label}</strong>
                      <div className="help-task-desc">{ex.text}</div>
                    </div>
                    <button
                      type="button"
                      className="mini-chip-btn"
                      onClick={() => copyText(`ex-${idx}`, ex.text)}
                    >
                      {copiedId === `ex-${idx}` ? <Check size={11} /> : <Copy size={11} />}
                      <span>{copiedId === `ex-${idx}` ? 'OK' : 'Kopiuj'}</span>
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'mcp' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div className="help-task-row">
                <div>
                  <strong style={{ color: 'var(--ink)' }}>Tryb side-by-side (jak Overleaf)</strong>
                  <div className="help-task-desc">
                    Otwórz wbudowany edytor <code>ObwodyScript (.obw)</code> obok planszy — możesz pisać kod obwodów i
                    obliczeń ręcznie albo wkleić wygenerowany przez AI skrypt i natychmiast go skompilować.
                  </div>
                </div>
                <button
                  type="button"
                  className="text-btn active"
                  style={{ flexShrink: 0 }}
                  onClick={() => {
                    onClose();
                    onOpenCodeEditor();
                  }}
                >
                  <Code2 size={13} />
                  <span>Otwórz edytor kodu</span>
                </button>
              </div>

              <div className="ai-cmd-card">
                <div className="ai-cmd-head">
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                    <Terminal size={12} />
                    <strong>Serwer MCP (stdio) — Claude, T3 Code, Cursor</strong>
                  </span>
                  <button
                    type="button"
                    className="mini-chip-btn accent"
                    onClick={() => copyText('mcp-json', MCP_SNIPPET)}
                  >
                    {copiedId === 'mcp-json' ? <Check size={11} /> : <Copy size={11} />}
                    <span>{copiedId === 'mcp-json' ? 'Skopiowano' : 'Kopiuj'}</span>
                  </button>
                </div>
                <pre className="ai-code-pre">{MCP_SNIPPET}</pre>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12 }}>
                <span style={{ color: 'var(--ink-muted)' }}>
                  Pełna specyfikacja skilla znajduje się w pliku <code>skills/obwody/SKILL.md</code>.
                </span>
                <a
                  href={REPO_URL}
                  target="_blank"
                  rel="noreferrer"
                  className="text-btn"
                  style={{ color: 'var(--accent)' }}
                >
                  <span>GitHub</span>
                  <ExternalLink size={12} />
                </a>
              </div>
            </div>
          )}
        </div>
      </div>
    </dialog>
  );
};
