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
    return `bgcolor="${fill}" class="ae-${fill.slice(1)}-${ink.slice(1)}" style="${css}"`;
  }
  function field(index: number, key: number) {
    return editing ? `data-result-field="${index}:${key}"` : "";
  }
  function picture(item: ResultItem, mobile: boolean) {
    const size = item.imageWidth ? Math.max(24, Math.min(160, Math.round(item.imageWidth))) : mobile ? 76 : 70;
    return `<img src="${esc(item.src)}" alt="${esc(item.alt)}" width="${size}" style="display:block;width:${size}px;max-width:100%;height:auto;border:0;margin:0 auto;">`;
  }
  function heading(item: ResultItem, index: number, mobile: boolean) {
    if (!item.title) return "";
    const css = `font-size:${parseFloat(font) + 1}px;font-weight:bold;padding-bottom:4px;`;
    return `${table}<tr><td ${field(index, 0)} align="${mobile ? "left" : "center"}" ${paint(color("resultHeadingColor"), css)}>${renderTextRuns(item.title, item.formats?.[0])}</td></tr></table>`;
  }
  function bullets(item: ResultItem, index: number) {
    const rows = item.bullets.map((text, i) => {
      if (!text.trim()) return "";
      const marker = paint(color("resultBulletColor"), "padding-bottom:2px;");
      const body = paint(color("color"), "padding-bottom:2px;");
      return `<tr><td valign="top" width="8" align="left" ${marker}>&bull;</td><td ${field(index, i + 1)} valign="top" align="left" ${body}>${renderTextRuns(text, item.formats?.[i + 1])}</td></tr>`;
    }).join("");
    return rows ? table + rows + "</table>" : "";
  }
  function desktopRows() {
    // Shared rows keep the headings and bullet lists aligned even with different image sizes.
    const row = (content: (item: ResultItem, index: number) => string, image = false) =>
      "<tr>" + items.map((item, i) => {
        const edge = i ? `border-left:${line};` : "";
        return `<td valign="${image ? "middle" : "top"}" align="center" style="${edge}padding:${image ? "4px 5px 9px" : "0 5px"};">${content(item, i)}</td>`;
      }).join("") + "</tr>";
    return row(item => picture(item, false), true) + row((item, i) => heading(item, i, false)) + row(bullets);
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
