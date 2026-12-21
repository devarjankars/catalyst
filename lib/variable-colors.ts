export type ColorRange = { start: number; end: number; color: string };
export type CopyColors = { textColors?: Record<string, ColorRange[]> };

export function colorParts(text: string, ranges: ColorRange[] = []) {
  const parts: { text: string; color?: string }[] = [];
  let offset = 0;
  for (const { start, end, color } of ranges) {
    if (!Number.isInteger(start) || !Number.isInteger(end) || start < offset ||
        end <= start || end > text.length || !/^#[0-9a-f]{6}$/i.test(color)) continue;
    if (offset < start) parts.push({ text: text.slice(offset, start) });
    parts.push({ text: text.slice(start, end), color });
    offset = end;
  }
  if (offset < text.length) parts.push({ text: text.slice(offset) });
  return parts;
}

// Preserve the portions outside the edited interval and shift the suffix.
export function replaceColors(ranges: ColorRange[], start: number, end: number, length: number, color?: string) {
  const delta = length - (end - start);
  const next: ColorRange[] = [];
  for (const r of ranges) {
    if (r.start < start) next.push({ ...r, end: Math.min(start, r.end) });
  }
  if (color && length) next.push({ start, end: start + length, color });
  for (const r of ranges) {
    if (r.end > end) next.push({ ...r, start: Math.max(end, r.start) + delta, end: r.end + delta });
  }
  return next;
}

export function editColors(ranges: ColorRange[], before: string, after: string, caret: number) {
  let start = 0;
  while (start < caret && before[start] === after[start]) start++;
  const end = caret + before.length - after.length;
  const inherited = ranges.find(r => r.start <= start && r.end >= end &&
    (start !== end || (start > r.start && start < r.end)));
  return replaceColors(ranges, start, end, caret - start, inherited?.color);
}

export function removeColorField(colors: CopyColors['textColors'], index: number) {
  const next: NonNullable<CopyColors['textColors']> = {};
  for (const [key, ranges] of Object.entries(colors || {})) {
    if (Number(key) !== index) next[Number(key) > index ? Number(key) - 1 : key] = ranges;
  }
  return next;
}
