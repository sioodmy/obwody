import React, { useMemo } from 'react';
import katex from 'katex';

interface KatexMathProps {
  tex: string;
  displayMode?: boolean;
  className?: string;
}

export const KatexMath: React.FC<KatexMathProps> = React.memo(({ tex, displayMode = false, className }) => {
  const html = useMemo(() => {
    if (!tex) return '';
    try {
      return katex.renderToString(tex, {
        displayMode,
        throwOnError: false,
        strict: false,
        trust: false,
      });
    } catch {
      return tex;
    }
  }, [tex, displayMode]);

  return <span className={className} dangerouslySetInnerHTML={{ __html: html }} />;
});
