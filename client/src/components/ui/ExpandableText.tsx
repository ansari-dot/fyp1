import React, { useState } from 'react';

interface ExpandableTextProps {
  text?: string | null;
  previewLines?: number;
  collapseThresholdChars?: number;
  className?: string;
  toggleClassName?: string;
  moreLabel?: string;
  lessLabel?: string;
}

const CLAMP_CLASSES: Record<number, string> = {
  1: 'line-clamp-1',
  2: 'line-clamp-2',
  3: 'line-clamp-3',
  4: 'line-clamp-4',
  5: 'line-clamp-5',
};

export function ExpandableText({
  text,
  previewLines = 3,
  collapseThresholdChars = 130,
  className = '',
  toggleClassName = '',
  moreLabel = 'View More',
  lessLabel = 'Show Less',
}: ExpandableTextProps) {
  const [expanded, setExpanded] = useState(false);

  const normalized = typeof text === 'string' ? text.trim() : '';
  if (!normalized) return null;

  const lineCount = normalized.split(/\r?\n/).length;
  const isLong = normalized.length > collapseThresholdChars || lineCount > previewLines;
  const clampClass = !expanded && isLong ? CLAMP_CLASSES[previewLines] || 'line-clamp-3' : '';

  return (
    <div className="w-full min-w-0">
      <p className={`whitespace-pre-line break-words leading-relaxed ${clampClass} ${className}`}>
        {normalized}
      </p>
      {isLong && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setExpanded((prev) => !prev);
          }}
          aria-expanded={expanded}
          className={`mt-1.5 inline-flex items-center text-xs font-bold text-primary hover:underline focus:outline-none cursor-pointer ${toggleClassName}`}
        >
          {expanded ? lessLabel : moreLabel}
        </button>
      )}
    </div>
  );
}
