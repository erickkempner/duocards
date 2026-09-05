'use client';

import { useRef, useCallback } from 'react';
import { Bold, Underline } from 'lucide-react';

interface Props {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  rows?: number;
  required?: boolean;
  style?: React.CSSProperties;
}

// ─── HTML → Markdown converter (used on paste) ────────────────────────────────
function htmlToMarkdown(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) {
    return node.textContent || '';
  }

  const el = node as Element;
  const tag = el.tagName?.toLowerCase();
  const children = Array.from(el.childNodes).map(htmlToMarkdown).join('');

  switch (tag) {
    case 'strong':
    case 'b':
      return `**${children}**`;
    case 'u':
    case 'ins':
      return `__${children}__`;
    case 'em':
    case 'i':
      return children; // italic not supported, just keep text
    case 'br':
      return '\n';
    case 'p':
    case 'div':
    case 'li':
      return children + '\n';
    case 'ul':
    case 'ol':
      return children;
    case 'h1':
    case 'h2':
    case 'h3':
    case 'h4':
      return `**${children}**\n`;
    case 'span':
    case 'font': {
      // Detect inline style bold/underline as fallback
      const style = (el as HTMLElement).style;
      let result = children;
      
      const fontWeight = style.fontWeight || '';
      const fontFamily = (style.fontFamily || '').toLowerCase();
      const font = (style.font || '').toLowerCase();
      
      let isBold = false;
      let isUnderline = false;

      // Bold detection (including PDF specific font families like Arial-BoldMT)
      if (fontWeight === 'bold' || fontWeight === 'bolder' || Number(fontWeight) >= 600) isBold = true;
      if (fontFamily.includes('bold') || font.includes('bold')) isBold = true;
      if (fontFamily.includes('black') || fontFamily.includes('heavy')) isBold = true;

      // Underline detection (including border-bottom which some PDF viewers use)
      if (style.textDecoration?.includes('underline')) isUnderline = true;
      if (style.borderBottomStyle && style.borderBottomStyle !== 'none') isUnderline = true;

      if (isBold && result.trim()) {
        result = `**${result}**`;
      }
      if (isUnderline && result.trim()) {
        result = `__${result}__`;
      }
      return result;
    }
    default:
      return children;
  }
}

function convertPastedHtml(html: string): string | null {
  try {
    const div = document.createElement('div');
    div.innerHTML = html;
    let markdown = htmlToMarkdown(div)
      .replace(/\n{3,}/g, '\n\n') // collapse excessive newlines
      .replace(/\n+$/, '')        // trim trailing newlines
      .trim();

    // Clean up consecutive formatting markers (common in PDFs where each word/letter is a separate span)
    // Converts "**Hello** **World**" to "**Hello World**"
    markdown = markdown
      .replace(/\*\*\s+\*\*/g, ' ')
      .replace(/\*\*\*\*/g, '')
      .replace(/__\s+__/g, ' ')
      .replace(/____/g, '');

    // Only use the converted version if formatting markers are present
    if (markdown.includes('**') || markdown.includes('__')) {
      return markdown;
    }
    return null;
  } catch {
    return null;
  }
}
// ─────────────────────────────────────────────────────────────────────────────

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
    if (
      selected.startsWith(wrapper) &&
      selected.endsWith(wrapper) &&
      selected.length > wrapper.length * 2
    ) {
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
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(newCursorStart, newCursorEnd);
    });
  }, [value, onChange]);

  const handleKeyDown = useCallback((e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.ctrlKey || e.metaKey) {
      if (e.key === 'b') { e.preventDefault(); wrapSelection('**'); }
      if (e.key === 'u') { e.preventDefault(); wrapSelection('__'); }
    }
  }, [wrapSelection]);

  // ── Auto-detect formatting on paste ────────────────────────────────────────
  const handlePaste = useCallback((e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const html = e.clipboardData.getData('text/html');
    if (!html) return; // no HTML → let browser handle plain text paste

    const converted = convertPastedHtml(html);
    if (!converted) return; // no formatting detected → let browser handle it

    e.preventDefault();

    const el = ref.current!;
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const newValue = value.slice(0, start) + converted + value.slice(end);
    onChange(newValue);

    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + converted.length, start + converted.length);
    });
  }, [value, onChange]);

  const btnStyle: React.CSSProperties = {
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
    flexShrink: 0,
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      {/* Toolbar */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        gap: 4,
        padding: '4px 8px',
        background: '#F7F7F7',
        borderRadius: '12px 12px 0 0',
        border: '2px solid var(--color-border)',
        borderBottom: 'none',
      }}>
        <button
          type="button"
          title="Negrito (Ctrl+B)"
          onClick={() => wrapSelection('**')}
          onMouseDown={e => e.preventDefault()}
          style={btnStyle}
        >
          <Bold size={15} />
        </button>
        <button
          type="button"
          title="Sublinhado (Ctrl+U)"
          onClick={() => wrapSelection('__')}
          onMouseDown={e => e.preventDefault()}
          style={btnStyle}
        >
          <Underline size={15} />
        </button>
        <span style={{ fontSize: 11, color: 'var(--color-text-light)', fontWeight: 700, marginLeft: 4 }}>
          Selecione e use B / U · Cole texto formatado para auto-detectar
        </span>
      </div>

      {/* Textarea */}
      <textarea
        ref={ref}
        value={value}
        onChange={e => onChange(e.target.value)}
        onKeyDown={handleKeyDown}
        onPaste={handlePaste}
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
