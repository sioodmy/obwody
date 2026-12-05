import type { ReactNode } from 'react';

// Zamienia zapis typu Z_C, U_AB lub x^{2} na prawdziwe indeksy.
const scriptPattern = /([^\s_^{}]*)([_^])(\{([^{}]*)\}|[\p{L}\p{N}]+)/gu;

export function renderCourseText(text: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  let lastIndex = 0;
  for (const match of text.matchAll(scriptPattern)) {
    const index = match.index ?? 0;
    const [whole, base, marker, token, braced] = match;
    if (index > lastIndex) nodes.push(text.slice(lastIndex, index));
    if (base) nodes.push(base);
    const content = braced ?? token;
    nodes.push(marker === '_'
      ? <sub key={`${index}-sub`}>{content}</sub>
      : <sup key={`${index}-sup`}>{content}</sup>);
    lastIndex = index + whole.length;
  }
  if (lastIndex < text.length) nodes.push(text.slice(lastIndex));
  return nodes;
}

export function CourseText({ text }: { text: string }) {
  return <>{renderCourseText(text)}</>;
}
