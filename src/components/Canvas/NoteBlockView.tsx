import React, { useRef, useEffect } from 'react';
import { Trash2, Pencil } from 'lucide-react';
import type { NoteBlock } from '../../types/canvas';

import { KatexMath } from '../common/KatexMath';

interface NoteBlockViewProps {
  block: NoteBlock;
  selected: boolean;
  editing: boolean;
  onSelect: (e: React.PointerEvent) => void;
  onStartEdit: () => void;
  onStopEdit: () => void;
  onChangeText: (text: string) => void;
  onDelete: () => void;
  onDragStart: (e: React.PointerEvent) => void;
}

export const NoteBlockView: React.FC<NoteBlockViewProps> = React.memo(
  ({
    block,
    selected,
    editing,
    onSelect,
    onStartEdit,
    onStopEdit,
    onChangeText,
    onDelete,
    onDragStart,
  }) => {
    const ref = useRef<HTMLTextAreaElement>(null);

    useEffect(() => {
      if (editing && ref.current) {
        ref.current.focus();
      }
    }, [editing]);

    const fontSize = block.fontSize === 'lg' ? 16 : block.fontSize === 'md' ? 13.5 : 12;

    return (
      <div
        className={`note-block ${selected ? 'selected' : ''} ${editing ? 'editing' : ''}`}
        style={{
          left: block.x,
          top: block.y,
          width: block.width,
          fontSize,
          color: block.fontSize === 'lg' ? 'var(--ink)' : 'var(--ink-muted)',
          fontWeight: block.fontSize === 'lg' ? 600 : 400,
        }}
        onPointerDown={(e) => {
          e.stopPropagation();
          onSelect(e);
          if (!editing) onDragStart(e);
        }}
        onDoubleClick={(e) => {
          e.stopPropagation();
          onStartEdit();
        }}
      >
        {selected && !editing && (
          <div
            style={{
              position: 'absolute',
              top: -26,
              right: 0,
              display: 'flex',
              gap: 2,
              background: 'var(--bg-surface-solid)',
              border: '1px solid var(--border)',
              borderRadius: 4,
              padding: '2px 3px',
              boxShadow: 'var(--shadow-float)',
            }}
            onPointerDown={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              title="Edytuj tekst (dwuklik)"
              onClick={(e) => {
                e.stopPropagation();
                onStartEdit();
              }}
              style={{
                width: 22,
                height: 20,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: 'var(--ink-muted)',
              }}
            >
              <Pencil size={11.5} />
            </button>
            <button
              type="button"
              title="Usuń notatkę"
              onClick={(e) => {
                e.stopPropagation();
                onDelete();
              }}
              style={{
                width: 22,
                height: 20,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: 'var(--danger)',
              }}
            >
              <Trash2 size={12} />
            </button>
          </div>
        )}

        {editing ? (
          <textarea
            ref={ref}
            value={block.text}
            rows={3}
            placeholder="Notatka lub treść zadania…"
            onPointerDown={(e) => e.stopPropagation()}
            onChange={(e) => onChangeText(e.target.value)}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === 'Escape') onStopEdit();
            }}
            onBlur={() => {
              if (!block.text.trim()) onDelete();
              else onStopEdit();
            }}
            style={{
              width: '100%',
              border: 'none',
              outline: 'none',
              resize: 'both',
              background: 'transparent',
              fontSize,
              color: 'var(--ink)',
            }}
          />
        ) : block.format === 'solution' ? (
          <article className="worked-solution">
            {block.text.split('\n').map((line, index) => {
              if (index === 0) return <h2 key={index}>{line}</h2>;
              if (line.startsWith('=')) return (
                <div className="solution-equation" key={index}>
                  <KatexMath tex={line.slice(1)} displayMode />
                </div>
              );
              return <p key={index}>{line}</p>;
            })}
          </article>
        ) : (
          <div style={{ whiteSpace: 'pre-wrap' }}>
            {block.text || <span style={{ color: 'var(--ink-faint)' }}>Notatka…</span>}
          </div>
        )}
      </div>
    );
  }
);
