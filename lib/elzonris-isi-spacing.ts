import { normalizeHighlightInk } from "./email-dark-mode";
import type { EmailComponent } from "@/types/email-builder";

const legacyHeights = [15, 5, 15, 5, 10, 5, 5, 5, 15, 5, 15, 5, 5, 15, 1, 15, 15, 10];
const approvedHeights = [10, 10, 20, 10, 10, 10, 10, 6, 15, 10, 15, 10, 6, 15, 10, 10, 10, 10];

export function applyElzonrisIsiSpacing(html: string): string {
  // Existing emailers store a copy of the original markup. Update only the
  // original spacer pattern so custom layouts keep their own spacing.
  const spacer = /(<td\b[^>]*\bheight\s*=\s*["'])(\d+)(["'][^>]*\bline-height\s*:\s*)(\d+)(px\b[^>]*>\s*(?:&nbsp;|\u00a0)\s*<\/td>)/gi;
  const cells = [...html.matchAll(spacer)];
  const withDisclosure = cells.length === legacyHeights.length + 1;
  const original = withDisclosure ? [...legacyHeights.slice(0, -1), 15, 15] : legacyHeights;
  const approved = withDisclosure ? [...approvedHeights.slice(0, -1), 15, 15] : approvedHeights;
  if (cells.length !== original.length ||
      !cells.every((cell, index) => Number(cell[2]) === original[index] && Number(cell[4]) === original[index])) {
    return html;
  }

  let index = 0;
  return html.replace(spacer, (_cell, before, _height, between, _lineHeight, after) => {
    const height = approved[index++];
    return `${before}${height}${between}${height}${after}`;
  });
}

function tightenElzonrisBulletGap(html: string): string {
  // Replace the original percentage-width marker and its extra spacer with
  // one fixed-width cell so the indent stays the same at every output width.
  const legacyBulletRow = /(<td\b[^>]*\swidth\s*=\s*["']2%["'][^>]*>)(\s*(?:<(?:span|font|strong|b|em|i|u)\b[^>]*>\s*)*(?:•|&bull;|&#8226;|&#x2022;)(?:\s|&nbsp;|<\/(?:span|font|strong|b|em|i|u)>)*<\/td>)\s*<td\b[^>]*\swidth\s*=\s*["']5["'][^>]*\bline-height\s*:\s*1px[^>]*>\s*(?:&nbsp;|\u00a0)\s*<\/td>(?=\s*<td\b)/gi;
  return html.replace(legacyBulletRow, (_row, markerCell, markerContents) =>
    markerCell.replace(/(\swidth\s*=\s*)(["'])2%\2/i, (_width: string, prefix: string, quote: string) => `${prefix}${quote}9${quote}`) + markerContents,
  );
}

const previousIsiLinks = new Map([
  ["https://rxmenarinistemline.com/ELZONRIS_US_Full_Prescribing_Information.pdf", "http://pi.elzonris.com/"],
  ["https://www.fda.gov/safety/medwatch-fda-safety-information-and-adverse-event-reporting-program", "https://www.fda.gov/medwatch"],
]);

export function renderElzonrisIsi(
  html: string,
  colors: Pick<EmailComponent, "isiHeadingColor" | "isiBulletColor" | "color" | "linkColor"> = {},
  protectColor?: (tag: string, color: string) => string,
  editing = false,
): string {
  const linkedHtml = tightenElzonrisBulletGap(applyElzonrisIsiSpacing(serializeElzonrisIsi(html))).replace(/<a\b(?:[^"'<>]|"[^"]*"|'[^']*')*>/gi, anchor =>
    /\sdata-email-edited-link=/.test(anchor) ? anchor : anchor.replace(/(\shref\s*=\s*)(["'])(.*?)\2/i, (attribute, prefix, quote, href) => {
      const current = previousIsiLinks.get(href);
      return current ? `${prefix}${quote}${current}${quote}` : attribute;
    }),
  );

  // Identify the defaults in the saved table markup so custom HTML colors are preserved.
  return linkedHtml.replace(/<(a|td|span)\b(?:[^"'<>]|"[^"]*"|'[^']*')*>/gi, (tag, element, offset) => {
    const selectedColor = tag.match(/\s(?:data-email-selection-color|data-orserdu-isi-bullet-color)=(["'])(#[\da-f]{6})\1/i)?.[2];
    if (selectedColor) return protectColor ? protectColor(tag, selectedColor.toLowerCase()) : tag;

    const isLink = element.toLowerCase() === "a";
    // Give pasted links a concrete brand color before shared email processing
    // supplies its generic blue fallback. Keep explicit custom colors.
    if (isLink && /\shref\s*=/i.test(tag)) {
      const styleAttr = /(\sstyle\s*=\s*)(["'])([\s\S]*?)\2/i;
      const style = tag.match(styleAttr)?.[3];
      if (style === undefined) tag = tag.replace(/>$/, ' style="color:#009877">');
      else if (!/(?:^|;)\s*color\s*:/i.test(style)) {
        tag = tag.replace(styleAttr, (_attr, prefix, quote) => `${prefix}${quote}color:#009877;${style}${quote}`);
      }
    }
    const isBullet = element.toLowerCase() === "td" &&
      /^\s*(?:•|&bull;|&#8226;|&#x2022;)(?:\s|&nbsp;)*<\/td>/i.test(linkedHtml.slice(offset + tag.length));

    let appliedColor: string | undefined;
    // Older ISI tables used taller lines on links and bullet markers.
    if (isLink || isBullet || /font-size:\s*12px/i.test(tag)) {
      tag = tag.replace(/line-height:\s*(?:16|18)px/gi, "line-height:14px");
    }
    const updatedTag = tag.replace(/(\sstyle\s*=\s*)(["'])([\s\S]*?)\2/i, (attribute, prefix, quote, style: string) => {
      const updated = style.replace(/(^|;)\s*color\s*:\s*([^;!]+?)(?=\s*(?:;|$))/gi, (declaration, separator, previous: string) => {
        const color = normalizeHighlightInk(previous);
        const role = isLink ? (color === "#009877" ? "linkColor" : undefined)
          : isBullet ? "isiBulletColor"
          : color === "#009877" ? "isiHeadingColor"
          : color === "#646464" ? "color"
          : undefined;
        if (!role || !color) return declaration;
        if (editing) return `${separator}color:var(--elzonris-isi-${role},${color})`;
        const replacement = colors[role];
        if (!replacement || !/^#[\da-f]{6}$/i.test(replacement)) return declaration;
        appliedColor = replacement.toLowerCase();
        return `${separator}color:${appliedColor}`;
      });
      return updated === style ? attribute : `${prefix}${quote}${updated}${quote}`;
    });
    return appliedColor && protectColor ? protectColor(updatedTag, appliedColor) : updatedTag;
  });
}


// Remove canvas-only color variables before storing the edited table.
export function serializeElzonrisIsi(html: string): string {
  return html.replace(/<(?:a|td|span)\b(?:[^"'<>]|"[^"]*"|'[^']*')*>/gi, tag =>
    tag.replace(/(\sstyle\s*=\s*)(["'])([\s\S]*?)\2/i, (_attribute, prefix, quote, style: string) =>
      `${prefix}${quote}${style.replace(/var\(--elzonris-isi-(?:linkColor|isiBulletColor|isiHeadingColor|color),\s*(#[\da-f]{6})\)/gi, "$1")}${quote}`,
    ),
  );
}
