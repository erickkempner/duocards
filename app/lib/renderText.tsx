import React from 'react';

/**
 * Parses **bold** syntax and returns React elements.
 * Supports multiple bold segments in the same string.
 * Also handles the existing [[highlighted]] cloze syntax.
 */
export function renderBold(text: string): React.ReactNode {
  if (!text) return text;

  // Split on **...** first
  const parts = text.split(/(\*\*.*?\*\*)/g);

  return parts.map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return <strong key={i}>{part.slice(2, -2)}</strong>;
    }
    return part;
  });
}

/**
 * Renders text with both **bold** and [[cloze highlight]] support.
 * Used on the back of flip cards.
 */
export function renderBoldAndCloze(text: string): React.ReactNode {
  if (!text) return text;

  // Split on **bold** and [[cloze]] patterns
  const parts = text.split(/(\*\*.*?\*\*|\[\[.*?\]\])/g);

  return parts.map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return <strong key={i}>{part.slice(2, -2)}</strong>;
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
