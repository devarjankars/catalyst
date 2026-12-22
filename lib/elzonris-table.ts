import type { EmailComponent } from "@/types/email-builder";
import { normalizeHighlightInk } from "./email-dark-mode";
import { escapeHtmlText } from "./escape-html-text";

export type TextFormat = { bold?: boolean; italic?: boolean; ink?: string; fill?: string };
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

function cellText(text: string, runs: TextRun[] = []) {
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
    html += escape(text.slice(offset, start)) + `<span style="${css}">${escape(text.slice(start, end))}</span>`;
    offset = end;
  }
  return html + escape(text.slice(offset));
}

export interface CellStyle {
  runs?: TextRun[];
  bold?: boolean;
  italic?: boolean;
  ink?: string;
  fill?: string;
  align?: "left" | "center" | "right";
}

type Styles = Record<number, CellStyle>;

export interface TableRow {
  styles?: Styles;
  cells: string[];
  bold?: boolean;
  section?: boolean;
}

export interface ElzonrisTable {
  headerStyles?: Styles;
  headers: string[];
  rows: TableRow[];
  headerText: string;
  headerFill: string;
  text: string;
  fill: string;
  stripe: string;
  border: string;
}

export const DEFAULT_ELZONRIS_TABLE: ElzonrisTable = {
  headerText: "#646464",
  headerFill: "#ffffff",
  text: "#646464",
  fill: "#ffffff",
  stripe: "#f1f1f1",
  border: "#009b7a",
  headers: ["AE", "Total (N=89), No. (%)"],
  rows: [
    { cells: ["AE leading to discontinuations", "6 (7)"], bold: true },
    { cells: ["AE leading to dose interruption", "61 (69)"], bold: true },
    { cells: ["Weight increased", "24 (27)"] },
    { cells: ["AST increased", "17 (19)"] },
    { cells: ["ALT increased", "15 (17)"] },
    { cells: ["Hypoalbuminemia", "14 (16)"] },
    { cells: ["AEs of any grade that occurred in at least 20% of patients", ""], bold: true, section: true },
    { cells: ["ALT increased", "57 (64)"] },
    { cells: ["AST increased", "53 (60)"] },
    { cells: ["Hypoalbuminemia", "45 (51)"] },
    { cells: ["Fatigue", "39 (44)"] },
    { cells: ["Pyrexia", "39 (44)"] },
    { cells: ["Thrombocytopenia", "38 (43)"] },
    { cells: ["Nausea", "37 (42)"] },
    { cells: ["Edema peripheral", "37 (42)"] },
    { cells: ["Weight increased", "31 (35)"] },
    { cells: ["Hyperglycemia", "27 (30)"] },
    { cells: ["Chills", "24 (27)"] },
    { cells: ["Headache", "22 (25)"] },
    { cells: ["Constipation", "22 (25)"] },
    { cells: ["Anemia", "21 (24)"] },
    { cells: ["Hypotension", "21 (24)"] },
    { cells: ["CLS", "19 (21)"] },
    { cells: ["Hypokalemia", "18 (20)"] },
    { cells: ["Hypocalcemia", "18 (20)"] },
    { cells: ["At least one grade ≥\u00a03 TEAE", "75 (84)"], bold: true },
    { cells: ["Thrombocytopenia", "29 (33)"] },
    { cells: ["ALT increased", "28 (32)"] },
    { cells: ["AST increased", "27 (30)"] },
  ],
};

export type Cell = { r: number; c: number };

export function editCells(table: ElzonrisTable, a: Cell, b: Cell, change: string | CellStyle | null): ElzonrisTable {
  const edit = (row: TableRow, r: number) => {
    if (r < Math.min(a.r, b.r) || r > Math.max(a.r, b.r)) return row;
    const styles = { ...row.styles };
    const cells = row.cells.map((value, c) => {
      if (c < Math.min(a.c, b.c) || c > Math.max(a.c, b.c)) return value;
      if (typeof change === "string") {
        const runs = styles[c]?.runs;
        if (runs) styles[c] = { ...styles[c], runs: shiftRuns(runs, value, change) };
        return change;
      }
      if (change === null) delete styles[c];
      else {
        const next = { ...styles[c], ...change };
        // A whole-cell command supersedes only the corresponding inline properties.
        if (next.runs && !change.runs) next.runs = next.runs.map(run => {
          const copy = { ...run };
          for (const key of ["bold", "italic", "ink", "fill"] as const) {
            if (key in change) delete copy[key];
          }
          return copy;
        });
        styles[c] = next;
      }
      return value;
    });
    return { ...row, cells, styles };
  };
  const header = edit({ cells: table.headers, styles: table.headerStyles }, 0);
  return { ...table, headers: header.cells, headerStyles: header.styles ?? {},
    rows: table.rows.map((row, i) => edit(row, i + 1)) };
}

export function changeTableColumn(table: ElzonrisTable, remove?: number): ElzonrisTable {
  if (remove !== undefined && (table.headers.length <= 1 || remove < 0 || remove >= table.headers.length)) return table;
  const shift = (styles: Styles = {}) => Object.fromEntries(
    Object.entries(styles).filter(([c]) => Number(c) !== remove)
      .map(([c, style]) => [remove !== undefined && Number(c) > remove ? Number(c) - 1 : c, style])
  );
  const update = (cells: string[]) => remove === undefined
    ? [...cells, ""] : cells.filter((_, index) => index !== remove);
  return {
    ...table,
    headers: update(table.headers), headerStyles: shift(table.headerStyles),
    rows: table.rows.map(row => ({ ...row, styles: shift(row.styles), cells: update(row.cells) })),
  };
}

export function renderElzonrisTable(component: EmailComponent, email = false, nested = false, editable = false) {
  const table = component.elzonrisTable ?? DEFAULT_ELZONRIS_TABLE;
  const color = (key: Exclude<keyof ElzonrisTable, "rows" | "headers" | "headerStyles">) =>
    normalizeHighlightInk(table[key] || "") ?? DEFAULT_ELZONRIS_TABLE[key];
  const border = `1px solid ${color("border")}`;
  const size = (value?: string) => value && /^\d+(?:\.\d+)?(?:px|pt|rem|em|%)$/i.test(value) && parseFloat(value) > 0 ? value : "12px";
  const font = size(component.fontSize);
  const line = component.lineHeight === "normal" ? "normal" : size(component.lineHeight);
  const padding = component.padding && /^(?:\d+(?:\.\d+)?(?:px|%)?\s+){0,3}\d+(?:\.\d+)?(?:px|%)?$/.test(component.padding)
    ? component.padding : "10px 20px 15px 20px";
  const visibility = !email ? "" : component.displayType === "mobile-only"
    ? ' class="mbl-show-table" style="display:none;mso-hide:all;"'
    : component.displayType === "desktop-only" ? ' class="desk-show-table"' : "";
  const attrs = 'width="100%" cellpadding="0" cellspacing="0" border="0"';
  // Repeat row labels in continuation tables so wide datasets stay readable
  // even when the mail client ignores media queries or horizontal scrolling.
  const panels: string[] = [];
  for (let start = 1; start < Math.max(2, table.headers.length); start += 3) {
    const columns = [0, ...table.headers.slice(start, start + 3).map((_, i) => start + i)];
    const labelWidth = [0, 100, 50, 44, 40][columns.length];
    const rowHtml = (row: TableRow, index: number) => {
      const header = index === -1;
      const rowFill = color(header ? "headerFill" : index % 2 ? "fill" : "stripe");
      const rowInk = color(header ? "headerText" : "text");
      const cells = columns.map((column, position) => {
        const first = position === 0;
        const tag = header || first ? "th" : "td";
        const scope = header ? ' scope="col"' : first ? ' scope="row"' : "";
        const width = first ? labelWidth : (100 - labelWidth) / (columns.length - 1);
        const custom = row.styles?.[column];
        const fill = normalizeHighlightInk(custom?.fill || "") ?? rowFill;
        const ink = normalizeHighlightInk(custom?.ink || "") ?? rowInk;
        const align = custom?.align && ["left", "center", "right"].includes(custom.align) ? custom.align : first ? "left" : "center";
        const edges = row.section ? "" : `border-bottom:${border};${!header && !first ? `border-left:${border};` : ""}`;
        const inset = header ? "2px 0 3px 10px" : first ? "7px 4px 7px 10px" : "7px 2px";
        const text = cellText(row.cells[column] ?? "", custom?.runs);
        const weight = (custom?.bold ?? (header || (first && row.bold))) ? 700 : 400;
        const leading = row.section && line === "12px" ? "14px" : line;
        // Keep essential styles inline for mail clients that remove stylesheets.
        // The header sets the widths for every row in this fixed-layout table.
        const widthAttr = header ? ` width="${width}%"` : "";
        const theme = `ae-${fill.slice(1)}-${ink.slice(1)}`;
        const style = `color:${ink}!important;background-color:${fill}!important;${edges}padding:${inset};font-family:Arial,sans-serif;font-size:${font};line-height:${leading};font-weight:${weight};text-align:${align};${custom?.italic ? "font-style:italic;" : ""}`;
        const coords = editable ? ` data-cell="${index + 1}-${column}"` : "";
        return `<${tag}${coords}${scope}${widthAttr} valign="middle" bgcolor="${fill}" class="${theme}" style="${style}">${text || "&nbsp;"}</${tag}>`;
      });
      return `<tr>${cells.join("")}</tr>`;
    };
    panels.push(`<table ${attrs} align="center" style="width:100%;max-width:500px;border-collapse:collapse;table-layout:fixed;word-wrap:break-word;overflow-wrap:anywhere;"><thead>${rowHtml({ cells: table.headers, styles: table.headerStyles }, -1)}</thead><tbody>${table.rows.map(rowHtml).join("")}</tbody></table>`);
  }
  const outlook = email && !nested && !padding.includes("%");
  const [top, right = top, , left = right] = padding.split(/\s+/);
  const outlookWidth = Math.max(1, Math.min(500, 600 - parseFloat(left) - parseFloat(right)));
  return `<table role="presentation" ${attrs}${visibility}><tr><td align="center" style="padding:${padding};">
${outlook ? `<!--[if mso]><table role="presentation" width="${outlookWidth}" align="center" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->` : ""}
${panels.join('<div style="height:12px;font-size:0;line-height:12px;">&nbsp;</div>')}
${outlook ? '<!--[if mso]></td></tr></table><![endif]-->' : ""}
</td></tr></table>`;
}
