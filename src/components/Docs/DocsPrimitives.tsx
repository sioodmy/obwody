import React, { useState } from 'react';
import { Check, Copy, ExternalLink, Info, Lightbulb, AlertTriangle } from 'lucide-react';
import { buildDocsHash, type DocsPageId } from './docsRoute';

interface SectionHeadingProps {
  id: string;
  pageId: DocsPageId;
  level?: 2 | 3;
  children: React.ReactNode;
  onSelectSection?: (sectionId: string) => void;
}

export const SectionHeading: React.FC<SectionHeadingProps> = ({
  id,
  pageId,
  level = 2,
  children,
  onSelectSection,
}) => {
  const Tag = level === 3 ? 'h3' : 'h2';
  const cls = level === 3 ? 'docs-h3' : 'docs-h2';

  return (
    <Tag id={id} className={cls}>
      <a
        href={buildDocsHash(pageId, id)}
        className="docs-heading-anchor"
        onClick={(e) => {
          if (onSelectSection && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
            e.preventDefault();
            onSelectSection(id);
          }
        }}
      >
        <span>{children}</span>
        <span className="docs-heading-hash" aria-hidden="true">
          #
        </span>
      </a>
    </Tag>
  );
};

interface CodeBlockProps {
  code: string;
  label?: string;
}

export const CodeBlock: React.FC<CodeBlockProps> = ({ code, label }) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(code).catch(() => {});
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1400);
    }
  };

  return (
    <div className="docs-code">
      <div className="docs-code-header">
        <span>{label ?? 'Składnia'}</span>
        <button type="button" className="docs-code-copy" onClick={handleCopy}>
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

interface CalloutProps {
  variant?: 'info' | 'tip' | 'warn';
  title: string;
  children: React.ReactNode;
}

export const Callout: React.FC<CalloutProps> = ({ variant = 'info', title, children }) => {
  const Icon = variant === 'tip' ? Lightbulb : variant === 'warn' ? AlertTriangle : Info;
  return (
    <div className={`docs-callout docs-callout-${variant}`}>
      <Icon size={16} className="docs-callout-icon" />
      <div>
        <div className="docs-callout-title">{title}</div>
        <div className="docs-callout-body">{children}</div>
      </div>
    </div>
  );
};

export const Kbd: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <kbd className="docs-kbd">{children}</kbd>
);

interface DemoFrameProps {
  title: string;
  badge?: string;
  toolbar?: React.ReactNode;
  onOpenInApp?: () => void;
  openInAppLabel?: string;
  footerHint?: string;
  children: React.ReactNode;
}

export const DemoFrame: React.FC<DemoFrameProps> = ({
  title,
  badge,
  toolbar,
  onOpenInApp,
  openInAppLabel = 'Otwórz w symulatorze',
  footerHint,
  children,
}) => {
  return (
    <section className="docs-demo">
      <div className="docs-demo-header">
        <div className="docs-demo-title-group">
          <span className="docs-demo-title">{title}</span>
          {badge && <span className="docs-demo-badge">{badge}</span>}
        </div>
        <div className="docs-demo-toolbar">
          {toolbar}
          {onOpenInApp && (
            <button type="button" className="docs-demo-btn active" onClick={onOpenInApp}>
              <ExternalLink size={12} />
              <span>{openInAppLabel}</span>
            </button>
          )}
        </div>
      </div>
      <div>{children}</div>
      {footerHint && <div className="docs-demo-footer">{footerHint}</div>}
    </section>
  );
};
