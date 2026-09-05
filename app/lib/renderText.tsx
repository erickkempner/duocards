import React from 'react';

/**
 * Unified formatter: handles **bold**, __underline__, and [[cloze highlight]].
 * Use this everywhere text from flashcards is rendered.
 */
export function renderFormatted(text: string): React.ReactNode {
  if (!text) return text;

  // Split on all recognized patterns in one pass
  const parts = text.split(/(\*\*.*?\*\*|__.*?__|\ \[\[.*?\]\])/g);

  return parts.map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return <strong key={i}>{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith('__') && part.endsWith('__') && part.length > 4) {
      return <span key={i} style={{ textDecoration: 'underline' }}>{part.slice(2, -2)}</span>;
    }
    if (part.startsWith('[[') && part.endsWith(']]') && part.length > 4) {
      return (
        <span key={i} style={{ color: '#1CB0F6', borderBottom: '2px dashed #1CB0F6' }}>
          {part.slice(2, -2)}
        </span>
      );
    }
    return part;
  });
}

// Legacy aliases — keep so existing imports don't break
export const renderBold = renderFormatted;
export const renderBoldAndCloze = renderFormatted;
