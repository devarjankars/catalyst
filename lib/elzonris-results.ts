import type { EmailComponent } from "@/types/email-builder";
import { escapeHtmlText as esc } from "./escape-html-text";
import { normalizeHighlightInk, orserduInkStyle } from "./email-dark-mode";
import { getEmailComponentPadding } from "./email-padding";

import { renderTextRuns, type TextRun } from "./text-runs";

export type ResultItem = {
  src: string;
  alt: string;
  title: string;
  bullets: string[];
  imageWidth?: number;
  marker?: "dot" | "dash" | "none";
  bulletAlign?: "left" | "group" | "center";
  richText?: boolean;
  // Field 0 is the heading. Remaining keys index the bullet list from 1.
  formats?: Record<number, TextRun[]>;
};
export const DEFAULT_RESULTS: ResultItem[] = [54, 77, 46].map(rate => ({
  src: `/elzonris-rate-${rate}.png`, alt: `${rate}%`, title: "", bullets: [],
}));

// Empty contenteditable elements can leave BRs, formatting tags and nonbreaking spaces.
export function hasResultText(value: string, richText = false) {
  const text = richText ? value.replace(/<[^>]*>|&(?:nbsp|#160|#xa0);/gi, "") : value;
  return /[^\s\u200b\ufeff]/.test(text);
}

export const DEFAULT_IMAGE_TEXT_GAP = 10;
export const DIVIDER_SPACING = { left: 4, right: 4, above: 12, below: 12 };
export const MAX_DIVIDER_SPACING = 40;

export const RESULT_TYPE = { fontSize: "9px", lineHeight: "10px", resultHeadingSize: "12px", resultHeadingHeight: "15px" };

export const RESULT_COLORS = {
  color: "#565959", resultHeadingColor: "#565959", resultBulletColor: "#f15a22",
  resultLineColor: "#646464", backgroundColor: "#ffffff",
};

// Older charts store plain text and formatting offsets. Convert only the edited chart.
export function resultCopy(item: ResultItem, field: number) {
  const value = field === 0 ? item.title : item.bullets[field - 1];
  return item.richText ? value : renderTextRuns(value, item.formats?.[field]);
}

export function editResultCopy(item: ResultItem, field: number, html: string): ResultItem {
  const { formats, ...rest } = item;
  const copy = (key: number) => key === field ? html : resultCopy(item, key);
  return { ...rest, richText: true, title: copy(0), bullets: item.bullets.map((_, i) => copy(i + 1)) };
}

export function removeResultHeading(item: ResultItem): ResultItem {
  const formats = { ...item.formats };
  delete formats[0];
  return { ...item, title: "", formats };
}

export function removeResultBullet(item: ResultItem, index: number): ResultItem {
  const formats: ResultItem["formats"] = {};
  for (const [key, runs] of Object.entries(item.formats ?? {})) {
    const field = Number(key);
    if (field !== index + 1) formats[field > index + 1 ? field - 1 : field] = runs;
  }
  return { ...item, formats, bullets: item.bullets.filter((_, i) => i !== index) };
}

const table = '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="border-collapse:collapse;table-layout:fixed;">';
// Chromium and mail clients can round subpixel borders up to a full pixel.
// Preblend against the actual chart fill for clients without alpha support.
function exportDivider(ink: string, fill: string) {
  const channels = [1, 3, 5].map(i => {
    const foreground = parseInt(ink.slice(i, i + 2), 16);
    const background = parseInt(fill.slice(i, i + 2), 16);
    return Math.round(foreground * 0.7 + background * 0.3).toString(16).padStart(2, "0");
  });
  return `0.4px solid #${channels.join("")}`;
}

export function renderResults(component: EmailComponent, mode?: "desktop" | "mobile", nested = false,
  { editing = false, activeField = "", exporting = false } = {}) {
  const items = component.results ?? DEFAULT_RESULTS;
  const color = (key: keyof typeof RESULT_COLORS) => normalizeHighlightInk(component[key] || "") ?? RESULT_COLORS[key];
  const fill = color("backgroundColor");
  const divider = color("resultLineColor");
  const comparison = component.type === "elzonris-comparison";
  const line = comparison ? "1px solid " + divider : exporting ? exportDivider(divider, fill) : "0.5px solid " + divider;
  const padding = getEmailComponentPadding(component.padding, "12px 20px", nested, component.paddingEdited ?? component.padding !== undefined);
  const inset = /^(?:\d+(?:\.\d+)?(?:px|%)?\s*){1,4}$/.test(padding) ? padding : "12px 20px";
  const px = (raw: string | undefined, fallback: number) => raw && /^\d+(?:\.\d+)?px$/.test(raw) ? raw : fallback + "px";
  const font = px(component.fontSize, parseFloat(RESULT_TYPE.fontSize));
  const leading = px(component.lineHeight, parseFloat(RESULT_TYPE.lineHeight));
  function paint(ink: string, extra: string) {
    const css = `background-color:${fill}!important;${orserduInkStyle(ink)}font-family:Arial,sans-serif;font-size:${font};line-height:${leading};mso-line-height-rule:at-least;overflow-wrap:anywhere;word-wrap:break-word;${extra}`;
    return `bgcolor="${fill}" class="ae-${fill.slice(1)}-${ink.slice(1)} results-copy" style="${css}"`;
  }
  function field(index: number, key: number) {
    return editing ? `data-result-field="${index}:${key}"` : "";
  }
  function picture(item: ResultItem, mobile: boolean) {
    const size = item.imageWidth ? Math.max(24, Math.min(160, Math.round(item.imageWidth))) : comparison ? 58 : mobile ? 76 : 70;
    if (!item.src) return editing ? '<div style="padding:8px;font:12px Arial;color:#475569;background:#f1f5f9;">Add image</div>' : "";
    return `<img src="${esc(item.src)}" alt="${esc(item.alt)}" width="${size}" style="display:block;width:${size}px;max-width:100%;height:auto;border:0;margin:0 auto;">`;
  }
  function heading(item: ResultItem, index: number, mobile: boolean) {
    if (!hasResultText(item.title, item.richText) && !(editing && activeField === `${index}:0`)) return "";
    // Older charts derived heading size from the saved body typography.
    const size = px(component.resultHeadingSize, component.fontSize ? parseFloat(font) + 1 : 12);
    const height = px(component.resultHeadingHeight, component.lineHeight ? parseFloat(leading) : 15);
    const css = `font-size:${size};line-height:${height};font-weight:bold;${comparison ? "padding-top:7px;" : "padding-bottom:4px;"}`;
    return `${table}<tr><td ${field(index, 0)} align="${mobile ? "left" : "center"}" ${paint(color("resultHeadingColor"), css)}>${editing ? "" : resultCopy(item, 0)}</td></tr></table>`;
  }
  function bullets(item: ResultItem, index: number, mobile = false) {
    const rows = item.bullets.map((text, i) => {
      if (!hasResultText(text, item.richText) && !(editing && activeField === `${index}:${i + 1}`)) return "";
      const align = item.bulletAlign === "center" ? "center" : "left";
      // Share the first text baseline even when inline formatting enlarges a word.
      const shared = "vertical-align:baseline;padding-bottom:2px;";
      const marker = paint(color("resultBulletColor"), shared);
      const body = paint(color("color"), `${shared}text-align:${align};`);
      const markerCell = item.marker === "none" ? "" :
        `<td valign="baseline" width="${comparison ? 11 : 8}" align="left" ${marker}>${item.marker === "dash" ? "-" : "&bull;"}</td>`;
      const row = `<tr>${markerCell}<td ${field(index, i + 1)} valign="baseline" align="${align}" ${body}>${editing ? "" : resultCopy(item, i + 1)}</td></tr>`;
      if (align === "left" || !markerCell) return row;
      // Center the marker together with its copy, keeping wrapped lines in the text cell.
      return `<tr><td align="center"><table role="presentation" align="center" cellpadding="0" cellspacing="0" border="0" style="width:auto;max-width:100%;margin:0 auto;border-collapse:collapse;">${row}</table></td></tr>`;
    }).join("");
    if (!rows) return "";
    // One auto-sized table shares the marker column and centers the entire list.
    // On mobile keep the list flush with the heading beside the image.
    if (!mobile && (item.bulletAlign ?? "group") === "group") {
      return `<table role="presentation" align="center" cellpadding="0" cellspacing="0" border="0" style="width:auto;max-width:100%;margin:0 auto;table-layout:auto;border-collapse:collapse;">${rows}</table>`;
    }
    return table + rows + "</table>";
  }
  function desktopRows() {
    // Balance rows so a fourth chart creates two pairs instead of a squeezed fourth column.
    const groups: string[] = [];
    const count = Math.ceil(items.length / 3);
    let start = 0;
    for (let group = 0; group < count; group++) {
      const length = Math.ceil((items.length - start) / (count - group));
      const charts = items.slice(start, start + length);
      const headings = charts.map((item, i) => heading(item, start + i, false));
      const lists = charts.map((item, i) => bullets(item, start + i));
      const hasCopy = headings.some(Boolean) || lists.some(Boolean);
      const row = (content: (item: ResultItem, index: number) => string, image = false) =>
        "<tr>" + charts.map((item, i) => {
          const edge = i ? `border-left:${line};` : "";
          return `<td valign="${image ? "middle" : "top"}" align="center" style="${edge}padding:${image ? (hasCopy ? "4px 5px 9px" : "0 5px") : "0 5px"};">${content(item, start + i)}</td>`;
        }).join("") + "</tr>";
      // A chart without a heading should not inherit its neighbour's heading gap.
      const copy = headings.every(Boolean)
        ? row((_, i) => headings[i - start]) + (lists.some(Boolean) ? row((_, i) => lists[i - start]) : "")
        : hasCopy ? row((_, i) => headings[i - start] + lists[i - start]) : "";
      const rows = row(item => picture(item, false), true) + copy;
      const gap = group ? `border-top:${line};padding-top:8px;` : "";
      groups.push(`<tr><td style="${gap}padding-bottom:${group + 1 < count ? 8 : 0}px;">${table}${rows}</table></td></tr>`);
      start += length;
    }
    return groups.join("");
  }
  function mobileRows() {
    return items.map((item, i) => {
      const edge = i ? `border-top:${line};` : "";
      const image = `<td align="center" valign="middle" width="36%" style="padding-right:10px;">${picture(item, true)}</td>`;
      const body = heading(item, i, true) + bullets(item, i, true);
      if (!body) return `<tr><td align="center" style="${edge}padding:${i ? 12 : 0}px 0 ${i < items.length - 1 ? 12 : 0}px;">${picture(item, true)}</td></tr>`;
      return `<tr><td style="${edge}padding:16px 0;">${table}<tr>${image}<td valign="middle">${body}</td></tr></table></td></tr>`;
    }).join("");
  }
  function comparisonRows(mobile: boolean) {
    const gap = (side: keyof typeof DIVIDER_SPACING) => {
      const value = component.resultDividerSpacing?.[side];
      return typeof value === "number" && Number.isFinite(value)
        ? Math.min(MAX_DIVIDER_SPACING, Math.max(0, value)) : DIVIDER_SPACING[side];
    };
    const imageGap = typeof component.resultImageTextGap === "number" && Number.isFinite(component.resultImageTextGap)
      ? Math.min(40, Math.max(0, component.resultImageTextGap)) : DEFAULT_IMAGE_TEXT_GAP;
    const columns = mobile ? 1 : 2;
    const rows: string[] = [];
    for (let start = 0; start < items.length; start += columns) {
      const pair = items.slice(start, start + columns);
      const cells = pair.map((item, offset) => {
        const index = start + offset;
        const caption = heading(item, index, false);
        const copy = bullets(item, index);
        const graphic = picture(item, mobile) + caption;
        const edge = offset ? `border-left:${line};` : "";
        const width = pair.length === 1 ? "100%" : "50%";
        const graphicWidth = Math.max(72, Math.min(160, Math.round(item.imageWidth || 58)));
        const content = graphic && copy
          ? `${table}<tr><td width="${graphicWidth}" align="center" valign="middle">${graphic}</td><td valign="middle" style="padding-left:${imageGap}px;">${copy}</td></tr></table>`
          : graphic || copy;
        const left = offset ? gap("right") : 4;
        const right = offset + 1 < pair.length ? gap("left") : 4;
        return `<td width="${width}" align="center" valign="middle" style="${edge}padding:0 ${right}px 0 ${left}px;">${content}</td>`;
      });
      const separator = start ? `border-top:${line};padding-top:${gap("below")}px;` : "";
      const bottom = start + columns < items.length ? `padding-bottom:${gap("above")}px;` : "";
      rows.push(`<tr><td style="${separator}${bottom}">${table}<tr>${cells.join("")}</tr></table></td></tr>`);
    }
    return rows.join("");
  }
  function layout(mobile: boolean) {
    const visibility = mode ? "" : mobile ? 'class="mbl-show-table"' : 'class="desk-show-table"';
    // Keep gutters transparent and outside the painted chart table.
    const background = `background-color:${fill}!important;background-image:linear-gradient(${fill},${fill})!important;`;
    const block = `${table}<tr><td bgcolor="${fill}" class="elzonris-fill-${fill.slice(1)}" style="${background}">${table}${comparison ? comparisonRows(mobile) : mobile ? mobileRows() : desktopRows()}</table></td></tr></table>`;
    return `<table ${visibility} role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="${!mode && mobile ? "display:none;mso-hide:all;" : ""}table-layout:fixed;width:100%;"><tr><td style="padding:${inset};">${block}</td></tr></table>`;
  }
  if (mode) return component.displayType === (mode === "mobile" ? "desktop-only" : "mobile-only") ? "" : layout(mode === "mobile");
  return (component.displayType === "mobile-only" ? "" : layout(false)) +
    (component.displayType === "desktop-only" ? "" : `<!--[if !mso]><!-->${layout(true)}<!--<![endif]-->`);
}
