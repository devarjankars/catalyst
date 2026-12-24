import React, { useRef, useState } from 'react';
import { Italic } from 'lucide-react';
import { editItalics, headingParts, toggleItalics, type ItalicRange } from '@/lib/heading-italics';
import { Input } from '../ui/input';
import { Button } from '../ui/button';

export function headingCopy(text: string, ranges?: ItalicRange[]) {
  return headingParts(text, ranges).map((part, index) => part.italic
    ? <i key={index}>{part.text}</i> : part.text);
}

export function HeadingInput({ value, ranges = [], onEdit, label, fallback = '' }: {
  value: string; ranges?: ItalicRange[]; label: string; fallback?: string;
  onEdit: (text: string, ranges: ItalicRange[]) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const mirror = useRef<HTMLDivElement>(null);
  const [editing, setEditing] = useState(false);
  const [selection, setSelection] = useState({ start: 0, end: 0 });
  const text = value || (editing ? '' : fallback);
  const toggle = () => {
    const field = input.current;
    if (!field) return;
    const start = field.selectionStart ?? 0;
    const end = field.selectionEnd ?? 0;
    if (start === end) return;
    onEdit(text, toggleItalics(text, ranges, start, end));
    field.focus();
    field.setSelectionRange(start, end);
  };
  return (
    <div className="flex min-w-0 flex-1 items-center gap-1">
      <div className="relative min-w-0 flex-1">
        <Input ref={input} value={text} aria-label={label} placeholder={fallback || label}
          className="bg-white selection:bg-blue-200 selection:text-transparent"
          style={{ color: 'transparent', caretColor: '#111827' }}
          onScroll={e => { if (mirror.current) mirror.current.scrollLeft = e.currentTarget.scrollLeft; }}
          onSelect={e => setSelection({ start: e.currentTarget.selectionStart ?? 0, end: e.currentTarget.selectionEnd ?? 0 })}
          onBlur={() => setEditing(false)}
          onChange={e => {
            const next = e.target.value;
            setEditing(true);
            setSelection({ start: 0, end: 0 });
            onEdit(next, editItalics(text, next, ranges, e.target.selectionStart ?? next.length));
          }}
          onKeyDown={e => {
            if ((e.ctrlKey || e.metaKey) && e.key?.toLowerCase() === 'i') {
              e.preventDefault();
              toggle();
            }
          }}
        />
        <div aria-hidden ref={mirror} className="pointer-events-none absolute inset-0 flex items-center overflow-hidden whitespace-pre border border-transparent px-3 text-base md:text-sm">
          <span className="shrink-0">{headingCopy(text, ranges)}</span>
        </div>
      </div>
      <Button type="button" variant="outline" size="icon" title="Select words to toggle italic (Ctrl+I or ⌘I)"
        aria-label={`Italicize selected words in ${label}`} aria-keyshortcuts="Control+i Meta+i"
        disabled={selection.start === selection.end}
        aria-pressed={ranges.some(r => r.start <= selection.start && r.end >= selection.end && selection.end > selection.start)}
        onMouseDown={e => e.preventDefault()} onClick={toggle}>
        <Italic size={16} />
      </Button>
    </div>
  );
}
