import type { EmailComponent } from "@/types/email-builder";
import { isEmailLinkUrl } from "./email-links";
import { escapeHtmlText as escape } from "./escape-html-text";
import { normalizeHighlightInk, orserduColorClass, orserduInkStyle } from "./email-dark-mode";

export function renderPrescribingInfo(c: EmailComponent, mode?: "desktop" | "mobile") {
  const mobileOnly = c.displayType === "mobile-only";
  const desktopOnly = c.displayType === "desktop-only";
  if ((mode === "desktop" && mobileOnly) || (mode === "mobile" && desktopOnly)) return "";
  const visibility = mode ? "" : mobileOnly ? " mbl-show-table" : desktopOnly ? " desk-show-table" : "";
  const hidden = !mode && mobileOnly ? ' style="display:none;mso-hide:all;"' : "";
  const ink = normalizeHighlightInk(c.color || "") || "#000000";
  const green = normalizeHighlightInk(c.linkColor || "") || "#009877";
  const link = (label: string, href = "", title = "") => {
    const url = href.trim().replace(/&amp;/gi, "&");
    if (!isEmailLinkUrl(url)) return label;
    const tooltip = title ? ` title="${escape(title)}"` : "";
    return `<a href="${escape(url)}" target="_blank" rel="noopener noreferrer"${tooltip} class="${orserduColorClass(green)}" style="${orserduInkStyle(green)}font-weight:bold;text-decoration:underline!important;">${label}</a>`;
  };
  const style = `font-family:Arial,sans-serif;font-size:${escape(c.fontSize || "12px")};line-height:${escape(c.lineHeight || "14px")};font-weight:bold;color:${ink};`;
  const row = (copy: string) => `<tr><td align="left" valign="top" style="${style}">${copy}</td></tr>`;
  return `<table role="presentation" class="darkmode${visibility}"${hidden} width="100%" align="center" bgcolor="#FFFFFF" border="0" cellspacing="0" cellpadding="0">
    <tbody><tr><td style="padding:${escape(c.padding || "0 30px")};">
      <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0"><tbody>
        ${row(`Please see Full ${link("Prescribing Information", c.piHref, c.piTitle)}, including Boxed WARNING.`)}
        <tr><td height="2" style="font-size:0;line-height:2px;mso-line-height-rule:exactly;">&nbsp;</td></tr>
        ${row(`Please click ${link("here", c.isiHref, c.isiTitle)} for Important Safety Information, including Boxed WARNING.`)}
      </tbody></table>
    </td></tr></tbody>
  </table>`;
}
