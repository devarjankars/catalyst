import { normalizeHighlightInk } from "./email-dark-mode";
import { escapeHtmlText } from "./escape-html-text";

export type TextFormat = { bold?: boolean; italic?: boolean; ink?: string; fill?: string; size?: number; script?: "super" | "sub" | "normal" };
export type TextRun = TextFormat & { start: number; end: number };

// Keep offsets in UTF-16 units to match textarea.selectionStart/End.
export function formatRuns(runs: TextRun[], start: number, end: number, change: TextFormat | null) {
  const bounds = new Set([start, end]);
  for (const run of runs) { bounds.add(run.start); bounds.add(run.end); }
  const points = [...bounds].sort((a, b) => a - b);
  const result: TextRun[] = [];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i];
    const prior = runs.find(run => run.start <= a && run.end >= b);
    const inside = a >= start && b <= end;
    if (inside ? !change : !prior) continue;
    result.push({ ...prior, ...(inside ? change : {}), start: a, end: b });
  }
  return result;
}

export function shiftRuns(runs: TextRun[], before: string, after: string) {
  let left = 0, right = 0;
  const limit = Math.min(before.length, after.length);
  while (left < limit && before[left] === after[left]) left++;
  while (right < limit - left && before[before.length - right - 1] === after[after.length - right - 1]) right++;
  const cut = before.length - right;
  const delta = after.length - before.length;
  return runs.map(run => ({
    ...run,
    start: run.start >= cut ? run.start + delta : Math.min(left, run.start),
    end: run.end <= left ? run.end : run.end >= cut ? run.end + delta : left,
  })).filter(run => run.end > run.start);
}

export function renderTextRuns(text: string, runs: TextRun[] = []) {
  const escape = (s: string) => escapeHtmlText(s).replace(/\r?\n/g, "<br>");
  let offset = 0, html = "";
  for (const run of runs) {
    const { start, end } = run;
    if (!Number.isInteger(start) || !Number.isInteger(end) || start < offset || end <= start || end > text.length) continue;
    const ink = normalizeHighlightInk(run.ink || "");
    const fill = normalizeHighlightInk(run.fill || "");
    let css = ink ? `color:${ink}!important;-webkit-text-fill-color:${ink}!important;` : "";
    if (fill) css += `background-color:${fill}!important;`;
    if (run.bold !== undefined) css += `font-weight:${run.bold ? 700 : 400};`;
    if (run.italic !== undefined) css += `font-style:${run.italic ? "italic" : "normal"};`;
    if (run.size && Number.isInteger(run.size) && run.size >= 8 && run.size <= 48) {
      css += `font-size:${run.size}px;line-height:1.2;`;
    }
    if (run.script === "super" || run.script === "sub") {
      css += `vertical-align:${run.script};line-height:0;`;
      if (!run.size) css += "font-size:75%;";
    }
    html += escape(text.slice(offset, start)) + `<span style="${css}">${escape(text.slice(start, end))}</span>`;
    offset = end;
  }
  return html + escape(text.slice(offset));
}
