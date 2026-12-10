import React, { useState } from 'react';

interface ExpandableTextProps {
  text?: string | null;
  previewLines?: number;
  collapseThresholdChars?: number;
  className?: string;
}

const CLAMP_CLASSES: Record<number, string> = {
  2: 'line-clamp-2',
  3: 'line-clamp-3',
  4: 'line-clamp-4',
};

export function ExpandableText({
  text,
  previewLines = 3,
  collapseThresholdChars = 140,
  className = '',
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
          className="mt-1.5 text-[11px] font-bold text-[#2E4D3A] hover:underline focus:outline-none cursor-pointer"
        >
          {expanded ? 'Show Less' : 'View More'}
        </button>
      )}
    </div>
  );
}
