import React from 'react';
import { KatexMath } from '../common/KatexMath';

interface RichInlineTextProps {
  text: string;
  className?: string;
}

/**
 * Renders friendly Polish commentary containing inline $LaTeX$ and **bold** spans cleanly.
 */
export const RichInlineText: React.FC<RichInlineTextProps> = React.memo(({ text, className }) => {
  const tokens: React.ReactNode[] = [];
  // Match $...$ (inline math) OR **...** (bold)
  const regex = /\$([^$]+)\$|\*\*([^*]+)\*\*/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let keyIdx = 0;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      tokens.push(<React.Fragment key={`t_${keyIdx++}`}>{text.slice(lastIndex, match.index)}</React.Fragment>);
    }
    if (match[1] !== undefined) {
      tokens.push(<KatexMath key={`m_${keyIdx++}`} tex={match[1]} />);
    } else if (match[2] !== undefined) {
      tokens.push(<strong key={`b_${keyIdx++}`}>{match[2]}</strong>);
    }
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < text.length) {
    tokens.push(<React.Fragment key={`t_${keyIdx++}`}>{text.slice(lastIndex)}</React.Fragment>);
  }

  return <span className={className}>{tokens}</span>;
});
