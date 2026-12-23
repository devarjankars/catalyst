import type { EmailComponent } from "@/types/email-builder";
import { escapeHtmlText as esc } from "./escape-html-text";
import { normalizeHighlightInk, orserduInkStyle } from "./email-dark-mode";
import { getEmailComponentPadding } from "./email-padding";

export type ResultItem = { src: string; alt: string; title: string; bullets: string[] };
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
const copy = (text: string) => esc(text).replace(/\r?\n/g, "<br>");

export function renderResults(component: EmailComponent, mode?: "desktop" | "mobile", nested = false) {
  const items = component.results ?? DEFAULT_RESULTS;
  const color = (key: keyof typeof RESULT_COLORS) => normalizeHighlightInk(component[key] || "") ?? RESULT_COLORS[key];
  const fill = color("backgroundColor");
  const line = "1px solid " + color("resultLineColor");
  const padding = getEmailComponentPadding(component.padding, "12px 20px", nested, component.paddingEdited);
  const inset = /^(?:\d+(?:\.\d+)?(?:px|%)?\s*){1,4}$/.test(padding) ? padding : "12px 20px";
  const px = (raw: string | undefined, fallback: number) => raw && /^\d+(?:\.\d+)?px$/.test(raw) ? raw : fallback + "px";
  const font = px(component.fontSize, 11);
  const leading = px(component.lineHeight, 15);
  const paint = (ink: string) => `bgcolor="${fill}" class="ae-${fill.slice(1)}-${ink.slice(1)}" style="background-color:${fill}!important;${orserduInkStyle(ink)}font-family:Arial,sans-serif;font-size:${font};line-height:${leading};mso-line-height-rule:at-least;`;
  function panel(item: ResultItem, mobile: boolean) {
    const size = mobile ? 76 : 70;
    const picture = `<td align="center" valign="middle" ${mobile ? 'width="30%"' : ""} style="padding:${mobile ? "0 10px 0 0" : "0 0 9px"};"><img src="${esc(item.src)}" alt="${esc(item.alt)}" width="${size}" style="display:block;width:${size}px;max-width:100%;height:auto;border:0;margin:0 auto;"></td>`;
    const heading = item.title ? `<tr><td align="${mobile ? "left" : "center"}" ${paint(color("resultHeadingColor"))}font-size:${parseFloat(font)+1}px;font-weight:bold;padding-bottom:4px;">${copy(item.title)}</td></tr>` : "";
    const rows = item.bullets.filter(text => text.trim()).map(text =>
      `<tr><td valign="top" width="8" align="left" ${paint(color("resultBulletColor"))}padding-bottom:2px;">&bull;</td><td valign="top" align="left" ${paint(color("color"))}padding-bottom:2px;overflow-wrap:anywhere;word-wrap:break-word;">${copy(text)}</td></tr>`
    ).join("");
    const content = `<td valign="middle">${table}${heading}<tr><td>${table}${rows}</table></td></tr></table></td>`;
    return `${table}<tr>${picture}${mobile ? "" : "</tr><tr>"}${content}</tr></table>`;
  }
  function layout(mobile: boolean) {
    const cells = items.map((item, i) => {
      const edge = i ? `border-${mobile ? "top" : "left"}:${line};` : "";
      const body = panel(item, mobile);
      return mobile
        ? `<tr><td style="${edge}padding:16px 0;">${body}</td></tr>`
        : `<td valign="top" width="33%" style="${edge}padding:4px 5px;">${body}</td>`;
    }).join("");
    const visibility = mode ? "" : mobile ? 'class="mbl-show-table" style="display:none;mso-hide:all;"' : 'class="desk-show-table"';
    return `<table ${visibility} role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td bgcolor="${fill}" class="elzonris-fill-${fill.slice(1)}" style="padding:${inset};background-color:${fill}!important;background-image:linear-gradient(${fill},${fill})!important;">${table}${mobile ? cells : "<tr>" + cells + "</tr>"}</table></td></tr></table>`;
  }
  if (mode) return component.displayType === (mode === "mobile" ? "desktop-only" : "mobile-only") ? "" : layout(mode === "mobile");
  return (component.displayType === "mobile-only" ? "" : layout(false)) +
    (component.displayType === "desktop-only" ? "" : `<!--[if !mso]><!-->${layout(true)}<!--<![endif]-->`);
}
