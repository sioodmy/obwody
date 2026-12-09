import React from 'react';

interface AiConnectPillProps {
  onClick: () => void;
  compact?: boolean;
}

/**
 * Minimalist rounded pill ("Połącz z AI") with monochrome/brand agent icons
 * (Claude, Codex/CLI, Antigravity/Cursor cube, OpenCode) inspired by Cloudflare's agent pill.
 */
export const AiConnectPill: React.FC<AiConnectPillProps> = ({ onClick, compact = false }) => {
  return (
    <button
      type="button"
      className={`ai-connect-pill ${compact ? 'compact' : ''}`}
      onClick={onClick}
      title="Połącz z agentem AI (Antigravity, Claude Code, OpenCode, Codex) — generuj zadania z obwodami i obliczeniami symbolicznymi"
      aria-label="Połącz z AI"
    >
      <span className="ai-connect-pill-label">Połącz z AI</span>
      <span className="ai-connect-pill-icons" aria-hidden="true">
        {/* Claude starburst */}
        <svg width="14" height="14" viewBox="0 0 16 16" fill="none">
          <g stroke="#d97757" strokeWidth="1.55" strokeLinecap="round">
            <line x1="8" y1="1.6" x2="8" y2="14.4" />
            <line x1="1.6" y1="8" x2="14.4" y2="8" />
            <line x1="3.4" y1="3.4" x2="12.6" y2="12.6" />
            <line x1="12.6" y1="3.4" x2="3.4" y2="12.6" />
          </g>
        </svg>
        {/* Terminal / Codex badge */}
        <svg width="14" height="14" viewBox="0 0 16 16" fill="none">
          <rect x="1.5" y="2.5" width="13" height="11" rx="3.2" fill="currentColor" />
          <path
            d="M4.6 6.1L6.9 8L4.6 9.9M8.1 10.1H11.3"
            stroke="var(--bg-surface-solid)"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        {/* Isometric cube (Cursor / Antigravity) */}
        <svg width="13.5" height="13.5" viewBox="0 0 16 16" fill="none">
          <path
            d="M8 1.5L13.8 4.8V11.2L8 14.5L2.2 11.2V4.8L8 1.5Z"
            fill="currentColor"
          />
          <path
            d="M8 1.5L13.8 4.8L8 8L2.2 4.8L8 1.5Z"
            fill="var(--bg-surface-solid)"
            fillOpacity="0.32"
          />
          <path
            d="M8 8V14.5L13.8 11.2V4.8L8 8Z"
            fill="var(--bg-surface-solid)"
            fillOpacity="0.14"
          />
        </svg>
        {/* OpenCode minimalist frame */}
        <svg width="13" height="13" viewBox="0 0 16 16" fill="none">
          <rect x="2.2" y="1.8" width="11.6" height="12.4" rx="1.2" fill="currentColor" />
          <rect x="4.6" y="4.2" width="6.8" height="3.2" fill="var(--bg-surface-solid)" />
          <rect x="4.6" y="8.2" width="6.8" height="3.6" fill="var(--bg-surface-solid)" fillOpacity="0.45" />
        </svg>
      </span>
    </button>
  );
};
