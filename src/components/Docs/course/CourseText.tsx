import { Fragment, type ReactNode } from 'react';

// Zamienia zapis typu Z_C, U_AB lub x^{2} na prawdziwe indeksy.
const scriptPattern = /([^\s_^{}]*)([_^])(\{([^{}]*)\}|[\p{L}\p{N}]+|(?<=\^)[*+−-])/gu;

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

export function renderSvgMath(text: string): ReactNode {
  if (!text.includes('_') && !text.includes('^')) return text;
  const nodes: ReactNode[] = [];
  let lastIndex = 0;
  let prevOffset = 0;
  for (const match of text.matchAll(scriptPattern)) {
    const index = match.index ?? 0;
    const [whole, base, marker, token, braced] = match;
    const prefix = text.slice(lastIndex, index) + (base ?? '');
    if (prefix) {
      nodes.push(<Fragment key={`${index}-p`}>{prevOffset !== 0 ? <tspan dy={-prevOffset}>{prefix}</tspan> : prefix}</Fragment>);
      prevOffset = 0;
    }
    const offset = marker === '_' ? 3.5 : -4.5;
    const content = braced ?? token;
    nodes.push(<tspan key={`${index}-s`} dy={offset - prevOffset} fontSize="0.72em">{content}</tspan>);
    prevOffset = offset;
    lastIndex = index + whole.length;
  }
  if (lastIndex < text.length) {
    const tail = text.slice(lastIndex);
    nodes.push(<Fragment key="tail">{prevOffset !== 0 ? <tspan dy={-prevOffset}>{tail}</tspan> : tail}</Fragment>);
  }
  return nodes;
}

export function CourseText({ text }: { text: string }) {
  return <>{renderCourseText(text)}</>;
}
