export type ItalicRange = { start: number; end: number };

// Use the same UTF-16 offsets as input.selectionStart and selectionEnd.
function flags(text: string, ranges: ItalicRange[]) {
  const result = Array<boolean>(text.length).fill(false);
  for (const { start, end } of ranges) {
    if (Number.isInteger(start) && Number.isInteger(end) && start >= 0 && end <= text.length) {
      result.fill(true, start, end);
    }
  }
  return result;
}

function rangesFor(values: boolean[]) {
  const ranges: ItalicRange[] = [];
  for (let i = 0; i < values.length; i++) {
    if (!values[i]) continue;
    const start = i;
    while (values[i + 1]) i++;
    ranges.push({ start, end: i + 1 });
  }
  return ranges;
}

export function toggleItalics(text: string, ranges: ItalicRange[], start: number, end: number) {
  const values = flags(text, ranges);
  const alreadyItalic = values.slice(start, end).every(Boolean);
  return rangesFor(values.fill(!alreadyItalic, start, end));
}

export function editItalics(before: string, after: string, ranges: ItalicRange[], caret: number) {
  if (!ranges.length) return [];
  let start = 0;
  while (start < caret && before[start] === after[start]) start++;
  const end = Math.max(start, before.length - (after.length - caret));
  const values = flags(before, ranges);
  const inherit = start === end ? values[start - 1] && values[start] : values.slice(start, end).every(Boolean);
  return rangesFor([...values.slice(0, start), ...Array(caret - start).fill(!!inherit), ...values.slice(end)]);
}

export function headingParts(text: string, ranges: ItalicRange[] = []) {
  const parts: { text: string; italic: boolean }[] = [];
  let offset = 0;
  for (const { start, end } of rangesFor(flags(text, ranges))) {
    if (start > offset) parts.push({ text: text.slice(offset, start), italic: false });
    parts.push({ text: text.slice(start, end), italic: true });
    offset = end;
  }
  if (offset < text.length) parts.push({ text: text.slice(offset), italic: false });
  return parts;
}
