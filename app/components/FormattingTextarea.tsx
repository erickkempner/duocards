'use client';

import { useRef, useCallback } from 'react';
import { Bold } from 'lucide-react';

interface Props {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  rows?: number;
  required?: boolean;
  style?: React.CSSProperties;
}

export default function FormattingTextarea({
  value,
  onChange,
  placeholder,
  rows = 4,
  required,
  style,
}: Props) {
  const ref = useRef<HTMLTextAreaElement>(null);

  const wrapSelection = useCallback((wrapper: string) => {
    const el = ref.current;
    if (!el) return;

    const start = el.selectionStart;
    const end = el.selectionEnd;
    const selected = value.slice(start, end);

    let newValue: string;
    let newCursorStart: number;
    let newCursorEnd: number;

    // Toggle: if selection is already wrapped, unwrap it
    if (selected.startsWith(wrapper) && selected.endsWith(wrapper) && selected.length > wrapper.length * 2) {
      const inner = selected.slice(wrapper.length, -wrapper.length);
      newValue = value.slice(0, start) + inner + value.slice(end);
      newCursorStart = start;
      newCursorEnd = start + inner.length;
    } else {
      newValue = value.slice(0, start) + wrapper + selected + wrapper + value.slice(end);
      newCursorStart = start + wrapper.length;
      newCursorEnd = end + wrapper.length;
    }

    onChange(newValue);

    // Restore cursor / selection after React re-render
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(newCursorStart, newCursorEnd);
    });
  }, [value, onChange]);

  const handleKeyDown = useCallback((e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'b') {
      e.preventDefault();
      wrapSelection('**');
    }
  }, [wrapSelection]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      {/* Toolbar */}
      <div style={{
        display: 'flex',
        gap: 4,
        padding: '4px 6px',
        background: '#F7F7F7',
        borderRadius: '12px 12px 0 0',
        border: '2px solid var(--color-border)',
        borderBottom: 'none',
      }}>
        <button
          type="button"
          title="Negrito (Ctrl+B)"
          onClick={() => wrapSelection('**')}
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: 32,
            height: 32,
            border: '2px solid var(--color-border)',
            borderRadius: 8,
            background: 'white',
            cursor: 'pointer',
            color: 'var(--color-text)',
            transition: 'all 0.1s',
            fontFamily: 'Nunito, sans-serif',
            fontWeight: 900,
            fontSize: 14,
          }}
          onMouseDown={e => e.preventDefault()} // prevent textarea losing focus
        >
          <Bold size={16} />
        </button>
        <span style={{ fontSize: 11, color: 'var(--color-text-light)', alignSelf: 'center', fontWeight: 700 }}>
          Selecione texto e clique B ou Ctrl+B
        </span>
      </div>

      {/* Textarea */}
      <textarea
        ref={ref}
        value={value}
        onChange={e => onChange(e.target.value)}
        onKeyDown={handleKeyDown}
        placeholder={placeholder}
        rows={rows}
        required={required}
        className="input-field"
        style={{
          resize: 'vertical',
          borderRadius: '0 0 16px 16px',
          borderTop: 'none',
          marginTop: -2,
          ...style,
        }}
      />
    </div>
  );
}
