import React, { createContext, useContext, useRef } from 'react';
import { colorParts, editColors, replaceColors, type ColorRange } from '@/lib/variable-colors';
import { Input } from '../ui/input';

type Selection = { input: HTMLInputElement; color: string; apply: (color?: string) => void };
export const CopySelection = createContext<(selection: Selection | null) => void>(() => {});
export type CopySelectionValue = Selection | null;

export function coloredCopy(text: string, ranges?: ColorRange[]) {
  return colorParts(text, ranges).map((part, i) => part.color
    ? <span key={i} style={{ color: part.color }}>{part.text}</span> : part.text);
}

export function CopyInput({ value, ranges = [], onEdit, fontColor, placeholder, center, compact }: {
  value: string; ranges?: ColorRange[]; fontColor?: string; placeholder: string;
  center?: boolean; compact?: boolean;
  onEdit: (text: string, ranges: ColorRange[]) => void;
}) {
  const select = useContext(CopySelection);
  const mirror = useRef<HTMLDivElement>(null);
  const sizing = (compact ? 'h-8 text-sm ' : 'h-10 text-base md:text-sm ') + (center ? 'text-center' : 'text-left');
  return (
    <div className="relative min-w-0 flex-1" style={{ color: fontColor || '#111827' }}>
      <Input value={value} placeholder={placeholder}
        className={sizing + ' bg-white selection:bg-blue-200 selection:text-transparent'}
        style={{ color: 'transparent', caretColor: fontColor || '#111827' }}
        onScroll={e => { if (mirror.current) mirror.current.scrollLeft = e.currentTarget.scrollLeft; }}
        onSelect={e => {
          const input = e.currentTarget;
          const start = input.selectionStart ?? 0;
          const end = input.selectionEnd ?? 0;
          select(start === end ? null : {
            input, color: ranges.find(r => r.start <= start && r.end > start)?.color || fontColor || '#111827',
            apply: color => onEdit(value, replaceColors(ranges, start, end, end - start, color)),
          });
        }}
        onChange={e => {
          select(null);
          const next = e.target.value;
          onEdit(next, editColors(ranges, value, next, e.target.selectionStart ?? next.length));
        }}
      />
      {/* Mirror the native single-line field so selection and keyboard editing stay native. */}
      <div aria-hidden ref={mirror} className={sizing + ' pointer-events-none absolute inset-0 overflow-hidden whitespace-pre border border-transparent px-3 flex items-center'}>
        <span className="min-w-full shrink-0">{coloredCopy(value, ranges)}</span>
      </div>
    </div>
  );
}
