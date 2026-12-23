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
  bulletAlign?: "left" | "center";
  richText?: boolean;
  // Field 0 is the heading. Remaining keys index the bullet list from 1.
  formats?: Record<number, TextRun[]>;
};
export const DEFAULT_RESULTS: ResultItem[] = [
  { src: "/elzonris-rate-54.png", alt: "54%", title: "CR/CRc rate*",
    bullets: ["88% (other cohorts, n=16)", "72% (all cohorts, n=29†)", "Primary endpoint in pivotal cohort"] },
  { src: "/elzonris-rate-77.png", alt: "77%", title: "ORR",
    bullets: ["100% (other cohorts, n=16)", "90% (all cohorts, n=29†)", "Secondary endpoint"] },
  { src: "/elzonris-rate-46.png", alt: "46%", title: "of patients bridged to SCT",
    bullets: ["44% (other cohorts, n=16)", "45% (all cohorts, n=29†)", "Secondary endpoint"] },
];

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

export function removeResultBullet(item: ResultItem, index: number): ResultItem {
  const formats: ResultItem["formats"] = {};
  for (const [key, runs] of Object.entries(item.formats ?? {})) {
    const field = Number(key);
    if (field !== index + 1) formats[field > index + 1 ? field - 1 : field] = runs;
  }
  return { ...item, formats, bullets: item.bullets.filter((_, i) => i !== index) };
}

const table = '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="border-collapse:collapse;table-layout:fixed;">';
export function renderResults(component: EmailComponent, mode?: "desktop" | "mobile", nested = false, editing = false) {
  const items = component.results ?? DEFAULT_RESULTS;
  const color = (key: keyof typeof RESULT_COLORS) => normalizeHighlightInk(component[key] || "") ?? RESULT_COLORS[key];
  const fill = color("backgroundColor");
  const line = "1px solid " + color("resultLineColor");
  const padding = getEmailComponentPadding(component.padding, "12px 20px", nested, component.paddingEdited ?? component.padding !== undefined);
  const inset = /^(?:\d+(?:\.\d+)?(?:px|%)?\s*){1,4}$/.test(padding) ? padding : "12px 20px";
  const px = (raw: string | undefined, fallback: number) => raw && /^\d+(?:\.\d+)?px$/.test(raw) ? raw : fallback + "px";
  const font = px(component.fontSize, 11);
  const leading = px(component.lineHeight, 15);
  function paint(ink: string, extra: string) {
    const css = `background-color:${fill}!important;${orserduInkStyle(ink)}font-family:Arial,sans-serif;font-size:${font};line-height:${leading};mso-line-height-rule:at-least;overflow-wrap:anywhere;word-wrap:break-word;${extra}`;
    return `bgcolor="${fill}" class="ae-${fill.slice(1)}-${ink.slice(1)} results-copy" style="${css}"`;
  }
  function field(index: number, key: number) {
    return editing ? `data-result-field="${index}:${key}"` : "";
  }
  function picture(item: ResultItem, mobile: boolean) {
    const size = item.imageWidth ? Math.max(24, Math.min(160, Math.round(item.imageWidth))) : mobile ? 76 : 70;
    if (!item.src) return editing ? '<div style="padding:8px;font:12px Arial;color:#475569;background:#f1f5f9;">Add image</div>' : "";
    return `<img src="${esc(item.src)}" alt="${esc(item.alt)}" width="${size}" style="display:block;width:${size}px;max-width:100%;height:auto;border:0;margin:0 auto;">`;
  }
  function heading(item: ResultItem, index: number, mobile: boolean) {
    if (!editing && !item.title) return "";
    const css = `font-size:${parseFloat(font) + 1}px;font-weight:bold;padding-bottom:4px;`;
    return `${table}<tr><td ${field(index, 0)} align="${mobile ? "left" : "center"}" ${paint(color("resultHeadingColor"), css)}>${editing ? "" : resultCopy(item, 0)}</td></tr></table>`;
  }
  function bullets(item: ResultItem, index: number) {
    const rows = item.bullets.map((text, i) => {
      if (!editing && !text.trim()) return "";
      const align = item.bulletAlign === "center" ? "center" : "left";
      const marker = paint(color("resultBulletColor"), "padding-bottom:2px;");
      const body = paint(color("color"), `padding-bottom:2px;text-align:${align};`);
      const row = `<tr><td valign="top" width="8" align="left" ${marker}>&bull;</td><td ${field(index, i + 1)} valign="top" align="${align}" ${body}>${editing ? "" : resultCopy(item, i + 1)}</td></tr>`;
      if (align === "left") return row;
      // Center the marker together with its copy, keeping wrapped lines in the text cell.
      return `<tr><td align="center"><table role="presentation" align="center" cellpadding="0" cellspacing="0" border="0" style="width:auto;max-width:100%;margin:0 auto;border-collapse:collapse;">${row}</table></td></tr>`;
    }).join("");
    return rows ? table + rows + "</table>" : "";
  }
  function desktopRows() {
    // Balance rows so a fourth chart creates two pairs instead of a squeezed fourth column.
    const groups: string[] = [];
    const count = Math.ceil(items.length / 3);
    let start = 0;
    for (let group = 0; group < count; group++) {
      const length = Math.ceil((items.length - start) / (count - group));
      const charts = items.slice(start, start + length);
      const row = (content: (item: ResultItem, index: number) => string, image = false) =>
        "<tr>" + charts.map((item, i) => {
          const edge = i ? `border-left:${line};` : "";
          return `<td valign="${image ? "middle" : "top"}" align="center" style="${edge}padding:${image ? "4px 5px 9px" : "0 5px"};">${content(item, start + i)}</td>`;
        }).join("") + "</tr>";
      const rows = row(item => picture(item, false), true) + row((item, i) => heading(item, i, false)) + row(bullets);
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
      const body = heading(item, i, true) + bullets(item, i);
      return `<tr><td style="${edge}padding:16px 0;">${table}<tr>${image}<td valign="middle">${body}</td></tr></table></td></tr>`;
    }).join("");
  }
  function layout(mobile: boolean) {
    const visibility = mode ? "" : mobile ? 'class="mbl-show-table"' : 'class="desk-show-table"';
    // Keep gutters transparent and outside the painted chart table.
    const background = `background-color:${fill}!important;background-image:linear-gradient(${fill},${fill})!important;`;
    const block = `${table}<tr><td bgcolor="${fill}" class="elzonris-fill-${fill.slice(1)}" style="${background}">${table}${mobile ? mobileRows() : desktopRows()}</table></td></tr></table>`;
    return `<table ${visibility} role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="${!mode && mobile ? "display:none;mso-hide:all;" : ""}table-layout:fixed;width:100%;"><tr><td style="padding:${inset};">${block}</td></tr></table>`;
  }
  if (mode) return component.displayType === (mode === "mobile" ? "desktop-only" : "mobile-only") ? "" : layout(mode === "mobile");
  return (component.displayType === "mobile-only" ? "" : layout(false)) +
    (component.displayType === "desktop-only" ? "" : `<!--[if !mso]><!-->${layout(true)}<!--<![endif]-->`);
}
