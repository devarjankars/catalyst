import { renderElzonrisIsi } from "@/lib/elzonris-isi-spacing";
import { getDividerDimensions } from "@/lib/email-divider";
import { getReferenceLineHeight, getOrserduFooterLinkColor, DEFAULT_CUSTOM_TEXT_COLOR, DEFAULT_CUSTOM_TEXT_LINE_HEIGHT, DEFAULT_CUSTOM_TEXT_FONT_SIZE } from "@/lib/email-text-style";
import type { EmailComponent } from "@/types/email-builder";
import { getEmailFontFaceCss } from "./email-fonts";
import { getDisplayAttributes } from "./style-generator";
import { generateColumnHtml } from "./column-html-generator";
import { compareAsc } from "date-fns";
import { DEFAULT_ORSERDU_FOOTER_LOGO, normalizeHtmlImageSrcs, resolveEmailAssetUrl } from "./asset-url";
import { applyTextParagraphSpacing } from "./text-paragraph-spacing";
import { DEFAULT_IMAGE_TEXT_OUTER_PADDING, imageTextMarker, imageTextRows } from "./orserdu-image-text";
import { DEFAULT_ORSERDU_REPORT_LINK_COLOR, normalizeOrserduReportLinkItem } from "./orserdu-report-links";
import { getOrserduIsiBulletSpacing, getOrserduIsiOuterPadding, getOrserduIsiPadding, getOrserduIsiSelectPadding } from "./orserdu-isi-padding";
import { preventJobCodeAutoLinking } from "./job-code";
import { getEmailShapeStyle } from "@/lib/email-shape";
import { getEmailComponentPadding } from "./email-padding";
import { EMAIL_DARK_MODE_CSS, EMAIL_DARK_MODE_STYLE_MARKER, highlightUsesWhiteInDarkMode, normalizeHighlightInk, orserduColorClass, orserduInkStyle, prepareEmailHtml, resolveBoxInk, resolveImageTextColor } from "./email-dark-mode";
import {
  GERON_ISI_HTML,
  GERON_MEDICATION_GUIDE_URL,
  GERON_PRESCRIBING_INFORMATION_URL,
  renderGeronIsiHtml,
} from "@/data/geron-isi-html";
import {
  GERON_FOOTER_COPYRIGHT,
  GERON_FOOTER_HTML,
  GERON_FOOTER_JOB_CODE,
  GERON_LOGO_HREF,
  GERON_RYTELO_LOGO_HREF,
  renderGeronFooterHtml,
} from "@/data/geron-footer-html";

function escapeHtmlText(value: string): string {
  return value.replace(/[&<>"']/g, (character) => {
    const entities: Record<string, string> = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };
    return entities[character];
  });
}

function applyPaddingToCell(html: string, cellMatch: RegExpExecArray, padding: string): string {
  const cellTag = cellMatch[0];
  const styleMatch = /\sstyle=(["'])(.*?)\1/i.exec(cellTag);
  let updatedCellTag: string;
  if (styleMatch) {
    const cleanedStyle = styleMatch[2]
      .replace(/(^|;)\s*padding(?:-[\w-]+)?\s*:[^;]*/gi, "")
      .replace(/^\s*;+|;+\s*$/g, "")
      .trim();
    const nextStyle = [cleanedStyle, `padding: ${padding}`].filter(Boolean).join("; ");
    updatedCellTag = cellTag.replace(styleMatch[0], ` style=${styleMatch[1]}${nextStyle}${styleMatch[1]}`);
  } else {
    updatedCellTag = cellTag.replace(/>$/, ` style="padding: ${padding};">`);
  }

  return html.slice(0, cellMatch.index) + updatedCellTag + html.slice(cellMatch.index + cellTag.length);
}

function applyPaddingToFirstTableCell(html: string, padding: string): string {
  const cellMatch = /<td\b[^>]*>/i.exec(html);
  return cellMatch ? applyPaddingToCell(html, cellMatch, padding) : html;
}

function applyAnimatedIsiPadding(html: string, padding: string): string {
  const wrapperCellMatch = /<td\b[^>]*data-orserdu-isi-padding-wrapper[^>]*>/i.exec(html);
  if (!wrapperCellMatch) {
    return `<table role="presentation" width="100%" border="0" cellpadding="0" cellspacing="0"><tbody><tr><td data-orserdu-isi-padding-wrapper="true" style="padding: ${padding};">${html}</td></tr></tbody></table>`;
  }
  return applyPaddingToCell(html, wrapperCellMatch, padding);
}

function paintOrserduInk(tag: string, color: string): string {
  const colorClass = color === "inherit" ? "" : orserduColorClass(color);
  const declarations = color === "inherit"
    ? "color:inherit !important;-webkit-text-fill-color:inherit !important;"
    : orserduInkStyle(color);
  const classAttribute = /(\sclass\s*=)(["'])([\s\S]*?)\2/i;
  const styleAttribute = /(\sstyle\s*=)(["'])([\s\S]*?)\2/i;
  const ending = /(\s*\/?>)$/;
  const classified = classAttribute.test(tag)
    ? tag.replace(classAttribute, (_match, prefix, quote, classes: string) =>
        `${prefix}${quote}${[...classes.split(/\s+/).filter(name => name && !name.startsWith("orserdu-ink-")), colorClass].filter(Boolean).join(" ")}${quote}`)
    : colorClass ? tag.replace(ending, ` class="${colorClass}"$1`) : tag;
  return styleAttribute.test(classified)
    ? classified.replace(styleAttribute, (_match, prefix, quote, style: string) => {
        const remaining = style.replace(/(^|;)\s*(?:color|-webkit-text-fill-color|mso-style-textfill-type|mso-style-textfill-fill-color)\s*:[^;]+/gi, "").replace(/^;+/, "");
        return `${prefix}${quote}${declarations}${remaining}${quote}`;
      })
    : classified.replace(ending, ` style="${declarations}"$1`);
}

function formatEmailInk(html: string, ink: string | null, whiteInDarkMode = false) {
  const stack: { name: string; color: string | null; custom: boolean }[] = [];
  let hasDifferentInk = false;
  const copy = html.replace(/<!--[\s\S]*?-->|<\/?[a-z](?:[^"'<>]|"[^"]*"|'[^']*')*>|[^<]+|</gi, token => {
    if (token.startsWith("<!--")) return token;
    const tag = token.match(/^<(\/?)([a-z][\w-]*)/i);
    if (tag) {
      const name = tag[2].toLowerCase();
      if (tag[1]) {
        const index = stack.map(element => element.name).lastIndexOf(name);
        if (index !== -1) stack.splice(index);
      } else if (!/^(?:area|br|col|hr|img|input|source|wbr)$/.test(name) && !token.endsWith("/>")) {
        const parent = stack[stack.length - 1];
        const style = token.match(/\sstyle\s*=\s*(["'])([\s\S]*?)\1/i)?.[2];
        const explicit = style?.match(/(?:^|;)\s*color\s*:\s*([^;!]+)/i)?.[1] ??
          (name === "font" ? token.match(/\scolor\s*=\s*(["'])(.*?)\1/i)?.[2] : undefined);
        const hasExplicitInk = explicit !== undefined && explicit.trim().toLowerCase() !== "inherit";
        const custom = hasExplicitInk || !!parent?.custom;
        const protectedInk = /\sclass\s*=\s*(["'])[^"']*\borserdu-ink-[a-f0-9]{6}\b[^"']*\1/i.test(token);
        const color = hasExplicitInk
          ? (ink || protectedInk ? normalizeHighlightInk(explicit) : null)
          : parent ? parent.color : ink;
        stack.push({ name, color, custom });
      }
      return token;
    }
    if (!token.trim()) return token;
    const parent = stack[stack.length - 1];
    const color = parent ? parent.color : ink;
    hasDifferentInk ||= color !== ink;
    if (!color) return token;
    const adapt = whiteInDarkMode && !parent?.custom;
    const css = adapt && color !== "#ffffff" ? orserduInkStyle(color).replace(/ !important/g, "") : orserduInkStyle(color);
    // The color attribute still gives the glyphs a color if a mail client removes the CSS.
    return `<font color="${color}" class="${orserduColorClass(color)}${adapt ? " orserdu-highlight-ink" : ""}" style="${css}">${token}</font>`;
  });
  return { copy, hasDifferentInk };
}

function formatAdaptiveBoxCopy(html: string, color: string, background?: string, preserveColor = false) {
  const ink = (preserveColor && normalizeHighlightInk(color)) || resolveBoxInk(color, background ?? "#ffffff");
  const darkWhite = !preserveColor && (!background || highlightUsesWhiteInDarkMode(background));
  const textClass = orserduColorClass(ink);
  const textStyle = orserduInkStyle(ink);
  const formatted = formatEmailInk(html, ink, darkWhite);
  const copy = background && ink === "#ffffff" && !formatted.hasDifferentInk
    ? `<div class="orserdu-gmail-screen"><div class="orserdu-gmail-difference ${textClass}" style="${textStyle}">${formatted.copy}</div></div>`
    : formatted.copy;
  return { copy, textStyle, classes: `${textClass}${darkWhite ? " orserdu-highlight-dark-white" : ""}` };
}

function applyOrserduBulletColor(html: string, color?: string): string {
  const defaultColor = color && /^#[0-9a-f]{6}$/i.test(color) ? color : undefined;

  const marker = /(<td\b[^>]*>)((?:(?:<\/?(?:span|font|b|strong|i|em|u)\b[^>]*>)|\s|&nbsp;)*)(•|&bull;|&#0*8226;|&#x0*2022;)((?:(?:<\/?(?:span|font|b|strong|i|em|u)\b[^>]*>)|\s|&nbsp;)*)(<\/td>)/gi;

  return html.replace(marker, (_match, cell, before, bullet, after, close) => {
    const override = cell.match(/\sdata-orserdu-isi-bullet-color=(["'])(#[0-9a-f]{6})\1/i)?.[2];
    const cellStyle = cell.match(/\sstyle\s*=\s*(["'])(.*?)\1/i)?.[2];
    const savedColor = cellStyle?.match(/(?:^|;)\s*color\s*:\s*(#[0-9a-f]{6})(?=$|[\s;!])/i)?.[1];
    const markerColor = override ?? defaultColor ?? savedColor ?? "#69d6b5";

    const paintWrappers = (text: string) => text.replace(
      /<(?:span|font|b|strong|i|em|u)\b[^>]*>/gi,
      (tag) => paintOrserduInk(tag, markerColor),
    );
    return paintOrserduInk(cell, markerColor) + paintWrappers(before) + bullet + paintWrappers(after) + close;
  });
}

function generateComponentHTMLInternal(component: EmailComponent, pdfMode?: 'desktop' | 'mobile', isNested = false): string {
  if (!component) return ""; // Defensive check
  if ((component.type === "isi" || component.type === "orserdu-isi-animated") && component.isiHtml) {
    const padding = getOrserduIsiOuterPadding(component.padding, isNested);
    const html = component.type === "isi"
      ? applyPaddingToFirstTableCell(component.isiHtml, padding)
      : applyAnimatedIsiPadding(component.isiHtml, padding);
    return applyOrserduBulletColor(html, component.isiBulletColor);
  }
  switch (component.type) {
    case "section":
      return generateColumnHtml(component, child => generateComponentHTML(child, pdfMode, true));

    case "elzonris-trademark-info":
    case "text": {
      const display = (component.displayType ||
        "all") as EmailComponent["displayType"];

      const { classAttr, innerStyle } = getDisplayAttributes(display);

      const bg = component.backgroundColor || "transparent";

      const divStyle = `
        font-size: ${component.fontSize || "12px"};
        color: ${component.color || "#000000"};
        text-align: ${component.textAlign || "left"};
        font-weight: ${component.fontWeight || "normal"};
        font-family: ${component.fontFamily || "Arial, sans-serif"};
        line-height: ${component.lineHeight || "14px"};
      `.trim();
      const paragraphSpacing = Math.max(0, Math.min(200, Number(component.paragraphSpacingPx) || 0));
      const spacedContent = applyTextParagraphSpacing(component.content || "", paragraphSpacing, false);
      const textContent = component.type === "elzonris-trademark-info"
        ? formatEmailInk(spacedContent, normalizeHighlightInk(component.color || "#646464")).copy
        : spacedContent;

      return `
        <table
          role="presentation"
          width="100%"
          cellspacing="0"
          cellpadding="0"
          border="0"
          ${innerStyle ? `style="${innerStyle}"` : ""}
          ${display === "mobile-only" ? 'class="mbl-show-table"' : display === "desktop-only" ? 'class="desk-show-table"' : ""}
        >
          <tbody>
            <tr>
              <td
                style="padding: ${getEmailComponentPadding(component.padding, "15px 20px 15px 20px", isNested, component.paddingEdited)}; background-color: ${bg};"
                ${bg !== "transparent" ? `bgcolor="${bg}"` : ""}
                ${display === "mobile-only" ? 'class="mbl-show-cell"' : display === "desktop-only" ? 'class="desk-show-cell"' : ""}
              >
                <div style="${divStyle}">
                  ${textContent}
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      `;
    }

    case "image": {
      const display = (component.displayType ||
        "all") as EmailComponent["displayType"];
      const { classAttr, innerStyle } = getDisplayAttributes(display);

      const imgStyle = `
        width: ${component.width || "100%"};
        height: ${component.height || "auto"};
        max-width:${component.maxWidth || "100%"};
      `.trim();

      return `
        <table
          role="presentation"
          width="100%"
          cellspacing="0"
          cellpadding="0"
          border="0"
          align="center"
           ${innerStyle ? `style="${innerStyle}"` : ""}
        ${display === "mobile-only" ? 'class="mbl-show-table"' : display === "desktop-only" ? 'class="desk-show-table"' : ""}
        >
          <tbody>
            <tr>
              <td width="${(component.width || "100%").toString().replace("px", "")}" ${display === "mobile-only" ? 'class="mbl-show-cell"' : display === "desktop-only" ? 'class="desk-show-cell"' : ""} align='${
                component.textAlign || "center"
              }' style="padding: ${component.padding || "0 20px 0 20px"}; mso-line-height-rule: exactly;">
                 <img 
                    width="${(component.width || "100%").toString().replace(/px$/i, "")}"
                    src="${component.src || ""}" 
                    alt="${component.alt || "Image"}"
                    border="0"
                    style="${imgStyle} display: block;"
                  />
              </td>
            </tr>
          </tbody>
        </table>
      `;
    }

    case "design-shape": {
      const { width, height, borderRadius } = getEmailShapeStyle(component);
      const color = component.backgroundColor || "#006937";
      return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr>
        <td align="center" style="padding:${component.padding || "0"};">
          <table role="presentation" cellspacing="0" cellpadding="0" align="center" style="width:${width};"><tr>
            <td bgcolor="${color}" style="background-color:${color};height:${height};border-radius:${borderRadius};font-size:0;line-height:0;">&nbsp;</td>
          </tr></table>
        </td>
      </tr></table>`;
    }
    case "button": {
      const display = (component.displayType ||
        "all") as EmailComponent["displayType"];
      const { classAttr, innerStyle } = getDisplayAttributes(display);

      const linkStyle = `
        color: ${component.color || "#ffffff"};
        text-decoration: none;
        font-family: Arial, sans-serif;
        font-weight: bold;
        ${innerStyle ? innerStyle : ""}
      `.trim();

      return `
        <table
          role="presentation"
          width="100%"
          cellspacing="0"
          cellpadding="0"
          border="0"
           ${innerStyle ? `style="${innerStyle}"` : ""}
          ${display && display === "mobile-only" ? 'class="mbl-show-table"' : display && display === "desktop-only" ? 'class="desk-show-table"' : ""}
        >
          <tbody>
            <tr>
              <td style="padding: ${component.padding || "0 20px 20px 20px"}; text-align: ${
                component.textAlign || "center"
              };${innerStyle ? innerStyle : ""}">
                <table ${display && display === "mobile-only" ? 'class="mbl-show-table"' : display && display === "desktop-only" ? 'class="desk-show-table"' : ""} cellpadding="0" cellspacing="0" border="0" align="center" ${innerStyle ? `style="${innerStyle}"` : ""}>
                  <tr>
                    <td ${display && display === "mobile-only" ? 'class="mbl-show-cell"' : display && display === "desktop-only" ? 'class="desk-show-cell"' : ""} style="
                      background-color: ${
                        component.backgroundColor || "#007bff"
                      };
                      border-radius: ${component.borderRadius || "4px"};
                      padding: ${component.buttonPadding || "12px 24px"};
                      ${component.buttonOutlineColor ? `border: 1px solid ${component.buttonOutlineColor};` : ""}
                      ${component.buttonGradientColor ? `background-image: linear-gradient(${component.backgroundColor || "#007bff"}, ${component.buttonGradientColor});` : ""}
                      ${component.buttonShadow ? "box-shadow: 0 2px 6px #0004;" : ""}
                      ${component.width ? `width: ${component.width};` : ""}
                      ${component.height ? `height: ${component.height};` : ""}
                      ${innerStyle ? innerStyle : ""}
                    ">
                      <a href="${component.href || "#"}" title="${component.linkTitle || ""}" target="_blank" style="${linkStyle}">
                        ${component.text || "Button"}
                      </a>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
          </tbody>
        </table>
      `;
    }

    case "divider": {
      const display = (component.displayType ||
        "all") as EmailComponent["displayType"];
      const visibilityClass =
        display === "mobile-only"
          ? "mbl-show-table"
          : display === "desktop-only"
            ? "desk-show-table"
            : "";

      const { width, height, color, align, padding } = getDividerDimensions(component);
      return `
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"
      ${visibilityClass ? `class="${visibilityClass}"` : ""}
      ${display === "mobile-only" ? 'style="mso-hide:all;"' : ""}>
      <tr><td align="${align}" style="padding:${padding};">
        <table role="presentation" width="${width.replace(/px$/, "")}" align="${align}" cellspacing="0" cellpadding="0" border="0"
          style="width:${width};max-width:100%;">
          <tr><td height="${height.replace(/px$/, "")}" bgcolor="${color}"
            style="height:${height};line-height:${height};font-size:0;background-color:${color};mso-line-height-rule:exactly;">&nbsp;</td></tr>
        </table>
      </td></tr>
    </table>`;
    }
    case "raw-html":
      return `
      <table
      role="presentation"
      width="100%"
      cellspacing="0"
      cellpadding="0"
      border="0"
      align="center"
      border="0"
    >
      <tbody>
        <tr>
          <td  width="100%"  align="center" style="${component.fontSize ? `font-size:${component.fontSize};` : ""}${component.lineHeight ? `line-height:${component.lineHeight};` : ""}padding: ${component.padding || "0 20px 20px 20px"};background-color:${component.backgroundColor || "transparent"};" >
            ${component.html}
          </td>
        </tr>
      </tbody>
    </table>
      
      `;

    case "geron-isi":
      return renderGeronIsiHtml(
        component.html ?? GERON_ISI_HTML,
        component.padding ?? "0 0 10px 0",
        component.geronPrescribingInformationUrl ?? GERON_PRESCRIBING_INFORMATION_URL,
        component.geronMedicationGuideUrl ?? GERON_MEDICATION_GUIDE_URL,
      );

    case "geron-footer":
      return renderGeronFooterHtml(component.html ?? GERON_FOOTER_HTML, {
        ryteloLogoHref: component.geronRyteloLogoHref ?? GERON_RYTELO_LOGO_HREF,
        geronLogoHref: component.geronLogoHref ?? GERON_LOGO_HREF,
        copyright: component.geronFooterCopyright ?? GERON_FOOTER_COPYRIGHT,
        jobCode: component.geronFooterJobCode ?? GERON_FOOTER_JOB_CODE,
      }, preventJobCodeAutoLinking);

    case "cta-button": {
      const ctaDisplay = (component.displayType ||
        "all") as EmailComponent["displayType"];
      const { classAttr, innerStyle } = getDisplayAttributes(ctaDisplay);

      return `
    <table
      role="presentation"
      width="100%"
      cellspacing="0"
      cellpadding="0"
      border="0"
      align="center"
        ${innerStyle ? `style="${innerStyle}"` : ""}
      bgcolor="${component.backgroundColor || "#ffffff"}"
      ${ctaDisplay && ctaDisplay === "mobile-only" ? 'class="mbl-show-table"' : ctaDisplay && ctaDisplay === "desktop-only" ? 'class="desk-show-table"' : ""}
    >
      <tbody>
        <tr>
          <td bgcolor="${component.backgroundColor || "#ffffff"}" width="100%" ${ctaDisplay && ctaDisplay === "mobile-only" ? 'class="mbl-show-cell"' : ctaDisplay && ctaDisplay === "desktop-only" ? 'class="desk-show-cell"' : ""} align="center" style="text-align:center;padding: ${component.padding || "0 20px 20px 20px"};${innerStyle ? innerStyle : ""}; mso-line-height-rule: exactly;">
            <table width="${(component.width || "470").toString().replace("px", "")}" ${ctaDisplay && ctaDisplay === "mobile-only" ? 'class="mbl-show-table"' : ctaDisplay && ctaDisplay === "desktop-only" ? 'class="desk-show-table"' : ""} align="center" cellpadding="0" cellspacing="0" border="0"  ${innerStyle ? `style="${innerStyle}"` : ""}>
              <tr>
                <td width="100%" ${ctaDisplay && ctaDisplay === "mobile-only" ? 'class="mbl-show-cell"' : ctaDisplay && ctaDisplay === "desktop-only" ? 'class="desk-show-cell"' : ""} align="center"  ${innerStyle ? `style="${innerStyle}"` : ""} style="mso-line-height-rule: exactly;">
                      <a href="${component.href || "#"}" title="${component.linkTitle || ""}"  target="_blank">
                        <img
                          width="100%"
                          src="${component.imageSrc || "/cta-placeholder.png"}"
                          alt="${component.imageAlt || "CTA Image"}"
                          border="0"
                          style="
                            width:100%;
                            height: ${component.height || "auto"}; 
                            max-width: 100%; 
                            display: block;
                          "
                        />
                      </a>
                </td>
              </tr>
            </table>
          </td>
        </tr>
      </tbody>
    </table>
  `;
    }

    case "elzonris-footer-5-links":
    case "email-footer": {
      const footerDisplay = (component.displayType || "all") as EmailComponent["displayType"];
      const { innerStyle } = getDisplayAttributes(footerDisplay);
      const links = component.links || [];
      const fontSize = component.fontSize || "12px";
      const color = getOrserduFooterLinkColor(component.color);
      const padding = component.padding || "10px 20px";
      const bgColor = component.backgroundColor || "#ffffff";

      const outerClass = footerDisplay === "mobile-only"
        ? 'class="mbl-show-table"'
        : footerDisplay === "desktop-only"
        ? 'class="desk-show-table"'
        : "";
      const cellClass = footerDisplay === "mobile-only"
        ? 'class="mbl-show-cell"'
        : footerDisplay === "desktop-only"
        ? 'class="desk-show-cell"'
        : "";

      if (component.type === "elzonris-footer-5-links") {
        const footerColor = normalizeHighlightInk(component.color || "") ?? "#009877";
        const content = links.map((link, index) => {
          const ink = normalizeHighlightInk(link.color || "") ?? footerColor;
          const label = escapeHtmlText(link.text.trim());
          const text = link.text.trim().toLowerCase() === "email preferences" ? `[${label}]` : label;
          const colorStyle = orserduInkStyle(ink);
          const size = escapeHtmlText(link.fontSize || fontSize);
          const margin = index === links.length - 1 ? "0" : "20px";
          return `<span style="display:inline-block;white-space:nowrap;margin-right:${margin};"><a class="${orserduColorClass(ink)}" href="${escapeHtmlText(link.href || "#")}" title="${escapeHtmlText(link.title || "")}" style="${colorStyle}font-family:Arial,sans-serif;font-size:${size};text-decoration:underline;"><font color="${ink}" class="${orserduColorClass(ink)}" style="${colorStyle}">${text}</font></a></span>`;
        }).join(" ");
        return `
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="${bgColor}"
            style="background-color:${bgColor};${innerStyle || ""}" ${outerClass}>
            <tbody><tr><td ${cellClass} bgcolor="${bgColor}" style="padding:${padding};background-color:${bgColor};font-family:Arial,sans-serif;font-size:${fontSize};line-height:1.8;">
              ${content}
            </td></tr></tbody>
          </table>
        `.trim();
      }

      // Brackets mark the approval placeholder in VSB. The send-ready link
      // uses the same label and destination without the annotation.
      const isEmailPreferences = (label: string) => /^(?:email preferences|\[\s*email preferences\s*\])$/i.test(label.trim());
      const pipeColor = normalizeHighlightInk(component.separatorColor || "") ?? "#000000";
      const adaptivePipe = pipeColor === "#000000";
      const pipeInk = formatEmailInk("|", pipeColor, adaptivePipe).copy;
      const pipe = `<span${adaptivePipe ? ' class="orserdu-highlight-dark-white"' : ""} style="font-size:${fontSize};">&nbsp;&nbsp;${pipeInk}&nbsp;&nbsp;</span>`;
      const renderRow = (row: typeof links) => row.map((link, index) => {
        const label = link.text.trim();
        const preferences = isEmailPreferences(label);
        const linkText = preferences ? label.replace(/^\[\s*|\s*\]$/g, "") : label;
        const linkColor = getOrserduFooterLinkColor(link.color || color);
        const prefix = preferences && pdfMode ? `<span style="color:${linkColor};">[</span>` : "";
        const suffix = preferences && pdfMode ? `<span style="color:${linkColor};">]</span>` : "";
        return `${prefix}<a href="${link.href || "#"}" title="${link.title || ""}" style="color:${linkColor};font-size:${link.fontSize || fontSize};font-family:Arial,sans-serif;text-decoration:underline;">${linkText}</a>${suffix}${index < row.length - 1 ? pipe : ""}`;
      }).join("");

      const mobileRows: string[] = [];
      for (let i = 0; i < links.length; i += 2) {
        mobileRows.push(`<tr><td style="padding-bottom:4px;font-family:Arial,sans-serif;">${renderRow(links.slice(i, i + 2))}</td></tr>`);
      }
      const mobileHTML = `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tbody>${mobileRows.join("")}</tbody></table>`;
      const desktopHTML = renderRow(links);

      // In pdfMode we skip show/hide CSS classes entirely and just render
      // the correct version directly ΓÇö no dual tables, no toggling needed.
      if (pdfMode) {
        const content = pdfMode === 'mobile' ? mobileHTML : desktopHTML;
        return `
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="${bgColor}"
      style="background-color:${bgColor};">
      <tbody><tr>
        <td bgcolor="${bgColor}" style="padding:${padding};text-align:left;background-color:${bgColor};">
          <div style="color:${color};font-size:${fontSize};line-height:1.8;font-family:Arial,sans-serif;">
            ${content}
          </div>
        </td>
      </tr></tbody>
    </table>`.trim();
      }

      // ΓöÇΓöÇ Normal email client output: dual-version with CSS toggling ΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇ
      const mobileRowsCSS = mobileRows
        .map(r => r.replace('<tr>', '<tr class="mbl-show-tr" style="display:none;">'))
        .join("\n");

      return `
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="${bgColor}"
      style="background-color:${bgColor};${innerStyle || ""}" ${outerClass}>
      <tbody>
        <tr>
          <td bgcolor="${bgColor}" style="padding:${padding};text-align:left;background-color:${bgColor};" ${cellClass}>
            <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%">
              <tbody>
                <tr class="desk-show-tr" style="display:table-row;">
                  <td style="font-family:Arial,sans-serif;color:${color};font-size:${fontSize};line-height:1.8;">
                    ${desktopHTML}
                  </td>
                </tr>
                ${mobileRowsCSS}
              </tbody>
            </table>
          </td>
        </tr>
      </tbody>
    </table>`.trim();
    }

    case "footer-links": {
      const footerDisplay = (component.displayType ||
        "all") as EmailComponent["displayType"];
      const { classAttr, innerStyle } = getDisplayAttributes(footerDisplay);
      const linksHTML = (component.links || [])
        .map(
          (link, index) => `
      <a target="_blank" href="${link.href || "#"}" title="${link.title || ""}" style="color: ${
        getOrserduFooterLinkColor(link.color || component.color)
      }; text-decoration: underline; font-size: ${
        link.fontSize || component.fontSize || "12px"
      }; margin-right: 10px;font-family: Arial, sans-serif;${innerStyle ? innerStyle : ""}">
        ${link.text || "Link"}
      </a>
      ${index === 1 ? "<br class='mobile' style='display: none;'/>" : ""}
      ${index === 1 ? "<br class='mobile' style='display: none;'/>" : ""}
      ${
        index < component.links!.length - 1
          ? index == 1
            ? `<span class='desktop'  style="color:#000000; font-size:${component.fontSize || "14px"}; margin-right:5px;">&nbsp;|&nbsp;&nbsp;</span>`
            : `<span  style="color:#000000; font-size:${component.fontSize || "14px"}; margin-right:5px;">&nbsp;|&nbsp;&nbsp;</span>`
          : ""
      }
    `,
        )
        .join("");
      return `
    <table
      role="presentation"
      width="100%"
      cellspacing="0"
      cellpadding="0"
      border="0"
      bgcolor="${component.backgroundColor || "#ffffff"}"
       ${innerStyle ? `style="${innerStyle}"` : ""}
     ${footerDisplay && footerDisplay === "mobile-only" ? 'class="mbl-show-table"' : footerDisplay && footerDisplay === "desktop-only" ? 'class="desk-show-table"' : ""}
    >
      <tbody>
        <tr>
          <td bgcolor="${component.backgroundColor || "#ffffff"}" ${footerDisplay && footerDisplay === "mobile-only" ? 'class="mbl-show-cell"' : footerDisplay && footerDisplay === "desktop-only" ? 'class="desk-show-cell"' : ""} style="padding: ${component.padding || "20px 20px 20px 20px"}; text-align: ${
            component.textAlign || "left"
          }; background-color: ${component.backgroundColor || "#fffff"};${innerStyle ? innerStyle : ""}">
            <div style="color: ${getOrserduFooterLinkColor(component.color)}; font-size: ${
              component.fontSize || "14px"
            }; line-height: ${component.lineHeight};">
              ${linksHTML}
            </div>
          </td>
        </tr>
      </tbody>
    </table>
  `.trim();
    }

    case "footer-link-2": {
      const display = component.displayType;
      const { innerStyle } = getDisplayAttributes(display);
      const logos = [component.logoA, component.logoB];
      const color = component.color || "#007bff";
      return `
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"
          ${display === "mobile-only" ? 'class="mbl-show-table"' : display === "desktop-only" ? 'class="desk-show-table"' : ""}
          style="${innerStyle}">
          <tr><td style="padding:${component.padding || "16px"};">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
              <tr>${logos.map((logo, index) => `
                <td width="50%" align="${index === 0 ? "left" : "right"}">
                  ${logo?.imgSrc ? `<a href="${escapeHtmlText(logo.href || "#")}"><img width="${index === 0 ? 250 : 190}"
                    style="display:block;max-width:100%;height:auto;border:0;" src="${escapeHtmlText(logo.imgSrc)}" alt="${escapeHtmlText(logo.altTex || "")}"></a>` : ""}
                </td>`).join("")}</tr>
            </table>
            <p style="margin:12px 0 0;text-align:center;line-height:1.4;">
              ${(component.links || []).map(link => `<a href="${escapeHtmlText(link.href || "#")}" title="${escapeHtmlText(link.title || "")}"
                style="color:${color};font-size:${component.fontSize || "14px"};text-decoration:underline;">${escapeHtmlText(link.text || "")}</a>`).join(" &nbsp; ")}
            </p>
          </td></tr>
        </table>`;
    }

    case "footer-links(3)": {
      const footerDisplay = (component.displayType ||
        "all") as EmailComponent["displayType"];
      const { classAttr, innerStyle } = getDisplayAttributes(footerDisplay);
      const linksHTML = (component.links || [])
        .map(
          (link, index) => `
      <a href="${link.href || "#"}" target="_blank" style="color: ${
        component.color || "#0000EE"
      }; text-decoration: underline; font-size: ${
        component.fontSize || "14px"
      }; margin-right: 10px;font-family: Arial, sans-serif;${innerStyle ? innerStyle : ""}">
        ${link.text || "Link"}
      </a>
      ${index === 1 ? "<br class='mobile' style='display: none;'/>" : ""}
      ${
        index < component.links!.length - 1
          ? index == 1
            ? `<span class='desktop'  style="color:grey; font-size:14px; margin-right:5px;">|&nbsp;&nbsp;</span>`
            : `<span  style="color:grey; font-size:14px; margin-right:5px;">|&nbsp;&nbsp;</span>`
          : ""
      }
    `,
        )
        .join("");
      return `
    <table
      role="presentation"
      width="100%"
      cellspacing="0"
      cellpadding="0"
      border="0"
      bgcolor="${component.backgroundColor || "#ffffff"}"
       ${innerStyle ? `style="${innerStyle}"` : ""}
     ${footerDisplay && footerDisplay === "mobile-only" ? 'class="mbl-show-table"' : footerDisplay && footerDisplay === "desktop-only" ? 'class="desk-show-table"' : ""}
    >
      <tbody>
        <tr>
          <td bgcolor="${component.backgroundColor || "#ffffff"}" ${footerDisplay && footerDisplay === "mobile-only" ? 'class="mbl-show-cell"' : footerDisplay && footerDisplay === "desktop-only" ? 'class="desk-show-cell"' : ""} style="padding: ${component.padding || "0 20px 0 20px"}; text-align: ${
            component.textAlign || "left"
          }; background-color: ${component.backgroundColor || "#fffff"};${innerStyle ? innerStyle : ""}">
            <div style="color: ${component.color || "#000000"}; font-size: ${
              component.fontSize || "14px"
            }; line-height: 1.5;">
              ${linksHTML}
            </div>
          </td>
        </tr>
      </tbody>
    </table>
  `;
    }

    case "elzonris-pi": {
      const display = (component.displayType || "all") as EmailComponent["displayType"];
      const { innerStyle } = getDisplayAttributes(display);
      const padding = component.padding || "0 20px 10px 20px";
      const fontSize = component.fontSize || "12px";
      const color = component.color || "#000000";
      const linkColor = component.linkColor || "#009877";

      return `
      <table
        role="presentation"
        width="100%"
        cellspacing="0"
        cellpadding="0"
        border="0"
        ${innerStyle ? `style="${innerStyle}"` : ""}
        ${display === "mobile-only" ? 'class="mbl-show-table"' : display === "desktop-only" ? 'class="desk-show-table"' : ""}
      >
        <tbody>
          <tr>
            <td
              style="padding:${padding};${innerStyle ? innerStyle : ""}"
              ${display === "mobile-only" ? 'class="mbl-show-cell"' : display === "desktop-only" ? 'class="desk-show-cell"' : ""}
            >
              <p style="margin:0 0 10px 0;font-family:Arial,sans-serif;font-weight:bold;font-size:${fontSize};line-height:${component.lineHeight || "14px"};color:${color};">
                Please see Full <a href="${component.piHref || "http://pi.elzonris.com/"}" target="_blank"${component.piTitle ? ` title="${component.piTitle}"` : ""} style="font-weight:bold;text-decoration:underline;color:${linkColor};">Prescribing Information</a>, including Boxed WARNING.
              </p>
              <p style="margin:0;font-family:Arial,sans-serif;font-weight:bold;font-size:${fontSize};line-height:${component.lineHeight || "14px"};color:${color};">
                Please click <a href="${component.isiHref || "#"}" target="_blank"${component.isiTitle ? ` title="${component.isiTitle}"` : ""} style="font-weight:bold;text-decoration:underline;color:${linkColor};">here</a>&nbsp;for Important Safety Information, including Boxed WARNING.
              </p>
            </td>
          </tr>
        </tbody>
      </table>
      `.trim();
    }

    case "orserdu-view-in-browser":
    case "elzonris-view-in-browser": {
      const align = component.textAlign || "center";
      const padding = component.padding || "10px 20px";
      const bgColor = component.backgroundColor || "transparent";
      return `
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
        <tbody>
          <tr>
            <td style="padding:${padding}; background-color:${bgColor}; text-align:${align};">
              <a href="${component.href || "#"}"${component.linkTitle ? ` title="${component.linkTitle}"` : ""} target="_blank" style="text-decoration:underline;color:${component.color || "#2360d9"};font-family:Arial,sans-serif;font-weight:400;font-size:${component.fontSize || "12px"};line-height:${component.lineHeight || "16px"};">View in Browser</a>
            </td>
          </tr>
        </tbody>
      </table>`.trim();
    }

    case "elzonris-highlight-box":
    case "orserdu-highlight-box":
    case "geron-highlight-box": {
      const {
        boxText         = "",
        boxBgColor      = "#FFD500",
        boxTextColor    = "#002E6D",
        boxFontSize     = "14px",
        boxLineHeight   = "18px",
        boxFontWeight   = "700",
        boxPadding      = "16px 18px",
        spacingAfterBox = "20",
      } = component as any;

      // Use the standard component.padding for the outer left/right spacing
      // so it aligns with every other component in the email.
      const outerPad = component.outerPadding ?? component.padding ?? "0 20px 10px 20px";
      const isElzonris = component.type === "elzonris-highlight-box";
      const spacerPx = isElzonris && Number(spacingAfterBox) === 0 ? 0 : parseInt(String(spacingAfterBox), 10) || 20;
      const displayClass = component.displayType === "mobile-only"
        ? 'class="mbl-show-table"'
        : component.displayType === "desktop-only"
          ? 'class="desk-show-table"'
          : "";

      const displayStyle = component.displayType === "mobile-only"
        ? 'style="display:none;mso-hide:all;"'
        : "";

      const background = normalizeHighlightInk(boxBgColor) ?? "#ffd500";
      const fillClass = isElzonris ? `elzonris-fill-${background.slice(1)}` : "";
      const backgroundStyle = `background-color:${background} !important;background-image:linear-gradient(${background},${background}) !important;`;
      const { copy, textStyle, classes } = formatAdaptiveBoxCopy(boxText, boxTextColor, background, isElzonris);

      return `
<table ${displayClass} ${displayStyle} role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
  <tbody><tr>
    <td style="padding:${outerPad};">
      <table ${fillClass ? `class="${fillClass}" ` : ""}width="100%" align="center" bgcolor="${background}" border="0" cellspacing="0" cellpadding="0"
        style="${backgroundStyle}">
        <tbody><tr>
          <td class="orserdu-highlight-copy ${classes}${isElzonris ? ` elzonris-highlight-copy ${fillClass}` : ""}" bgcolor="${background}"
            style="${backgroundStyle}padding:${boxPadding};font-family:Arial,sans-serif;font-size:${boxFontSize};line-height:${boxLineHeight};font-weight:${boxFontWeight};${textStyle}mso-line-height-rule:exactly;">
            ${copy}
          </td>
        </tr></tbody>
      </table>
      ${spacerPx ? `<table width="100%" border="0" cellspacing="0" cellpadding="0">
        <tbody><tr><td height="${spacerPx}" style="font-size:0px;line-height:${spacerPx}px;mso-line-height-rule:exactly;">&nbsp;</td></tr></tbody>
      </table>` : ""}
    </td>
  </tr></tbody>
</table>`.trim();
    }

    case "orserdu-report-links": {      const linkItems = (component as any).linkItems || [];
      const fontSize = (component as any).fontSize || "14px";
      const color = (component as any).color || "#000000";
      const lineHeight = (component as any).lineHeight || "16px";
      const fontFamily = (component as any).fontFamily || "Arial, sans-serif";
      const paddingBottom = (component as any).paddingBottom ?? "15";
      const itemPadding = component.padding || "0 15px 10px 20px";

      const spacerBottom = Math.max(0, parseInt(String(paddingBottom), 10) || 0);

      const rows = linkItems.map((item: any) => {
        const bold = item.bold ? "bold" : "normal";
        const linkColor = item.linkColor || DEFAULT_ORSERDU_REPORT_LINK_COLOR;
        const { linkHref, linkText, suffixText } = normalizeOrserduReportLinkItem(item);
        return `
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
          <tbody>
            <tr>
              <td style="padding:${itemPadding};background-color:transparent;">
                <div style="font-size:${fontSize};color:${color};text-align:left;font-weight:${bold};font-family:${fontFamily};line-height:${lineHeight};background-color:transparent;">
                  ${item.prefixText || ""}<a href="${escapeHtmlText(linkHref || "#")}" target="_blank" rel="noopener noreferrer" style="color:${linkColor};text-decoration:underline;">${linkText}</a>${suffixText}
                </div>
              </td>
            </tr>
          </tbody>
        </table>`;
      }).join("");

      return `
        ${rows}
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
          <tbody>
            <tr><td height="${spacerBottom}" style="font-size:0;line-height:${spacerBottom}px;mso-line-height-rule:exactly;">&nbsp;</td></tr>
          </tbody>
        </table>
      `.trim();
    }

    case "elzonris-brand-logo": {      const display = (component.displayType || "all") as EmailComponent["displayType"];
      const { innerStyle } = getDisplayAttributes(display);
      return `
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" align="center">
        <tbody>
          <tr>
            <td style="padding: ${component.padding || "10px 20px"};">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                <tr>
                  <td class="brand-logo-col" width="50%" align="left" valign="middle" style="width:50%; padding: 5px 0;">
                    <a href="${component.logoA?.href || "#"}" target="_blank">
                      <img src="${component.logoA?.imgSrc || ""}" width="250" style="display:block; border:0; max-width:100%;" alt="${component.logoA?.altTex || ""}" />
                    </a>
                  </td>
                  <td class="brand-logo-col" width="50%" align="right" valign="middle" style="width:50%; padding: 5px 0;">
                    <a href="${component.logoB?.href || "#"}" target="_blank">
                      <img src="${component.logoB?.imgSrc || ""}" width="140" style="display:block; border:0; max-width:100%; margin-left:auto;" alt="${component.logoB?.altTex || ""}" />
                    </a>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </tbody>
      </table>
      `;
    }

    case "footer-link-3": {
      const fl3Display = (component.displayType || "all") as EmailComponent["displayType"];
      const { innerStyle: fl3Inner } = getDisplayAttributes(fl3Display);
      const fl3Links = component.links || [];
      const fl3FontSize = component.fontSize || "12px";
      const fl3Color = component.color || "#009877";

      const fl3Tds = fl3Links.map((link, index) => {
        const align = index === 0 ? "left" : index === fl3Links.length - 1 ? "right" : "center";
        return `<td class="footer-link-col" align="${align}" valign="middle" style="font-family:Arial,sans-serif; font-size:${fl3FontSize}; line-height:1.4; white-space:nowrap;">
          <a href="${link.href || "#"}" title="${link.title || ""}" target="_blank" style="color:${link.color || fl3Color}; text-decoration:underline; font-size:${link.fontSize || fl3FontSize}; font-family:Arial,sans-serif;">${(link.text || "").trim()}</a>
        </td>`;
      }).join("\n          ");

      return `
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"
        bgcolor="${component.backgroundColor || "#ffffff"}"
        ${fl3Inner ? `style="background-color:${component.backgroundColor || "#ffffff"};${fl3Inner}"` : `style="background-color:${component.backgroundColor || "#ffffff"};"`}
        ${fl3Display === "mobile-only" ? 'class="mbl-show-table"' : fl3Display === "desktop-only" ? 'class="desk-show-table"' : ""}>
        <tbody>
          <tr>
            <td
              bgcolor="${component.backgroundColor || "#ffffff"}"
              ${fl3Display === "mobile-only" ? 'class="mbl-show-cell"' : fl3Display === "desktop-only" ? 'class="desk-show-cell"' : ""}
              style="padding:${component.padding || "0 20px 10px 20px"}; background-color:${component.backgroundColor || "#ffffff"};">
              <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%"
                style="width:100%; table-layout:fixed;">
                <tbody><tr>${fl3Tds}</tr></tbody>
              </table>
            </td>
          </tr>
        </tbody>
      </table>`.trim();
    }

case "isi": {
      const {
        isiHeadingColor = "#006937",
        indicationHeadingColor = "#006937",
        isiBulletColor = "#69d6b5",
        warningsAndPrecautionsColor = "#2B2E34",
        adverseReactionsColor = "#2B2E34",
        drugInteractionsColor = "#2B2E34",
        specificPopulationsColor = "#2B2E34",
      } = component;
      const html = `
       <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
       <tbody>
          <tr>
            <td style="padding: ${getOrserduIsiOuterPadding(component.padding, isNested)};">
               <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                <tbody>
                   <tr>
                      <td class="f_14 green f_bold" align="left" valign="top"
                         style=" font-weight: 600; color: ${isiHeadingColor} !important; font-family: Arial, sans-serif; font-size: 16px; line-height: 16px; ">
                         IMPORTANT SAFETY INFORMATION </td>
                   </tr>
                   <tr><td width="100%" height="10" style="font-size:0px;line-height:10px;mso-line-height-rule:exactly;">&nbsp;</td></tr>

                   <!-- Warnings and Precautions -->
                   <tr>
                      <td class="f_14 black f_bold" align="left" valign="top"
                         style=" font-weight: 700; color: ${warningsAndPrecautionsColor} !important; font-family: Arial, sans-serif; font-size: 14px; line-height: 14px; ">
                         Warnings and Precautions </td>
                   </tr>
                   <tr><td width="100%" height="10" style="font-size:0px;line-height:10px;mso-line-height-rule:exactly;">&nbsp;</td></tr>

                   <!-- Dyslipidemia bullet -->
                   <tr>
                      <td>
                         <table class="mobile-table" width="100%" align="center" border="0" cellspacing="0" cellpadding="0">
                            <tbody><tr>
                               <td bgcolor="#ffffff" align="left" valign="top" width="2%" style="color:#69d6b5;font-size:16px;line-height:18px;padding:0;">&#8226;</td>
                               <td class="f_14 black f_normal" align="left" valign="top" style="font-weight:400;color:#2B2E34;font-family:Arial,sans-serif;font-size:14px;line-height:16px;padding:0 0 0 3px;">
                                  <span class="f_bold" style="font-weight:700">Dyslipidemia:&nbsp;</span>Hypercholesterolemia and hypertriglyceridemia occurred in patients taking ORSERDU at an incidence of 30% and 27%, respectively. The incidence of Grade 3 and 4 hypercholesterolemia and hypertriglyceridemia were 0.9% and 2.2%, respectively. Monitor lipid profile prior to starting and periodically while taking ORSERDU.
                               </td>
                            </tr></tbody>
                         </table>
                      </td>
                   </tr>
                   <tr><td width="100%" height="6" style="font-size:0px;line-height:6px;mso-line-height-rule:exactly;">&nbsp;</td></tr>

                   <!-- Embryo-Fetal Toxicity bullet -->
                   <tr>
                      <td>
                         <table class="mobile-table" width="100%" align="center" border="0" cellspacing="0" cellpadding="0">
                            <tbody><tr>
                               <td bgcolor="#ffffff" align="left" valign="top" width="2%" style="color:#69d6b5;font-size:16px;line-height:16px;padding:0;">&#8226;</td>
                               <td class="f_14 black f_normal" align="left" valign="top" style="font-weight:400;color:#2B2E34;font-family:Arial,sans-serif;font-size:14px;line-height:16px;padding:0 0 0 3px;">
                                  <span class="f_bold" style="font-weight:700">Embryo-Fetal Toxicity:&nbsp;</span>Based on findings in animals and its mechanism of action, ORSERDU can cause fetal harm when administered to a pregnant woman. Advise pregnant women and females of reproductive potential of the potential risk to a fetus. Advise females of reproductive potential to use effective contraception during treatment with ORSERDU and for 1 week after the last dose. Advise male patients with female partners of reproductive potential to use effective contraception during treatment with ORSERDU and for 1 week after the last dose.
                               </td>
                            </tr></tbody>
                         </table>
                      </td>
                   </tr>
                   <tr><td width="100%" height="15" style="font-size:0px;line-height:15px;mso-line-height-rule:exactly;">&nbsp;</td></tr>

                   <!-- Adverse Reactions -->
                   <tr>
                      <td class="f_14 black f_bold" align="left" valign="top"
                         style=" font-weight: 700; color: ${adverseReactionsColor} !important; font-family: Arial, sans-serif; font-size: 14px; line-height: 14px; ">
                         Adverse Reactions </td>
                   </tr>
                   <tr><td width="100%" height="9" style="font-size:0px;line-height:9px;mso-line-height-rule:exactly;">&nbsp;</td></tr>

                   <!-- Serious adverse reactions bullet -->
                   <tr>
                      <td>
                         <table class="mobile-table" width="100%" align="center" border="0" cellspacing="0" cellpadding="0">
                            <tbody><tr>
                               <td bgcolor="#ffffff" align="left" valign="top" width="2%" style="color:#69d6b5;font-size:16px;line-height:16px;padding:0;">&#8226;</td>
                               <td class="f_14 black f_normal" align="left" valign="top" style="font-weight:400;color:#2B2E34;font-family:Arial,sans-serif;font-size:14px;line-height:16px;padding:0 0 0 3px;">
                                  <span class="f_bold" style="font-weight:700">Serious adverse reactions&nbsp;</span>occurred in 12% of patients who received ORSERDU. Serious adverse reactions in &gt;1% of patients who received ORSERDU were musculoskeletal pain (1.7%) and nausea (1.3%). Fatal adverse reactions occurred in 1.7% of patients who received ORSERDU, including cardiac arrest, septic shock, diverticulitis, and unknown cause (one patient each).
                               </td>
                            </tr></tbody>
                         </table>
                      </td>
                   </tr>
                   <tr><td width="100%" height="6" style="font-size:0px;line-height:6px;mso-line-height-rule:exactly;">&nbsp;</td></tr>

                   <!-- Most common adverse reactions bullet -->
                   <tr>
                      <td>
                         <table class="mobile-table" width="100%" align="center" border="0" cellspacing="0" cellpadding="0">
                            <tbody><tr>
                               <td bgcolor="#ffffff" align="left" valign="top" width="2%" style="color:#69d6b5;font-size:16px;line-height:16px;padding:0;">&#8226;</td>
                               <td class="f_14 black f_normal" align="left" valign="top" style="font-weight:400;color:#2B2E34;font-family:Arial,sans-serif;font-size:14px;line-height:16px;padding:0 0 0 3px;">
                                  <span class="f_bold" style="font-weight:700">The most common adverse reactions&nbsp;</span>(&#8805;10%), including laboratory abnormalities, of ORSERDU were musculoskeletal pain (41%), nausea (35%), increased cholesterol (30%), increased AST (29%), increased triglycerides (27%), fatigue (26%), decreased hemoglobin (26%), vomiting (19%), increased ALT (17%), decreased sodium (16%), increased creatinine (16%), decreased appetite (15%), diarrhea (13%), headache (12%), constipation (12%), abdominal pain (11%), hot flush (11%), and dyspepsia (10%).
                               </td>
                            </tr></tbody>
                         </table>
                      </td>
                   </tr>
                   <tr><td width="100%" height="15" style="font-size:0px;line-height:15px;mso-line-height-rule:exactly;">&nbsp;</td></tr>

                   <!-- Drug Interactions -->
                   <tr>
                      <td class="f_14 black f_bold" align="left" valign="top"
                         style=" font-weight: 700; color: ${drugInteractionsColor} !important; font-family: Arial, sans-serif; font-size: 14px; line-height: 14px; ">
                         Drug Interactions </td>
                   </tr>
                   <tr><td width="100%" height="9" style="font-size:0px;line-height:9px;mso-line-height-rule:exactly;">&nbsp;</td></tr>

                   <!-- CYP3A4 bullet -->
                   <tr>
                      <td>
                         <table class="mobile-table" width="100%" align="center" border="0" cellspacing="0" cellpadding="0">
                            <tbody><tr>
                               <td bgcolor="#ffffff" align="left" valign="top" width="2%" style="color:#69d6b5;font-size:16px;line-height:16px;padding:0;">&#8226;</td>
                               <td class="f_14 black f_normal" align="left" valign="top" style="font-weight:400;color:#2B2E34;font-family:Arial,sans-serif;font-size:14px;line-height:16px;padding:0 0 0 3px;">
                                  <span class="f_bold" style="font-weight:700">Concomitant use with CYP3A4 inducers and/or inhibitors:&nbsp;</span>Avoid concomitant use of strong or moderate CYP3A4 inhibitors with ORSERDU. Avoid concomitant use of strong or moderate CYP3A4 inducers with ORSERDU.
                               </td>
                            </tr></tbody>
                         </table>
                      </td>
                   </tr>
                   <tr><td width="100%" height="15" style="font-size:0px;line-height:15px;mso-line-height-rule:exactly;">&nbsp;</td></tr>

                   <!-- Use in Specific Populations -->
                   <tr>
                      <td class="f_14 black f_bold" align="left" valign="top"
                         style=" font-weight: 700; color: ${specificPopulationsColor} !important; font-family: Arial, sans-serif; font-size: 14px; line-height: 14px; ">
                         Use in Specific Populations </td>
                   </tr>
                   <tr><td width="100%" height="9" style="font-size:0px;line-height:9px;mso-line-height-rule:exactly;">&nbsp;</td></tr>

                   <!-- Lactation bullet -->
                   <tr>
                      <td>
                         <table class="mobile-table" width="100%" align="center" border="0" cellspacing="0" cellpadding="0">
                            <tbody><tr>
                               <td bgcolor="#ffffff" align="left" valign="top" width="2%" style="color:#69d6b5;font-size:16px;line-height:16px;padding:0;">&#8226;</td>
                               <td class="f_14 black f_normal" align="left" valign="top" style="font-weight:400;color:#2B2E34;font-family:Arial,sans-serif;font-size:14px;line-height:16px;padding:0 0 0 3px;">
                                  <span class="f_bold" style="font-weight:700">Lactation:&nbsp;</span>Advise lactating women to not breastfeed during treatment with ORSERDU and for 1 week after the last dose.
                               </td>
                            </tr></tbody>
                         </table>
                      </td>
                   </tr>
                   <tr><td width="100%" height="6" style="font-size:0px;line-height:6px;mso-line-height-rule:exactly;">&nbsp;</td></tr>

                   <!-- Hepatic Impairment bullet -->
                   <tr>
                      <td>
                         <table class="mobile-table" width="100%" align="center" border="0" cellspacing="0" cellpadding="0">
                            <tbody><tr>
                               <td bgcolor="#ffffff" align="left" valign="top" width="2%" style="color:#69d6b5;font-size:16px;line-height:16px;padding:0;">&#8226;</td>
                               <td class="f_14 black f_normal" align="left" valign="top" style="font-weight:400;color:#2B2E34;font-family:Arial,sans-serif;font-size:14px;line-height:16px;padding:0 0 0 3px;">
                                  <span class="f_bold" style="font-weight:700">Hepatic Impairment:&nbsp;</span>Avoid use of ORSERDU in patients with severe hepatic impairment (Child-Pugh C). Reduce the dose of ORSERDU in patients with moderate hepatic impairment (Child-Pugh B).
                               </td>
                            </tr></tbody>
                         </table>
                      </td>
                   </tr>
                   <tr><td width="100%" height="20" style="font-size:0px;line-height:20px;mso-line-height-rule:exactly;">&nbsp;</td></tr>

                   <!-- Pediatric safety -->
                   <tr>
                      <td class="f_14 black f_normal" align="left" valign="top"
                         style=" font-weight: 400; color: #2B2E34; font-family: Arial, sans-serif; font-size: 14px; line-height: 16px; ">
                         The safety and effectiveness of ORSERDU in pediatric patients have not been established. </td>
                   </tr>
                   <tr><td width="100%" height="15" style="font-size:0px;line-height:15px;mso-line-height-rule:exactly;">&nbsp;</td></tr>

                   <!-- Tablets available -->
                   <tr>
                      <td class="f_14 black f_normal" align="left" valign="top"
                         style=" font-weight: 400; color: #2B2E34; font-family: Arial, sans-serif; font-size: 14px; line-height: 16px;">
                         ORSERDU is available as 345 mg tablets and 86 mg tablets. </td>
                   </tr>
                   <tr><td width="100%" height="20" style="font-size:0px;line-height:20px;mso-line-height-rule:exactly;">&nbsp;</td></tr>

                   <!-- INDICATION -->
                   <tr>
                      <td class="f_14 black f_normal" align="left" valign="top"
                         style=" font-weight: 400; color: #2B2E34; font-family: Arial, sans-serif; font-size: 14px; line-height: 14px;">
                         <b style="color:${indicationHeadingColor} !important;display:block;font-size:16px;margin-bottom:0;">INDICATION</b>
                      </td>
                   </tr>
                   <tr><td width="100%" height="10" style="font-size:0px;line-height:10px;mso-line-height-rule:exactly;">&nbsp;</td></tr>
                   <tr>
                      <td class="f_14 black f_normal" align="left" valign="top"
                         style=" font-weight: 400; color: #2B2E34; font-family: Arial, sans-serif; font-size: 14px; line-height: 16px;">
                         ORSERDU (elacestrant) is indicated for the treatment of postmenopausal women or adult men with estrogen receptor (ER)-positive, human epidermal growth factor receptor 2 (HER2)-negative, <i>ESR1</i>-mutated advanced or metastatic breast cancer as detected by an FDA-authorized test, with disease progression following at least one line of endocrine therapy. </td>
                   </tr>

                </tbody>
               </table>
            </td>
          </tr>
          </tbody>
          </table>
          `;
      return applyAnimatedIsiPadding(
        applyOrserduBulletColor(html, isiBulletColor),
        getOrserduIsiOuterPadding(component.padding, isNested),
      );
    }

    case "orserdu-isi-animated": {
      const {
        bannerBgColor = "#006937",
        indicationImgSrc = "/orserdu-logo.png",
        indicationImgAlt = "ORSERDU (elacestrant) indication",
        indicationImgWidth = 135,
        doctorImgSrc = "/dr-iyengar.png",
        doctorImgAlt = "Dr. Iyengar",
        doctorImgWidth = 160,
        bannerSlideDuration = 600,
        doctorSlideDuration = 700,
        copyFadeDuration = 800,
        copyFadeDelay = 500,
        backgroundColor = "#ffffff",
        isiHeading = "IMPORTANT SAFETY INFORMATION",
        isiHeadingColor = "#006937",
        indicationHeading = "INDICATION",
        indicationHeadingColor = "#006937",
        isiBulletColor = "#69d6b5",
        warningsAndPrecautionsColor = "#2B2E34",
        adverseReactionsColor = "#2B2E34",
        drugInteractionsColor = "#2B2E34",
        specificPopulationsColor = "#2B2E34",
      } = component as any;

      const html = `
<style>
  @keyframes isiSlideIn { from { transform:translateX(-120%); opacity:0; } to { transform:translateX(0); opacity:1; } }
  @keyframes isiFadeIn  { from { opacity:0; } to { opacity:1; } }
  .isi-banner { animation: isiSlideIn ${bannerSlideDuration}ms ease-out both; }
  .isi-doctor { animation: isiSlideIn ${doctorSlideDuration}ms ease-out both; }
  .isi-copy   { animation: isiFadeIn  ${copyFadeDuration}ms ease-out ${copyFadeDelay}ms both; }
</style>
<table role="presentation" width="600" cellspacing="0" cellpadding="0" style="background-color:${backgroundColor};overflow:hidden;">
<tbody>
  <tr>
    <td style="background-color:${bannerBgColor};padding:14px 20px;overflow:hidden;">
      <div class="isi-banner" style="display:inline-block;">
        <img src="${indicationImgSrc}" alt="${indicationImgAlt}" width="${indicationImgWidth}" style="display:block;border:0;" />
      </div>
    </td>
  </tr>
  <tr>
    <td style="padding:0;overflow:hidden;">
      <div class="isi-doctor" style="display:inline-block;line-height:0;">
        <img src="${doctorImgSrc}" alt="${doctorImgAlt}" width="${doctorImgWidth}" style="display:block;border:0;" />
      </div>
    </td>
  </tr>
  <tr>
    <td class="isi-copy" style="background-color:${backgroundColor};">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tbody>
        <tr><td style="font-weight:600;color:${isiHeadingColor} !important;font-family:Arial,sans-serif;font-size:16px;line-height:18px;">${escapeHtmlText(isiHeading)}</td></tr>
        <tr><td height="10" style="font-size:0;line-height:10px;">&nbsp;</td></tr>
        <tr><td style="font-weight:700;color:${warningsAndPrecautionsColor} !important;font-family:Arial,sans-serif;font-size:14px;line-height:14px;">Warnings and Precautions</td></tr>
        <tr><td height="10" style="font-size:0;line-height:10px;">&nbsp;</td></tr>
        <tr><td><table width="100%" cellspacing="0" cellpadding="0"><tbody><tr><td valign="top" width="2%" style="color:#69d6b5;font-size:16px;line-height:16px;padding:2px 0 0 0;">&#8226;</td><td style="font-weight:400;color:#2B2E34;font-family:Arial,sans-serif;font-size:14px;line-height:18px;padding:0 0 0 5px;"><span style="font-weight:700">Dyslipidemia:&nbsp;</span>Hypercholesterolemia and hypertriglyceridemia occurred in patients taking ORSERDU at an incidence of 30% and 27%, respectively. The incidence of Grade 3 and 4 hypercholesterolemia and hypertriglyceridemia were 0.9% and 2.2%, respectively. Monitor lipid profile prior to starting and periodically while taking ORSERDU.</td></tr></tbody></table></td></tr>
        <tr><td height="6" style="font-size:0;line-height:6px;">&nbsp;</td></tr>
        <tr><td><table width="100%" cellspacing="0" cellpadding="0"><tbody><tr><td valign="top" width="2%" style="color:#69d6b5;font-size:16px;line-height:16px;padding:2px 0 0 0;">&#8226;</td><td style="font-weight:400;color:#2B2E34;font-family:Arial,sans-serif;font-size:14px;line-height:18px;padding:0 0 0 5px;"><span style="font-weight:700">Embryo-Fetal Toxicity:&nbsp;</span>Based on findings in animals and its mechanism of action, ORSERDU can cause fetal harm when administered to a pregnant woman. Advise females of reproductive potential to use effective contraception during treatment with ORSERDU and for 1 week after the last dose.</td></tr></tbody></table></td></tr>
        <tr><td height="15" style="font-size:0;line-height:15px;">&nbsp;</td></tr>
        <tr><td style="font-weight:700;color:${adverseReactionsColor} !important;font-family:Arial,sans-serif;font-size:14px;line-height:18px;">Adverse Reactions</td></tr>
        <tr><td height="10" style="font-size:0;line-height:10px;">&nbsp;</td></tr>
        <tr><td><table width="100%" cellspacing="0" cellpadding="0"><tbody><tr><td valign="top" width="2%" style="color:#69d6b5;font-size:16px;line-height:16px;padding:2px 0 0 0;">&#8226;</td><td style="font-weight:400;color:#2B2E34;font-family:Arial,sans-serif;font-size:14px;line-height:18px;padding:0 0 0 5px;"><span style="font-weight:700">Serious adverse reactions&nbsp;</span>occurred in 12% of patients who received ORSERDU. Serious adverse reactions in &gt;1% of patients who received ORSERDU were musculoskeletal pain (1.7%) and nausea (1.3%). Fatal adverse reactions occurred in 1.7% of patients who received ORSERDU, including cardiac arrest, septic shock, diverticulitis, and unknown cause (one patient each).</td></tr></tbody></table></td></tr>
        <tr><td height="6" style="font-size:0;line-height:6px;">&nbsp;</td></tr>
        <tr><td><table width="100%" cellspacing="0" cellpadding="0"><tbody><tr><td valign="top" width="2%" style="color:#69d6b5;font-size:16px;line-height:16px;padding:2px 0 0 0;">&#8226;</td><td style="font-weight:400;color:#2B2E34;font-family:Arial,sans-serif;font-size:14px;line-height:18px;padding:0 0 0 5px;"><span style="font-weight:700">The most common adverse reactions&nbsp;</span>(&#8805;10%), including laboratory abnormalities, of ORSERDU were musculoskeletal pain (41%), nausea (35%), increased cholesterol (30%), increased AST (29%), increased triglycerides (27%), fatigue (26%), decreased hemoglobin (26%), vomiting (19%), increased ALT (17%), decreased sodium (16%), increased creatinine (16%), decreased appetite (15%), diarrhea (13%), headache (12%), constipation (12%), abdominal pain (11%), hot flush (11%), and dyspepsia (10%).</td></tr></tbody></table></td></tr>
        <tr><td height="15" style="font-size:0;line-height:15px;">&nbsp;</td></tr>
        <tr><td style="font-weight:700;color:${drugInteractionsColor} !important;font-family:Arial,sans-serif;font-size:14px;line-height:18px;">Drug Interactions</td></tr>
        <tr><td height="10" style="font-size:0;line-height:10px;">&nbsp;</td></tr>
        <tr><td><table width="100%" cellspacing="0" cellpadding="0"><tbody><tr><td valign="top" width="2%" style="color:#69d6b5;font-size:16px;line-height:16px;padding:2px 0 0 0;">&#8226;</td><td style="font-weight:400;color:#2B2E34;font-family:Arial,sans-serif;font-size:14px;line-height:18px;padding:0 0 0 5px;"><span style="font-weight:700">Concomitant use with CYP3A4 inducers and/or inhibitors:&nbsp;</span>Avoid concomitant use of strong or moderate CYP3A4 inhibitors with ORSERDU. Avoid concomitant use of strong or moderate CYP3A4 inducers with ORSERDU.</td></tr></tbody></table></td></tr>
        <tr><td height="15" style="font-size:0;line-height:15px;">&nbsp;</td></tr>
        <tr><td style="font-weight:700;color:${specificPopulationsColor} !important;font-family:Arial,sans-serif;font-size:14px;line-height:18px;">Use in Specific Populations</td></tr>
        <tr><td height="10" style="font-size:0;line-height:10px;">&nbsp;</td></tr>
        <tr><td><table width="100%" cellspacing="0" cellpadding="0"><tbody><tr><td valign="top" width="2%" style="color:#69d6b5;font-size:16px;line-height:16px;padding:2px 0 0 0;">&#8226;</td><td style="font-weight:400;color:#2B2E34;font-family:Arial,sans-serif;font-size:14px;line-height:18px;padding:0 0 0 5px;"><span style="font-weight:700">Lactation:&nbsp;</span>Advise lactating women to not breastfeed during treatment with ORSERDU and for 1 week after the last dose.</td></tr></tbody></table></td></tr>
        <tr><td height="6" style="font-size:0;line-height:6px;">&nbsp;</td></tr>
        <tr><td><table width="100%" cellspacing="0" cellpadding="0"><tbody><tr><td valign="top" width="2%" style="color:#69d6b5;font-size:16px;line-height:16px;padding:2px 0 0 0;">&#8226;</td><td style="font-weight:400;color:#2B2E34;font-family:Arial,sans-serif;font-size:14px;line-height:18px;padding:0 0 0 5px;"><span style="font-weight:700">Hepatic Impairment:&nbsp;</span>Avoid use of ORSERDU in patients with severe hepatic impairment (Child-Pugh C). Reduce the dose of ORSERDU in patients with moderate hepatic impairment (Child-Pugh B).</td></tr></tbody></table></td></tr>
        <tr><td height="20" style="font-size:0;line-height:20px;">&nbsp;</td></tr>
        <tr><td style="font-weight:400;color:#2B2E34;font-family:Arial,sans-serif;font-size:14px;line-height:18px;">The safety and effectiveness of ORSERDU in pediatric patients have not been established.</td></tr>
        <tr><td height="15" style="font-size:0;line-height:15px;">&nbsp;</td></tr>
        <tr><td style="font-weight:400;color:#2B2E34;font-family:Arial,sans-serif;font-size:14px;line-height:18px;">ORSERDU is available as 345 mg tablets and 86 mg tablets.</td></tr>
        <tr><td height="20" style="font-size:0;line-height:20px;">&nbsp;</td></tr>
        <tr><td style="font-weight:400;color:#2B2E34;font-family:Arial,sans-serif;font-size:14px;line-height:18px;"><b style="color:${indicationHeadingColor} !important;display:block;font-size:16px;">${escapeHtmlText(indicationHeading)}</b></td></tr>
        <tr><td height="10" style="font-size:0;line-height:10px;">&nbsp;</td></tr>
        <tr><td style="font-weight:400;color:#2B2E34;font-family:Arial,sans-serif;font-size:14px;line-height:18px;">ORSERDU (elacestrant) is indicated for the treatment of postmenopausal women or adult men with estrogen receptor (ER)-positive, human epidermal growth factor receptor 2 (HER2)-negative, &lt;i&gt;ESR1&lt;/i&gt;-mutated advanced or metastatic breast cancer as detected by an FDA-authorized test, with disease progression following at least one line of endocrine therapy.</td></tr>
        <tr><td height="20" style="font-size:0;line-height:20px;">&nbsp;</td></tr>
      </tbody></table>
    </td>
  </tr>
</tbody>
</table>
      `;
      return applyOrserduBulletColor(html, isiBulletColor);
    }
    case "bullet-list": {
      const display = (component.displayType ||
        "all") as EmailComponent["displayType"];
      const { classAttr, innerStyle } = getDisplayAttributes(display);

      const bg         = component.backgroundColor || "#ffffff";
      const fontFamily = component.fontFamily || "Arial, sans-serif";
      const markerType = (component as any).markerType || "bullet";

      // Parse spaceBetweenItems ΓÇö strip "px" for the HTML height= attribute
      const spacePx = Math.max(0, Number.parseInt(component.spaceBetweenItems ?? "5", 10) || 0);

      // Margin ΓÇö only emit when it is set to something other than all-zeros
      const rawMargin = (component as any).margin || "";
      const marginStyle = rawMargin && rawMargin !== "0px 0px 0px 0px" && rawMargin !== "0"
        ? `margin:${rawMargin};`
        : "";

      // ΓöÇΓöÇ Marker symbol resolver ΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇ
      // Returns the marker string for a given 0-based index.
      // Fixed symbols (bullet, dash, arrow, check, square) ignore the index.
      // Counter types (number, roman, alpha) derive from the index.
      const toRoman = (n: number): string => {
        const vals = [1000,900,500,400,100,90,50,40,10,9,5,4,1];
        const syms = ['m','cm','d','cd','c','xc','l','xl','x','ix','v','iv','i'];
        let result = '';
        let num = n;
        for (let i = 0; i < vals.length; i++) {
          while (num >= vals[i]) { result += syms[i]; num -= vals[i]; }
        }
        return result;
      };

      const getMarker = (index: number): string => {
        switch (markerType) {
          case "dash":   return '&ndash;';
          case "arrow":  return '&#8594;';
          case "check":  return '&#10003;';
          case "square": return '&#9642;';
          case "number": return `${index + 1}.`;
          case "roman":  return `${toRoman(index + 1)}.`;
          case "alpha":  return `${String.fromCharCode(97 + index % 26)}.`;
          default:       return '&bull;';
        }
      };

      // Counter types need a wider marker column so "viii." doesn't clip
      const isCounter = ["number", "roman", "alpha"].includes(markerType);

      const bulletStyle = [
        `font-size:${component.discSize || "16px"}`,
        `line-height:${component.lineHeight || "18px"}`,
        `font-family:${fontFamily}`,
        `background-color:${bg}`,
        isCounter ? "white-space:nowrap" : "",
        innerStyle || "",
      ].filter(Boolean).join(";");

      const itemStyle = [
        `color:${component.color || "#000000"}`,
        `font-size:${component.fontSize || "12px"}`,
        `font-weight:${component.fontWeight || "normal"}`,
        `text-align:${component.textAlign || "left"}`,
        `line-height:${component.lineHeight || "18px"}`,
        `font-family:${fontFamily}`,
        "padding-left:5px",
        `background-color:${bg}`,
        innerStyle || "",
      ].filter(Boolean).join(";");

      const markerWidth = isCounter ? "5%" : "2%";

      const listItems = component.listItems ?? [];
      const listItemsHTML = listItems
        .map((item, idx) => {
          const ink = normalizeHighlightInk(component.listMarkerColors?.[idx] || component.markerColor || "#000000") ?? "#000000";
          const marker = formatEmailInk(getMarker(idx), ink, ink === "#000000").copy;
          return `
        <tr>
          <td${ink === "#000000" ? ' class="orserdu-highlight-dark-white"' : ""} bgcolor="${bg}" align="left" valign="top" width="${markerWidth}" style="color:${ink};${bulletStyle}">${marker}</td>
          <td bgcolor="${bg}" align="left" valign="middle" style="${itemStyle}">${item}</td>
        </tr>
        ${spacePx > 0 && idx < listItems.length - 1 ? `<tr>
          <td colspan="2" bgcolor="${bg}" height="${spacePx}" style="font-size:0px;line-height:${spacePx}px;mso-line-height-rule:exactly;background-color:${bg};">&nbsp;</td>
        </tr>` : ""}`;
        })
        .join("");

      return `
    <table
      role="presentation"
      width="100%"
      cellspacing="0"
      cellpadding="0"
      border="0"
      style="${marginStyle}${innerStyle ? innerStyle : ""}"
      ${display === "mobile-only" ? 'class="mbl-show-table"' : display === "desktop-only" ? 'class="desk-show-table"' : ""}
    >
      <tbody>
        <tr>
          <td
            ${display === "mobile-only" ? 'class="mbl-show-cell"' : display === "desktop-only" ? 'class="desk-show-cell"' : ""}
            style="padding:${component.padding || "0px 20px 0px 20px"};${innerStyle ? innerStyle : ""}"
          >
            <table
              bgcolor="${bg}"
              cellpadding="0"
              cellspacing="0"
              border="0"
              width="100%"
              style="background-color:${bg};"
              ${display === "mobile-only" ? 'class="mbl-show-table"' : display === "desktop-only" ? 'class="desk-show-table"' : ""}
            >
              <tbody>
                ${listItemsHTML}
              </tbody>
            </table>
          </td>
        </tr>
      </tbody>
    </table>
  `;
    }

    case "header-image": {
      const display = (component.displayType ||
        "all") as EmailComponent["displayType"];
      const { classAttr, innerStyle } = getDisplayAttributes(display);
      return `
      <table
      role="presentation"
      width="100%"
      cellspacing="0"
      cellpadding="0"
      border="0"
        ${innerStyle ? `style="${innerStyle}"` : ""}
     ${display && display === "mobile-only" ? 'class="mbl-show-table"' : display && display === "desktop-only" ? 'class="desk-show-table"' : ""}
    >
      <tbody>
        <tr>
          <td 
         ${display && display === "mobile-only" ? 'class="mbl-show-cell"' : display && display === "desktop-only" ? 'class="desk-show-cell"' : ""}
          align="center"  ${innerStyle ? `style="${innerStyle}"` : ""} style="padding: ${component.padding || "0"}; mso-line-height-rule: exactly;">
            <img
              width="${(component.width || "600").toString().replace("px", "")}"
              src="${component.src || "/header-placeholder.png"}"
              alt="${component.imageAlt || "Header Image"}"
              border="0"
              style="
                width: ${component.width || "600px"};
                height: ${component.height || "auto"};
                display: block;
                max-width: 100%;
                "
            />
          </td>
        </tr>
      </tbody>
    </table>
      `;
    }
    case "chevron-divider": {
      const display = component.displayType || "all";
      const { innerStyle } = getDisplayAttributes(display);
      const visibility = display === "mobile-only" ? "mbl-show" : display === "desktop-only" ? "desk-show" : "";
      const padding = component.padding || "0";
      const width = component.width || "100%";
      const maxWidth = component.maxWidth || "600px";
      // Word-based Outlook needs a numeric image width within the 600px email.
      // Nested columns have their own widths, so keep those relative.
      const sides = padding.trim().split(/\s+/).map(value => parseFloat(value) || 0);
      const right = sides[1] ?? sides[0];
      const available = Math.max(1, 600 - right - (sides[3] ?? right));
      const pixels = (size: string) => size.endsWith("%") ? available * parseFloat(size) / 100 : parseFloat(size);
      const imageWidth = isNested ? "100%" : Math.max(1, Math.floor(Math.min(available, pixels(width), pixels(maxWidth))));
      return `
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"
          ${visibility ? `class="${visibility}-table"` : ""}
          style="${innerStyle}width:100%;table-layout:fixed;mso-table-lspace:0pt;mso-table-rspace:0pt;">
          <tr>
            <td align="center" ${visibility ? `class="${visibility}-cell"` : ""}
              style="${innerStyle}padding:${padding};font-size:0;line-height:0;mso-line-height-rule:exactly;">
              <img src="${component.src || "/chevron.png"}" alt="${escapeHtmlText(component.imageAlt ?? component.alt ?? "")}"
                width="${imageWidth}" border="0"
                style="display:block;width:${width};max-width:${maxWidth};height:auto;margin:0 auto;-ms-interpolation-mode:bicubic;" />
            </td>
          </tr>
        </table>`;
    }
    case "custom-text": {
      const display = (component.displayType || "all") as EmailComponent["displayType"];
      const { innerStyle } = getDisplayAttributes(display);
      const opts = component.customTextOptions || [];
      const token = opts.length ? `{{customText[${opts.join("|")}]}}` : "";
      const fontSize = component.fontSize || DEFAULT_CUSTOM_TEXT_FONT_SIZE;
      const color = component.color || DEFAULT_CUSTOM_TEXT_COLOR;
      const fontFamily = component.fontFamily || "Arial, sans-serif";
      const fontWeight = component.fontWeight || "normal";
      const lineHeight = component.lineHeight || DEFAULT_CUSTOM_TEXT_LINE_HEIGHT;
      const textAlign = component.textAlign || "left";
      const padding = component.padding || "0 20px 10px 20px";
      const bgColor = component.backgroundColor || "#ffffff";

      return `
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"
      bgcolor="${bgColor}"
      style="background-color:${bgColor};${innerStyle ? innerStyle : ""}"
      ${display === "mobile-only" ? 'class="mbl-show-table"' : display === "desktop-only" ? 'class="desk-show-table"' : ""}>
      <tbody>
        <tr>
          <td bgcolor="${bgColor}" align="${textAlign}" valign="top"
            ${display === "mobile-only" ? 'class="mbl-show-cell"' : display === "desktop-only" ? 'class="desk-show-cell"' : ""}
            style="padding:${padding}; background-color:${bgColor}; font-weight:${fontWeight}; color:${color}; font-family:${fontFamily}; font-size:${fontSize}; line-height:${lineHeight};">
            <span style="color:${color}; font-weight:${fontWeight};">${token}</span>
          </td>
        </tr>
      </tbody>
    </table>`.trim();
    }

    case "Salutation": {
      const display = (component.displayType ||
        "all") as EmailComponent["displayType"];
      const { classAttr, innerStyle } = getDisplayAttributes(display);

      const itemStyle = `
        color: ${component.color || "#000000"};
        font-size: ${component.fontSize || "14px"};
        font-weight: ${component.fontWeight || "normal"};
        text-align: ${component.textAlign || "left"};
        line-height: ${component.lineHeight || "16px"};
        font-family: Arial, sans-serif;
        
      `.trim();
      return `
        <table
          role="presentation"
          width="100%"
          cellspacing="0"
          cellpadding="0"
          border="0"
          align="center"
           ${innerStyle ? `style="${innerStyle}"` : ""}
        ${display === "mobile-only" ? 'class="mbl-show-table"' : display === "desktop-only" ? 'class="desk-show-table"' : ""}
        >
          <tbody>
            <tr>
              <td width="${component.width}" ${display === "mobile-only" ? 'class="mbl-show-cell"' : display === "desktop-only" ? 'class="desk-show-cell"' : ""} align='${
                component.textAlign || "center"
              }' style="padding: ${getEmailComponentPadding(component.padding, "15px 20px 15px 20px", isNested, component.paddingEdited)}; ${itemStyle}">
                 ${component.content || ""}
              </td>
            </tr>
          </tbody>
        </table>
      `;
    }
    case "footer-tokens": {
      const display = (component.displayType ||
        "all") as EmailComponent["displayType"];
      const { classAttr, innerStyle } = getDisplayAttributes(display);

      const itemStyle = `
        color: ${component.color || "#000000"};
        font-size: ${component.fontSize || "16px"};
        font-weight: ${component.fontWeight || "normal"};
        text-align: ${component.textAlign || "left"};
        line-height: ${component.lineHeight || "18px"};
        font-family: Arial, sans-serif;
        
      `.trim();
      return `
        <table
          role="presentation"
          width="100%"
          cellspacing="0"
          cellpadding="0"
          border="0"
          align="center"
           ${innerStyle ? `style="${innerStyle}"` : ""}
        ${display === "mobile-only" ? 'class="mbl-show-table"' : display === "desktop-only" ? 'class="desk-show-table"' : ""}
        >
          <tbody>
            <tr>
              <td  ${display === "mobile-only" ? 'class="mbl-show-cell"' : display === "desktop-only" ? 'class="desk-show-cell"' : ""} align='${
                component.textAlign || "center"
              }' style="padding: ${component.padding || "0 0 5px 20px"}; ${itemStyle}">
                 ${component.footerTokens?.regards || ""}
              </td>
            </tr>
            <tr>
              <td ${display === "mobile-only" ? 'class="mbl-show-cell"' : display === "desktop-only" ? 'class="desk-show-cell"' : ""} align='${
                component.textAlign || "center"
              }' style="padding: ${component.padding || "0 0 5px 20px"}; ${itemStyle}">
                 ${component.footerTokens?.userName || ""}
              </td>
            </tr>
            <tr>
              <td  ${display === "mobile-only" ? 'class="mbl-show-cell"' : display === "desktop-only" ? 'class="desk-show-cell"' : ""} align='${
                component.textAlign || "center"
              }' style="padding: ${component.padding || "0 0 5px 20px"}; ${itemStyle}">
                 ${component.footerTokens?.company || ""}
              </td>
            </tr>
            <tr>
              <td  ${display === "mobile-only" ? 'class="mbl-show-cell"' : display === "desktop-only" ? 'class="desk-show-cell"' : ""} align='${
                component.textAlign || "center"
              }' style="padding: ${component.padding || "0 0 5px 20px"}; ${itemStyle}">
                 ${component.footerTokens?.userEmailAddress || ""}
              </td>
            </tr>
            <tr>
              <td  ${display === "mobile-only" ? 'class="mbl-show-cell"' : display === "desktop-only" ? 'class="desk-show-cell"' : ""} align='${
                component.textAlign || "center"
              }' style="padding: ${component.padding || "0 0 5px 20px"}; ${itemStyle}">
                 ${component.footerTokens?.userPhone || ""}
              </td>
            </tr>
          </tbody>
        </table>
      `;
    }

    case "orsedu-footer": {
      const display = (component.displayType ||
        "all") as EmailComponent["displayType"];
      const { innerStyle } = getDisplayAttributes(display);

      const itemStyle = `
        color: ${component.color || "#000000"};
        font-size: ${component.fontSize || "12px"};
        font-weight: ${component.fontWeight || "normal"};
        text-align: ${component.textAlign || "left"};
        line-height: ${component.lineHeight || "14px"};
        font-family: Arial, sans-serif;
        
      `.trim();
      const jobCode = preventJobCodeAutoLinking(component.footerText?.jobcode || "");

      // Resolve the footer logo to an absolute URL.
      // DEFAULT_ORSERDU_FOOTER_LOGO is the canonical fallback (/menarini-stemline-logos.png).
      // resolveEmailAssetUrl converts root-relative paths to absolute using
      // NEXT_PUBLIC_EMAIL_ASSET_BASE_URL (production) or leaves them root-relative
      // for canvas/preview (where the browser resolves them against the app origin).
      const rawSrc = component.src || DEFAULT_ORSERDU_FOOTER_LOGO;
      const imgSrc = resolveEmailAssetUrl(rawSrc);
      const imgRow = imgSrc ? `
        <tr>
          <td 
         ${display && display === "mobile-only" ? 'class="mbl-show-cell"' : display && display === "desktop-only" ? 'class="desk-show-cell"' : ""}
          align="left"  
          style="padding: ${component.padding || "0 0 0 17px"}; ${innerStyle || ""}; mso-line-height-rule: exactly;" 
          width="${(component.width || "200").toString().replace("px", "")}">
            <img
              width="${(component.width || "200").toString().replace("px", "")}"
              src="${imgSrc}"
              alt="${component.imageAlt || ""}"
              border="0"
              style="width: ${component.width || "200px"}; height: ${component.height || "auto"}; display: block; max-width: 100%;"
            />
          </td>
        </tr>` : "";

      return `
        <table
          role="presentation"
          width="100%"
          cellspacing="0"
          cellpadding="0"
          border="0"
          align="center"
          bgcolor="#F1F1F1"
          ${innerStyle ? `style="${innerStyle}"` : ""}
          class="orserdu-legal-footer${display === "mobile-only" ? " mbl-show-table" : display === "desktop-only" ? " desk-show-table" : ""}"
        >
          <tbody>
          <tr>
            <td width="100%" height="20" style=" font-size: 0px; line-height: 20px; mso-line-height-rule: exactly; ">&nbsp; </td>
        </tr>
            ${imgRow}
        <tr>
            <td width="100%" height="15" style=" font-size: 0px; line-height: 15px; mso-line-height-rule: exactly; ">&nbsp; </td>
        </tr>
            <tr>
              <td  ${display === "mobile-only" ? 'class="mbl-show-cell"' : display === "desktop-only" ? 'class="desk-show-cell"' : ""} align='${
                component.textAlign || "center"
              }' style="padding: ${component.padding || "0 20px 8px 20px"}; ${itemStyle}">
                 ${component.footerText?.reg || ""}
              </td>
            </tr>
            <tr>
              <td  ${display === "mobile-only" ? 'class="mbl-show-cell"' : display === "desktop-only" ? 'class="desk-show-cell"' : ""} align='${
                component.textAlign || "center"
              }' style="padding: ${component.padding || "0 20px 2px 20px"}; ${itemStyle}">
                 ${component.footerText?.year || ""}
              </td>
            </tr>
             <tr>
              <td  ${display === "mobile-only" ? 'class="mbl-show-cell"' : display === "desktop-only" ? 'class="desk-show-cell"' : ""} align='${
                component.textAlign || "center"
              }' style="padding: ${component.padding || "0 20px 2px 20px"}; ${itemStyle}">
                 750&nbsp;Lex<span style="display:inline-block;width:0;height:0;overflow:hidden;">&nbsp;</span>ington&nbsp;Ave<span
                style="display:inline-block;width:0;height:0;overflow:hidden;">&nbsp;</span>nue,&nbsp;4<span
                style="display:inline-block;width:0;height:0;overflow:hidden;">&nbsp;</span>th&nbsp;Floor,&nbsp;New&nbsp;York,&nbsp;NY&nbsp;10022.
              </td>
            </tr>
            <tr>
              <td  ${display === "mobile-only" ? 'class="mbl-show-cell"' : display === "desktop-only" ? 'class="desk-show-cell"' : ""} align='${
                component.textAlign || "center"
              }' style="padding: ${component.padding || "0 20px 0px 20px"}; ${itemStyle}">
                 ${component.footerText?.rights || ""} <span class="apple-no-link">${jobCode}</span>
              </td>
            </tr>
             <tr>
                <td width="100%" height="20" style=" font-size: 0px; line-height: 20px; mso-line-height-rule: exactly; ">&nbsp; </td>
            </tr>
          </tbody>
        </table>
      `;
    }
    case "footer-with-Preferences": {
      const footerDisplay = (component.displayType || "all") as EmailComponent["displayType"];
      const { innerStyle } = getDisplayAttributes(footerDisplay);
      const links = component.links || [];
      const fontSize = component.fontSize || "12px";
      const color = component.color || "#0563C1";
      const padding = component.padding || "0 20px 10px 20px";
      const bgColor = component.backgroundColor || "#ffffff";

      const outerClass = footerDisplay === "mobile-only" ? 'class="mbl-show-table"'
        : footerDisplay === "desktop-only" ? 'class="desk-show-table"' : "";
      const cellClass = footerDisplay === "mobile-only" ? 'class="mbl-show-cell"'
        : footerDisplay === "desktop-only" ? 'class="desk-show-cell"' : "";

      // ── Desktop: all links inline with pipes ────────────────────────────
      const desktopHtml = links.map((link, index) => {
        const isLast = index === links.length - 1;
        const pipe = isLast ? "" : `<span style="color:#000000;font-size:${fontSize};">&nbsp;&nbsp;|&nbsp;&nbsp;</span>`;
        return `<a href="${link.href || "#"}" title="${link.title || ""}" target="_blank" style="color:${link.color || color};font-size:${link.fontSize || fontSize};font-family:Arial,sans-serif;text-decoration:underline;">${(link.text || "").trim()}</a>${pipe}`;
      }).join("");

      // ── Mobile: 2 links per row ─────────────────────────────────────────
      const mobileRows: string[] = [];
      for (let i = 0; i < links.length; i += 2) {
        const row = links.slice(i, i + 2);
        const rowHtml = row.map((link, j) => {
          const isLastInRow = j === row.length - 1;
          const pipe = isLastInRow ? "" : `<span style="color:#000000;font-size:${fontSize};">&nbsp;&nbsp;|&nbsp;&nbsp;</span>`;
          return `<a href="${link.href || "#"}" title="${link.title || ""}" target="_blank" style="color:${link.color || color};font-size:${link.fontSize || fontSize};font-family:Arial,sans-serif;text-decoration:underline;">${(link.text || "").trim()}</a>${pipe}`;
        }).join("");
        mobileRows.push(`<tr class="mbl-show-tr" style="display:none;"><td style="padding-bottom:4px;font-family:Arial,sans-serif;">${rowHtml}</td></tr>`);
      }

      return `
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"
      bgcolor="${bgColor}"
      style="background-color:${bgColor};${innerStyle ? innerStyle : ""}"
      ${outerClass}>
      <tbody>
        <tr>
          <td bgcolor="${bgColor}" ${cellClass}
            style="padding:${padding}; background-color:${bgColor};">
            <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%">
              <tbody>
                <tr class="desk-show-tr" style="display:table-row;">
                  <td style="font-family:Arial,sans-serif;color:${color};font-size:${fontSize};line-height:1.8;">
                    ${desktopHtml}
                  </td>
                </tr>
                ${mobileRows.join("\n                ")}
              </tbody>
            </table>
          </td>
        </tr>
      </tbody>
    </table>`.trim();
    }
    case "elzonris-divider": {
      const display = (component.displayType ||
        "all") as EmailComponent["displayType"];
      const { classAttr, innerStyle } = getDisplayAttributes(display);
      return `
      <table
      role="presentation"
      width="100%"
      cellspacing="0"
      cellpadding="0"
      border="0"
      bgcolor="#ffffff"
        ${innerStyle ? `style="${innerStyle}"` : ""}
     ${display && display === "mobile-only" ? 'class="mbl-show-table"' : display && display === "desktop-only" ? 'class="desk-show-table"' : ""}
    > 
      <tbody>
        <tr>
          <td bgcolor="#ffffff" ${display && display === "mobile-only" ? 'class="mbl-show-cell"' : display && display === "desktop-only" ? 'class="desk-show-cell"' : ""}  align="center"   style="padding: ${component.padding || "0 20px 10px 20px"}; ${innerStyle ? innerStyle : ""}; mso-line-height-rule: exactly;">
           <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%">
              <tr>
                <td width="100%" align="center" valign="top" style="height : 5px; ">
                   <img width="100%" height="2" src="${component.src || "/footer-line.png"}" alt="${component.alt || "Divider Image"}" style="display:block; height:2px;"/>
              </tr>
              <tr>
                <td align="center" valign="center" style="color: ${component.color || "#646464"}; font-size: ${component.fontSize || "15px"}; font-family: Arial, sans-serif; font-weight: ${component.fontWeight || "bold"};padding: 10px 0 10px 0; ">
                  VISIT <a href="${component.href}" target="_blank"${component.linkTitle ? ` title="${component.linkTitle}"` : ""} style="color:#F15623;text-decoration:none">ELZONRIS.COM/HCP</a><br class="mobile" style="display:none;"/> FOR MORE INFORMATION.
                </td>
              </tr>
              <tr>
                <td width="100%" align="center" valign="bottom" style="height : 5px; ">
                  <img width="100%" height="2" src="${component.src || "/footer-line.png"}" alt="${component.alt || "Divider Image"}" style="display:block; height:2px;"/>
              </tr>
           </table>
          </td>
        </tr>
      </tbody>
      </table>`;
    }
   
    case "image-with-link": {
      const display = (component.displayType ||
        "all") as EmailComponent["displayType"];
      const { classAttr, innerStyle } = getDisplayAttributes(display);

      const fallbackInk = orserduInkStyle("#000000").replace(/ !important/g, "");
      const imgStyle = `
        width: ${component.width || "100%"};
        height: ${component.height || "auto"};
        max-width:${component.maxWidth || "100%"};
      `.trim();

      return `
        <table
          role="presentation"
          width="100%"
          cellspacing="0"
          cellpadding="0"
          border="0"
          align="center"
           ${innerStyle ? `style="${innerStyle}"` : ""}
        ${display === "mobile-only" ? 'class="mbl-show-table"' : display === "desktop-only" ? 'class="desk-show-table"' : ""}
        >
          <tbody>
            <tr>
              <td width="${(component.width || "100%").toString().replace("px", "")}" ${display === "mobile-only" ? 'class="mbl-show-cell"' : display === "desktop-only" ? 'class="desk-show-cell"' : ""} align='${
                component.textAlign || "center"
              }' style="padding: ${component.padding || "0 0 0 0"}; mso-line-height-rule: exactly;">
                <a href="${escapeHtmlText(component.href || "#")}" target="_blank" class="dm-text" style="${fallbackInk}text-decoration:none;">
                 <img 
                    width="${(component.width || "100%").toString().replace(/px$/i, "")}"
                    src="${component.src || ""}" 
                    alt="${escapeHtmlText(component.alt || "Image")}"
                    border="0"
                    class="dm-text" style="${imgStyle} ${fallbackInk}font-family:Arial,sans-serif;display:block;"
                  />
                </a>
              </td>
            </tr>
          </tbody>
        </table>
      `;
    }
    case "ferring-footer": {
      const display = (component.displayType ||
        "all") as EmailComponent["displayType"];
      const { classAttr, innerStyle } = getDisplayAttributes(display);

      const logo = component.logo;
      const logoImage = logo?.logoSrc ? `<img src="${escapeHtmlText(logo.logoSrc)}" width="112" alt="${escapeHtmlText(logo.altText || "")}" style="border:0;">` : "";
      const logoHtml = logo?.href && logoImage ? `<a href="${escapeHtmlText(logo.href)}" target="_blank">${logoImage}</a>` : logoImage;

      const socialMediaLinksHtml = (component.socialMediaLinks || [])
        .map(
          (link) => `
          <td bgcolor="#0083BF" style="padding: 0 10px 0 10px;">
            <a style="cursor: pointer; text-decoration: none;"
                href="${link.href}" target="_blank">
                <img width="33" src="${link.iconSrc}" alt="${link.altText}">
            </a>
          </td>
        `,
        )
        .join("");

      const mobileSocialMediaLinksHtml = (component.socialMediaLinks || [])
        .map(
          (link, index) => `
          <td bgcolor="#0083BF" ${index === 1 ? 'style="padding: 0 10px 0 10px;"' : ""}>
            <a style="cursor: pointer; text-decoration: none;"
                href="${link.href}" target="_blank">
                <img width="33" src="${link.iconSrc}" alt="${link.altText}">
            </a>
          </td>
        `,
        )
        .join("");

      const footerLinksHtml = (component.links || [])
        .map(
          (link, index) =>
            `
          <tr bgcolor="#0083BF">
              <td style="text-align: right;font-size: 10px;line-height: 12px;color: #ffffff;${index !== 0 ? "padding: 2px 0 0 0;" : ""}" bgcolor="#0083BF">
                  <a href="${link.href}" target="_blank" style="text-decoration: underline;color: #ffffff;">
                      ${link.text}
                  </a>
              </td>
          </tr>
      `,
        )
        .join("");

      const mobileFooterLinksHtml = (component.links || [])
        .map(
          (link, index) =>
            `
          <tr bgcolor="#0083BF">
              <td align="center" style="text-align: center;font-size: 10px;line-height: 12px;color: #ffffff;padding: 10px 0  10px 0; " bgcolor="#0083BF">
                  <a href="${link.href}" target="_blank" style="text-decoration: underline;color: #ffffff;">
                      ${link.text}
                  </a>
              </td>
          </tr>
      `,
        )
        .join("");

      return `
        <table 
        width="100%" 
        align="center" 
        bgcolor="#FFFFFF" 
        border="0" 
        cellspacing="0" 
        cellpadding="0"
       
        >
            <tr>
                <td width="100%" style="padding:${component.padding || "20px 0 0"};">
                    <table class="desk-show-table" bgcolor="#0083BF" width="100%" border="0" cellspacing="0" cellpadding="0">
                        <tr bgcolor="#0083BF">
                            <td bgcolor="#0083BF">
                                <table width="100%" bgcolor="#0083BF">
                                    <td bgcolor="#0083BF" align="left" width="50%" style="padding: 30px 0 20px 30px;">
                                        ${logoHtml}
                                    </td>
        
                                    <td valign="top" align="right" bgcolor="#0083BF" width="50%" style="padding: 30px 20px 20px 0;">
                                        <table bgcolor="#0083BF">
                                            <tr bgcolor="#0083BF">
                                                ${socialMediaLinksHtml}
                                            </tr>
                                        </table>
                                    </td>
                                </table>
                            </td>
                        </tr>
                        <tr bgcolor="#0083BF">
                          <td style="color: #ffffff;font-size: 10px;line-height: 12px;padding: 0 0 10px 30px;" bgcolor="#0083BF">
                              Ferring Pharmaceuticals,<br/><span style="color:#FF00C7">${component.address}</span><br />&zwj;${component.jobCode}&zwj;
                          </td>
                        </tr>
                        <tr bgcolor="#0083BF">
                            <td width="100%" bgcolor="#0083BF">
                                <table width="100%" bgcolor="#0083BF">
                                    <tr bgcolor="#0083BF">
                                        <td valign="top" width="70%" align="left" style="padding: 0 0 30px 30px;" bgcolor="#0083BF">
                                            <table bgcolor="#0083BF">
                                               
                                                <tr bgcolor="#0083BF"> 
                                                    <td
                                                        style="color: #ffffff;font-size: 10px;line-height: 12px;" bgcolor="#0083BF">
                                                        &#169; 2026 Ferring<br />
                                                        FERRING and the Ferring Pharmaceuticals logo are trademarks of the
                                                        Ferring.<br />
                                                        For healthcare professionals only.<br/>
                                                        This material is intended for medical and/or commercial use in<br/>
                                                        accordance with local laws and regulations.
                                                    </td>
                                                </tr>
                                            </table>
                                        </td>
                                        <td width="30%" valign="top" align="right" style="padding: 0 30px 30px 0;" bgcolor="#0083BF">
                                            <table align="right" valign="top" bgcolor="#0083BF">
                                               ${footerLinksHtml}
                                            </table>
                                        </td>
                                    </tr>
                                </table>
                            </td>
                        </tr>
                  </table>
                  <!--[if !mso]><!-->
                    <table class="mbl-show-table" bgcolor="#0083BF" width="100%" border="0" cellspacing="0" cellpadding="0" style="display:none;">
                        <tr bgcolor="#0083BF" align="center">
                          <td bgcolor="#0083BF" align="center" width="100%" style="padding: 20px;">
                            <table align="center" bgcolor="#0083BF">
                              <tr bgcolor="#0083BF" align="center">
                                <td bgcolor="#0083BF" style="padding: 10px 0px 20px 0px;">
                                  ${logoHtml}
                                </td>
                              </tr>
                              <tr bgcolor="#0083BF" align="center">
                                <td bgcolor="#0083BF" style="padding: 0px 0px 10px 0px;">
                                  <table bgcolor="#0083BF">
                                    <tr bgcolor="#0083BF">
                                        ${mobileSocialMediaLinksHtml}
                                    </tr>
                                  </table>
                                </td>
                              </tr>
                              ${mobileFooterLinksHtml}
                              <tr bgcolor="#0083BF" align="center">
                                <td bgcolor="#0083BF" style="color: #ffffff;font-size: 10px;line-height: 12px;padding: 10px 0 0 0;" bgcolor="#0083BF">
                                  Ferring Pharmaceuticals,<br/><span style="color:#FF00C7">${component.address}</span>
                                 </td>
                              </tr>
                              <tr bgcolor="#0083BF" align="center">
                                <td bgcolor="#0083BF" style="color: #ffffff;font-size: 10px;line-height: 12px;padding: 10px 0 0px 0;" bgcolor="#0083BF">
                                    ${component.jobCode}
                                </td>
                              </tr>
                              <tr bgcolor="#0083BF" align="center">
                                <td bgcolor="#0083BF" style="color: #ffffff;font-size: 10px;line-height: 12px;" bgcolor="#0083BF">
                                    &#169; 2026 Ferring
                                </td>
                              </tr> 
                              <tr bgcolor="#0083BF" align="center">
                                <td bgcolor="#0083BF" style="color: #ffffff;font-size: 10px;line-height: 12px;" bgcolor="#0083BF">
                                    FERRING and the Ferring Pharmaceuticals logo are<br/>trademarks of the Ferring.
                                </td>
                              </tr> 
                              <tr bgcolor="#0083BF" align="center">
                                <td bgcolor="#0083BF" style="color: #ffffff;font-size: 10px;line-height: 12px;" bgcolor="#0083BF">
                                    For healthcare professionals only.
                                </td>
                              </tr> 
                              <tr bgcolor="#0083BF" align="center">
                                <td bgcolor="#0083BF" style="color: #ffffff;font-size: 10px;line-height: 12px;padding:0 0 10px 0" bgcolor="#0083BF">
                                    This material is intended for medical and/or commercial use in<br/>accordance with local laws and regulations.
                                </td>
                              </tr> 
                            </table> 
                          </td>
                        </tr>
                    </table>
                  <!--[endif]-->
                </td>
            </tr>
        </table>
      `;
    }
    case "sisi":
      return `
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="${component.backgroundColor || "#ffffff"}">
        <tbody><tr><td style="padding:${component.padding || "0 20px 10px 20px"};font-family:${component.fontFamily || "Arial, sans-serif"};font-size:${component.fontSize || "12px"};color:${component.color || "#000000"};font-weight:${component.fontWeight || "normal"};text-align:${component.textAlign || "left"};line-height:${component.lineHeight || "16px"};background-color:${component.backgroundColor || "#ffffff"};">
          ${component.html || ""}
        </td></tr></tbody>
      </table>`.trim();

    case "orserdu-abbreviations":
    case "geron-abbreviations":
    case "orserdu-references":
    case "geron-references": {
      const value = component.type === "orserdu-references" || component.type === "geron-references"
        ? component.references
        : component.abbreviations;
      const defaultPadding = component.type === "geron-abbreviations" || component.type === "geron-references"
        ? "0 0 10px 0"
        : "0 20px 10px 20px";
      return `
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="${component.backgroundColor || "#ffffff"}">
        <tbody><tr><td style="padding:${component.padding || defaultPadding};font-family:${component.fontFamily || "Arial, sans-serif"};font-size:${component.fontSize || "12px"};color:${component.color || "#646464"};font-weight:${component.fontWeight || "normal"};text-align:${component.textAlign || "left"};line-height:${component.lineHeight || "14px"};background-color:${component.backgroundColor || "#ffffff"};">
          ${value || ""}
        </td></tr></tbody>
      </table>`.trim();
    }

    case "elzonris-isi":
      return `
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" align="center">
        <tbody>
          <tr>
            <td style="padding: ${component.padding || "0 20px 0 20px"}; font-family: ${component.fontFamily || "Arial, sans-serif"};">
              <div style="font-family: ${component.fontFamily || "Arial, sans-serif"};">
                ${formatEmailInk(renderElzonrisIsi(component.html || "", component, paintOrserduInk), null).copy}
              </div>
            </td>
          </tr>
        </tbody>
      </table>
      `;

    case "elzonris-references":
    case "tryvio-references": {
      const fontSize   = component.fontSize   || "10px";
      const color      = component.color      || "#000000";
      const lineHeight = component.lineHeight || getReferenceLineHeight(component.type);
      const fontWeight = component.fontWeight || "normal";
      return `
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
        <tbody><tr>
          <td style="padding: ${component.padding || "0 20px 10px 20px"};">
            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
              <tr>
                <td align="left" valign="top"
                  style="color:${color};font-family:Arial,sans-serif;font-weight:${fontWeight};font-size:${fontSize};line-height:${lineHeight};">
                  <strong>References:&nbsp;</strong>${component.references || ""}
                </td>
              </tr>
            </table>
          </td>
        </tr></tbody>
      </table>
      `.trim();
    }

    case "elzonris-abbreviations":
    case "tryvio-abbreviations": {
      const fontSize   = component.fontSize   || "10px";
      const color      = component.color      || "#000000";
      const lineHeight = component.lineHeight || getReferenceLineHeight(component.type);
      const fontWeight = component.fontWeight || "normal";
      return `
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
        <tbody><tr>
          <td style="padding: ${component.padding || "0 20px 10px 20px"};">
            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
              <tr>
                <td align="left" valign="top"
                  style="color:${color};font-family:Arial,sans-serif;font-weight:${fontWeight};font-size:${fontSize};line-height:${lineHeight};">
                  <strong>Abbreviations:&nbsp;</strong>${component.abbreviations || ""}
                </td>
              </tr>
            </table>
          </td>
        </tr></tbody>
      </table>
      `.trim();
    }

    case "elzonris-ref-abbr": {
      const fontSize   = component.fontSize   || "10px";
      const color      = component.color      || "#000000";
      const lineHeight = component.lineHeight || getReferenceLineHeight(component.type);
      const fontWeight = component.fontWeight || "normal";
      return `
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
        <tbody>
          <tr>
            <td style="padding: ${component.padding || "0 20px 10px 20px"};">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                ${component.references ? `
                <tr>
                  <td align="left" valign="top"
                    style="color:${color};font-family:Arial,sans-serif;font-weight:${fontWeight};font-size:${fontSize};line-height:${lineHeight};">
                    <strong>References:&nbsp;</strong>${component.references}
                  </td>
                </tr>` : ""}
                ${component.abbreviations ? `
                <tr>
                  <td height="6" style="font-size:0;line-height:6px;mso-line-height-rule:exactly;">&nbsp;</td>
                </tr>
                <tr>
                  <td align="left" valign="top"
                    style="color:${color};font-family:Arial,sans-serif;font-weight:${fontWeight};font-size:${fontSize};line-height:${lineHeight};">
                    <strong>Abbreviations:&nbsp;</strong>${component.abbreviations}
                  </td>
                </tr>` : ""}
              </table>
            </td>
          </tr>
        </tbody>
      </table>
      `.trim();
    }

    case "orserdu-isi-select": {
      const c = component as any;
      const outerPadding   = getOrserduIsiSelectPadding(c.padding);
      const heading        = c.heading        ?? "SELECT IMPORTANT SAFETY INFORMATION";
      const headingColor   = c.headingColor   ?? "#006937";
      const headingFontSize= c.headingFontSize?? "16px";
      const headingPadding = getOrserduIsiPadding(c.headingPadding);
      const bulletItems    = (c.bulletItems   ?? []) as Array<{ boldText?: string; normalText?: string; paddingTop?: string; paddingBottom?: string; markerColor?: string }>;
      const bulletColor    = c.bulletColor    ?? "#69d6b5";
      const textColor      = c.textColor      ?? "#000000";
      const fontSize       = c.fontSize       ?? "14px";
      const lineHeight     = c.lineHeight     ?? "16px";
      const backgroundColor= c.backgroundColor?? "#ffffff";
      const footerLine     = c.footerLine     ?? "";
      const footerPadding  = getOrserduIsiPadding(c.footerPadding);
      const bulletTextGap = Math.max(0, Math.min(40, Number.parseInt(String(c.bulletTextGap ?? "4").replace(/px$/i, ""), 10) || 0));

      // Respect the configurable spaceBetweenBullets value
      const spacingPx = getOrserduIsiBulletSpacing(c.spaceBetweenBullets ?? "5");

      const bulletRows = bulletItems.map((item, i) => `
        <tr>
          <td align="left" valign="top"
            style="color:${item.markerColor || bulletColor};font-size:16px;line-height:${lineHeight};padding:${getOrserduIsiBulletSpacing(item.paddingTop)}px ${bulletTextGap}px ${getOrserduIsiBulletSpacing(item.paddingBottom)}px 0;background-color:transparent;white-space:nowrap;">
            &bull;
          </td>
          <td align="left" valign="middle"
            style="color:${textColor};font-size:${fontSize};font-weight:normal;text-align:left;line-height:${lineHeight};font-family:Arial,sans-serif;padding:${getOrserduIsiBulletSpacing(item.paddingTop)}px 0 ${getOrserduIsiBulletSpacing(item.paddingBottom)}px;background-color:${backgroundColor};">
            ${item.boldText ? `<b>${item.boldText}</b>` : ""}${item.normalText ?? ""}
          </td>
        </tr>
        ${i < bulletItems.length - 1 ? `<tr><td colspan="2" height="${spacingPx}" style="font-size:0px;line-height:${spacingPx}px;mso-line-height-rule:exactly;background-color:${backgroundColor};">&nbsp;</td></tr>` : ""}
      `).join("");

      const isiContent = `
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
          <tbody><tr>
            <td style="padding:${headingPadding};background-color:transparent;">
              <div style="font-size:${headingFontSize};color:${headingColor};text-align:left;font-weight:normal;font-family:Arial,sans-serif;line-height:${lineHeight};background-color:transparent;">
                <b>${heading}</b>
              </div>
            </td>
          </tr></tbody>
        </table>
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"
          bgcolor="${backgroundColor}" style="background-color:${backgroundColor};">
          <tbody><tr>
            <td bgcolor="${backgroundColor}" style="padding:0;background-color:transparent;">
              <table bgcolor="${backgroundColor}" style="background-color:${backgroundColor};"
                cellpadding="0" cellspacing="0" border="0" width="100%">
                <tbody>${bulletRows}</tbody>
              </table>
            </td>
          </tr></tbody>
        </table>
        ${footerLine ? `
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
          <tbody><tr>
            <td style="padding:${footerPadding};background-color:transparent;">
              <div style="font-size:${fontSize};color:${textColor};text-align:left;font-weight:normal;font-family:Arial,sans-serif;line-height:${lineHeight};background-color:transparent;">
                <b>${footerLine}</b>
              </div>
            </td>
          </tr></tbody>
        </table>` : ""}
      `.trim();

      return `
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
          <tbody><tr><td style="padding:${outerPadding};">
            ${isiContent}
          </td></tr></tbody>
        </table>
      `.trim();
    }

    case "orserdu-emerald-stats": {
      const leftIconSrc   = component.emeraldLeftIconSrc    || "/2Xmpfs.png";
      const leftIconAlt   = component.emeraldLeftIconAlt    || "mPFS icon";
      const leftHeading   = component.emeraldLeftHeading    || "Primary endpoint in EMERALD";
      const leftStat      = component.emeraldLeftStat       || "";
      const leftHR        = component.emeraldLeftHR         || "";
      const rightNum      = component.emeraldRightStatNumber || "8.6";
      const rightLabelRaw = component.emeraldRightStatLabel  || "months\nmPFS";
      const rightLabel    = rightLabelRaw.replace(/\\n|\n/g, "<br/>");
      const rightDesc     = component.emeraldRightDesc      || "";
      const rightStat     = component.emeraldRightStat      || "";
      const rightHR       = component.emeraldRightHR        || "";
      const pad           = component.padding               || "0 20px 10px 20px";

      return `
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="#ffffff">
  <tbody>
    <tr>
      <td style="padding:${pad};">

        <!-- ΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉ -->
        <!-- DESKTOP layout (hidden on mobile)       -->
        <!-- ΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉ -->
        <table class="deskDisp" role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
          <tbody>
            <tr>
              <!-- LEFT COLUMN -->
              <td class="stack-column" width="50%" valign="top"
                style="width:50%;padding-right:12px;border-right:1px solid #c1c1c1;vertical-align:top;">
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                  <tbody><tr>
                    <td width="72" valign="middle" style="width:72px;">
                      <img src="${leftIconSrc}" alt="${leftIconAlt}" width="72" border="0"
                        style="display:block;width:72px;height:auto;" />
                    </td>
                    <td valign="middle"
                      style="color:#006937;font-family:Arial,sans-serif;font-size:14px;
                             line-height:16px;padding-left:12px;font-weight:700;">
                      ${leftHeading}
                    </td>
                  </tr></tbody>
                </table>
                <p style="color:#2B2E34;font-family:Arial,sans-serif;font-size:14px;
                           line-height:18px;font-weight:400;margin:10px 0 0 0;padding:0;">
                  ${leftStat}
                </p>
                <p style="font-weight:bold;color:#0C6938;font-family:Arial,sans-serif;
                           font-size:14px;line-height:16px;margin:18px 0 0 0;padding:0;">
                  ${leftHR}
                </p>
              </td>
              <!-- RIGHT COLUMN -->
              <td class="stack-column" width="50%" valign="top"
                style="width:50%;padding-left:12px;vertical-align:top;">
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                  <tbody><tr>
                    <td width="60" align="center" valign="top"
                      style="width:60px;text-align:center;vertical-align:top;padding-right:10px;">
                      <p style="margin:0;padding:0;font-family:Arial,sans-serif;
                                 font-size:22px;line-height:24px;font-weight:700;color:#000;">
                        ${rightNum}
                      </p>
                      <p style="margin:0;padding:0;font-family:Arial,sans-serif;
                                 font-size:12px;line-height:14px;font-weight:700;color:#000;">
                        ${rightLabel}
                      </p>
                    </td>
                    <td valign="top"
                      style="color:#231F20;font-family:Arial,sans-serif;font-size:14px;
                             line-height:16px;font-weight:400;vertical-align:top;">
                      ${rightDesc}
                    </td>
                  </tr></tbody>
                </table>
                <p style="color:#000;font-family:Arial,sans-serif;font-size:14px;
                           line-height:18px;font-weight:400;margin:10px 0 0 0;padding:0;">
                  ${rightStat}
                </p>
                <p style="color:#000;font-family:Arial,sans-serif;font-size:14px;
                           line-height:18px;font-weight:400;margin:10px 0 0 0;padding:0;">
                  ${rightHR}
                </p>
              </td>
            </tr>
          </tbody>
        </table>

        <!-- ΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉ -->
        <!-- MOBILE layout (hidden on desktop)       -->
        <!-- ΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉ -->
        <!--[if !mso]><!-->
        <table class="mbDisp" role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"
          style="display:none;">
          <tbody>
            <!-- heading full width -->
            <tr>
              <td style="color:#006937;font-family:Arial,sans-serif;font-size:16px;
                         line-height:18px;font-weight:700;padding-bottom:12px;">
                ${leftHeading}:
              </td>
            </tr>
            <!-- icon + primary stat side by side -->
            <tr>
              <td>
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                  <tbody><tr>
                    <td width="72" valign="top" style="width:72px;padding-right:12px;">
                      <img src="${leftIconSrc}" alt="${leftIconAlt}" width="72" border="0"
                        style="display:block;width:72px;height:auto;" />
                    </td>
                    <td valign="top"
                      style="color:#2B2E34;font-family:Arial,sans-serif;font-size:14px;
                             line-height:18px;font-weight:400;">
                      ${leftStat}
                    </td>
                  </tr></tbody>
                </table>
              </td>
            </tr>
            <!-- primary HR -->
            <tr>
              <td style="font-weight:bold;color:#0C6938;font-family:Arial,sans-serif;
                         font-size:14px;line-height:16px;padding:14px 0 14px 0;">
                ${leftHR}
              </td>
            </tr>
            <!-- horizontal separator -->
            <tr>
              <td height="1" bgcolor="#c1c1c1"
                style="font-size:0;line-height:1px;background-color:#c1c1c1;padding:0;">
              </td>
            </tr>
            <!-- spacing -->
            <tr><td height="14" style="font-size:0;line-height:14px;">&nbsp;</td></tr>
            <!-- secondary description full width -->
            <tr>
              <td style="color:#231F20;font-family:Arial,sans-serif;font-size:14px;
                         line-height:18px;font-weight:400;padding-bottom:10px;">
                ${rightDesc}
              </td>
            </tr>
            <!-- stat number + secondary stat side by side -->
            <tr>
              <td>
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                  <tbody><tr>
                    <td width="60" align="left" valign="top"
                      style="width:60px;text-align:left;vertical-align:top;padding-right:12px;">
                      <p style="margin:0;padding:0;font-family:Arial,sans-serif;
                                 font-size:16px;line-height:18px;font-weight:700;color:#000;">
                        ${rightNum}<br/>${rightLabel}
                      </p>
                    </td>
                    <td valign="top"
                      style="color:#000;font-family:Arial,sans-serif;font-size:14px;
                             line-height:18px;font-weight:400;vertical-align:top;">
                      ${rightStat}
                    </td>
                  </tr></tbody>
                </table>
              </td>
            </tr>
            <!-- secondary HR -->
            <tr>
              <td style="color:#000;font-family:Arial,sans-serif;font-size:14px;
                         line-height:18px;font-weight:400;padding-top:10px;">
                ${rightHR}
              </td>
            </tr>
          </tbody>
        </table>
        <!--<![endif]-->

      </td>
    </tr>
  </tbody>
</table>`.trim();
    }

    case "tryvio-isi": {
      // The stored HTML already contains its own padding ΓÇö emit it directly
      return (component as any).html || "";
    }

    case "tryvio-abbrev-ref": {
      const c   = component as any;
      const pad = c.padding   || "0 30px 10px 30px";
      const fs  = c.fontSize  || "12px";
      const col = c.color     || "#646464";
      const lh  = c.lineHeight|| "14px";
      const abbr = c.abbreviations || "";
      const refs = c.references    || "";
      return `
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
          <tbody>
            ${abbr ? `<tr><td style="padding:${pad};font-family:Arial,sans-serif;font-size:${fs};color:${col};line-height:${lh};"><b>Abbreviations: </b>${abbr}</td></tr>` : ""}
            ${refs ? `<tr><td style="padding:${abbr ? `0 ${pad.split(' ').slice(1).join(' ')}` : pad};font-family:Arial,sans-serif;font-size:${fs};color:${col};line-height:${lh};padding-top:6px;"><b>References: </b>${refs}</td></tr>` : ""}
          </tbody>
        </table>`.trim();
    }

    case "tryvio-footer": {
      const logoSrc        = component.tryvioFooterLogoSrc    || "/logo.png";
      const logoHref       = component.tryvioFooterLogoHref   || "#";
      const logoAlt        = component.tryvioFooterLogoAlt    || "Tryvio";
      const emailLine      = component.tryvioFooterEmailLine   || "This email was sent to {{Account.PersonEmail}}";
      const sentByLine     = component.tryvioFooterSentByLine  || "This email was sent by: Idorsia Pharmaceuticals US Inc.";
      const addressLine    = component.tryvioFooterAddressLine || "One Radnor Corporate Center, Suite 101, Radnor, PA 19087";
      const privacyFull    = component.tryvioFooterPrivacyText || "We respect your right to privacy - view our Privacy policy.";
      const privacyHref    = component.tryvioFooterPrivacyHref || "https://www.idorsia.us/privacy-policy";
      const unsubText      = component.tryvioFooterUnsubscribeText || "Unsubscribe";
      const unsubHref      = component.tryvioFooterUnsubscribeHref || "{{unsubscribe_product_link}}";
      const liSrc          = component.tryvioFooterLinkedinSrc  || "/linkedin.png";
      const liHref         = component.tryvioFooterLinkedinHref || "https://www.linkedin.com/company/tryvio-aprocitentan/";
      const liAlt          = component.tryvioFooterLinkedinAlt  || "LinkedIn";
      const copyText       = component.tryvioFooterCopyrightText || "┬⌐2026 Idorsia Pharmaceuticals, Ltd.";
      const copyHref       = component.tryvioFooterCopyrightHref || "https://www.idorsia.us/";
      const jobCode        = component.tryvioFooterJobCode      || "US-AP-00162 04/26";
      const idorsiaLogoSrc = component.tryvioFooterIdorsiaLogoSrc  || "/Idorsia.png";
      const idorsiaHref    = component.tryvioFooterIdorsiaLogoHref || "https://www.idorsia.us/";
      const idorsiaAlt     = component.tryvioFooterIdorsiaLogoAlt  || "Idorsia logo";

      // Split privacy text around "Privacy policy" to inject the hyperlink
      const privacySplit = privacyFull.split("Privacy policy");
      const privacyHTML  = `${privacySplit[0]}<a href="${privacyHref}" target="_blank" style="text-decoration:underline !important;color:#002D7C;">Privacy policy</a>${privacySplit[1] ?? ""}`;

      const tdStyle = `font-weight:700;color:#002D7C;font-family:Arial,sans-serif;font-size:12px;line-height:16px;text-align:center;`;

return `
<table class="mobile-table" width="100%" align="center" bgcolor="#E7E7E7" border="0" cellpadding="0" cellspacing="0" style="max-width:600px;">
  <tr><td>
    <table width="100%" bgcolor="#E7E7E7" border="0" cellspacing="0" cellpadding="0">
      <tbody>
        <tr>
          <td width="5%" style="font-size:0;line-height:1px;">&nbsp;</td>
          <td>
            <table width="100%" border="0" cellspacing="0" cellpadding="0">
              <tbody>
                <!-- top spacer -->
                <tr><td width="100%" height="40" style="font-size:0;line-height:40px;mso-line-height-rule:exactly;">&nbsp;</td></tr>

                <!-- TRYVIO logo (centered) -->
                <tr align="center">
                  <td>
                    <table width="100%" align="center" bgcolor="#E7E7E7" border="0" cellspacing="0" cellpadding="0">
                      <tbody>
                        <tr>
                          <td width="5%" bgcolor="#E7E7E7" style="font-size:0;line-height:1px;">&nbsp;</td>
                          <td align="center">
                            <a href="${logoHref}" target="_blank" style="display:block;">
                              <img src="${logoSrc}" alt="${logoAlt}" width="260" height="auto" border="0"
                                style="display:block;padding:0;width:100%;max-width:260px;height:auto;" class="imgwidth" />
                            </a>
                          </td>
                          <td width="5%" bgcolor="#E7E7E7" style="font-size:0;line-height:1px;">&nbsp;</td>
                        </tr>
                      </tbody>
                    </table>
                  </td>
                </tr>

                <!-- 23px spacer -->
                <tr><td height="23" style="font-size:0;line-height:23px;mso-line-height-rule:exactly;">&nbsp;</td></tr>

                <!-- "Sent to" -->
                <tr><td style="${tdStyle}padding:0 0 10px 0;">${emailLine}</td></tr>

                <!-- "Sent by" -->
                <tr><td style="${tdStyle}padding:0 0 10px 0;">${sentByLine}</td></tr>

                <!-- Address -->
                <tr><td style="${tdStyle}padding:0 0 34px 0;">${addressLine}</td></tr>

                <!-- Privacy -->
                <tr><td style="${tdStyle}padding:0 0 10px 0;">${privacyHTML}</td></tr>

                <!-- Unsubscribe -->
                <tr>
                  <td style="${tdStyle}padding:0 0 40px 0;">
                    <a href="${unsubHref}" target="_blank" style="text-decoration:underline !important;color:#002D7C;">${unsubText}</a>
                  </td>
                </tr>

                <!-- 40px spacer before LinkedIn -->
                <tr><td height="40" style="font-size:0;line-height:40px;mso-line-height-rule:exactly;">&nbsp;</td></tr>

                <!-- LinkedIn icon (centered) -->
                <tr>
                  <td valign="top" align="center">
                    <a href="${liHref}" target="_blank" style="display:inline-block;">
                      <img src="${liSrc}" alt="${liAlt}" width="40" height="40" border="0"
                        style="display:block;padding:0;width:40px;height:40px;" />
                    </a>
                  </td>
                </tr>

                <!-- 30px spacer after LinkedIn -->
                <tr><td height="30" style="font-size:0;line-height:30px;mso-line-height-rule:exactly;">&nbsp;</td></tr>

                <!-- Copyright -->
                <tr>
                  <td style="${tdStyle}font-size:10px;line-height:14px;padding:0 0 10px 0;">
                    <a href="${copyHref}" target="_blank" style="text-decoration:underline !important;color:#002D7C;">${copyText}</a>
                  </td>
                </tr>

                <!-- Job code -->
                <tr><td height="10" style="font-size:0;line-height:10px;mso-line-height-rule:exactly;">&nbsp;</td></tr>
                <tr><td style="${tdStyle}padding:0 0 30px 0;">${jobCode}</td></tr>

                <!-- Idorsia logo (left-aligned) -->
                <tr>
                  <td valign="top" align="left">
                    <a href="${idorsiaHref}" target="_blank" style="display:block;width:111px;">
                      <img src="${idorsiaLogoSrc}" alt="${idorsiaAlt}" width="111" height="auto" border="0"
                        style="display:block;padding:0;width:111px;max-width:111px;height:auto;" />
                    </a>
                  </td>
                </tr>

                <!-- bottom spacer -->
                <tr><td width="100%" height="40" style="font-size:0;line-height:40px;mso-line-height-rule:exactly;">&nbsp;</td></tr>
              </tbody>
            </table>
          </td>
          <td width="5%" style="font-size:0;line-height:1px;">&nbsp;</td>
        </tr>
      </tbody>
    </table>
  </td></tr>
</table>`.trim();
    }

    case "orserdu-image-text-block":
    case "elzonris-image-text-block": {

      const display = component.displayType || "all";
      const explicitBackground = normalizeHighlightInk(component.backgroundColor || "");
      const visibilityClass = display === "mobile-only" ? "mbl-show-table"
        : display === "desktop-only" ? "desk-show-table" : "";
      const tableClass = ["mobile-table", visibilityClass].filter(Boolean).join(" ");
      // Without a fill, let the parent show through in both light and dark clients.
      const backgroundAttributes = explicitBackground
        ? ` bgcolor="${explicitBackground}" style="background-color:${explicitBackground} !important;background-image:linear-gradient(${explicitBackground},${explicitBackground}) !important;"`
        : "";
      const imageSrc = component.imageTextImageSrc || "";
      const imageAlt = component.imageTextImageAlt || "";
      const configuredImageWidth = Number(component.imageTextImageWidth);
      const imageWidth = Number.isFinite(configuredImageWidth) && configuredImageWidth > 0
        ? configuredImageWidth
        : 167;
      const innerPadding = component.padding || "0 20px 10px 20px";
      const verticalAlign = component.imageTextVerticalAlign || "top";
      const textAlign = component.textAlign || "left";
      const imagePosition = component.imageTextImagePosition || "left";
      const imageTextGap = component.imageTextGap !== undefined && Number.isFinite(component.imageTextGap)
        ? Math.max(0, component.imageTextGap)
        : 16;
      const fluidImage = component.imageTextBullets && imageWidth > 96;
      const mobileImage = fluidImage && pdfMode === "mobile";
      const cellWidth = mobileImage ? "35%" : imageWidth;
      const imageCell = `
                <td ${fluidImage ? 'class="image-bullet-picture"' : ""} valign="${verticalAlign}" align="center" width="${cellWidth}" style="vertical-align:${verticalAlign};width:${mobileImage ? "35%" : imageWidth + "px"};padding:0;">
                  <img width="${imageWidth}" src="${imageSrc}" alt="${escapeHtmlText(imageAlt)}" style="display:block;width:${imageWidth}px;max-width:100%;height:auto;" />
                </td>`;
      const gapCell = `
                <td width="${imageTextGap}" style="width:${imageTextGap}px;font-size:0;line-height:1px;mso-line-height-rule:exactly;">&nbsp;</td>`;
      const chosenColor = normalizeHighlightInk(component.color || "");
      const textColor = chosenColor || resolveImageTextColor(undefined, explicitBackground);
      const marker = normalizeHighlightInk(imageTextMarker(component)) || textColor;
      const typography = `font-family:Arial,sans-serif;font-size:${component.fontSize || "14px"};line-height:${component.lineHeight || "20px"};`;
      const spacing = component.paragraphSpacingPx ?? 0;
      // Dedicated marker cells give wrapped lines a hanging indent even in Word Outlook.
      const rows = imageTextRows(component).map((html, index) => {
        const content = applyTextParagraphSpacing(html, spacing, false);
        const { copy, textStyle, classes } = formatAdaptiveBoxCopy(content, textColor, explicitBackground ?? undefined, !!chosenColor);
        const pad = index ? spacing : 0;
        const bullet = component.imageTextBullets
          ? `<td valign="top" align="left" width="16" style="width:16px;padding-top:${pad}px;${typography}"><font color="${marker}" class="${orserduColorClass(marker)}" style="${orserduInkStyle(marker)}">&bull;</font></td>`
          : "";
        return `<tr>${bullet}<td valign="top" align="${textAlign}" class="${classes}" style="padding-top:${pad}px;${textStyle}${typography}text-align:${textAlign};overflow-wrap:anywhere;word-wrap:break-word;">${copy}</td></tr>`;
      }).join("");
      const textCell = `
                <td valign="${verticalAlign}" style="vertical-align:${verticalAlign};">
                  <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="table-layout:fixed;">
                    <tbody>${rows}</tbody>
                  </table>
                </td>`;
      const contentCells = !imageSrc
        ? textCell
        : imagePosition === "right"
          ? `${textCell}${gapCell}${imageCell}`
          : `${imageCell}${gapCell}${textCell}`;
      const block = `
      <table class="${tableClass}" valign="top" width="100%" align="center"${backgroundAttributes} border="0" cellspacing="0" cellpadding="0">
        <tbody><tr>
          <td valign="top" width="100%" style="padding:${innerPadding};">
            <table class="mobile-table" width="100%" align="center" border="0" cellspacing="0" cellpadding="0" style="table-layout:fixed;">
              <tbody><tr>${contentCells}</tr></tbody>
            </table>
          </td>
        </tr></tbody>
      </table>`.trim();
      return `<table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0"
        class="${display === "all" ? "" : visibilityClass}">
        <tr><td style="padding:${component.outerPadding || DEFAULT_IMAGE_TEXT_OUTER_PADDING};">${block}</td></tr>
      </table>`;
    }

    default:
      return "";
  }
}

export function generateComponentHTML(component: EmailComponent, pdfMode?: 'desktop' | 'mobile', isNested = false): string {
  const html = generateComponentHTMLInternal(component, pdfMode, isNested);
  return component?.displayType === "mobile-only"
    ? `<!--[if !mso]><!-->${html}<!--<![endif]-->`
    : html;
}

export function generateEmailHTML(
  components: EmailComponent[],
  preHeaderText?: string,
  pdfMode?: 'desktop' | 'mobile',
): string {
  const componentHTML = components
    .map((component) => generateComponentHTML(component, pdfMode))
    .join("");

  const assetBaseUrl =
    (typeof process !== "undefined" && process.env?.NEXT_PUBLIC_EMAIL_ASSET_BASE_URL) ||
    (typeof window !== "undefined" ? window.location.origin : "");
  const fontFaceCss = getEmailFontFaceCss(assetBaseUrl, componentHTML);
  const html = `
<!DOCTYPE html>
<html lang="en">
<head>
    <meta http-equiv="Content-Type" content="text/html; charset=utf-8">
          <!--Set the initial scale of the email.-->
          <meta name="viewport" content="width=device-width, initial-scale=1">
          <!--Force Outlook clients to render with a better MS engine.-->
          <meta http-equiv="X-UA-Compatible" content="IE=Edge">
          <!--Help prevent blue links and autolinking-->
          <meta name="format-detection" content="telephone=no, date=no, address=no, email=no">
          <!--prevent Apple from reformatting and zooming messages.-->
          <meta name="x-apple-disable-message-reformatting">

          <!--target dark mode-->
          <meta name="color-scheme" content="light dark">
          <meta name="supported-color-schemes" content="light dark">

    <title>Email Template</title>
    ${fontFaceCss ? `<style>${fontFaceCss}</style>` : ""}

    <!--to support dark mode meta tags-->
    <style type="text/css">
          :root {
              color-scheme: light dark;
              supported-color-schemes: light dark;
          }
    </style>
    <style ${EMAIL_DARK_MODE_STYLE_MARKER}>${EMAIL_DARK_MODE_CSS}</style>
    <style>
        /* Reset styles */
        body, table, td, p, a, li, blockquote {
            -webkit-text-size-adjust: 100%;
            -ms-text-size-adjust: 100%;
        }
        table, td {
            mso-table-lspace: 0pt;
            mso-table-rspace: 0pt;
        }
        img {
           
            border: 0;
            outline: none;
            text-decoration: none;
            height: auto;
            line-height: 100%;
            text-decoration: none;
        }

         .desk-show-table {
            display: table !important;
        }

        .desk-show-tr {
            display: table-row !important;
        }

        .desk-show-cell {
            display: table-cell !important;
        }


        .mbl-show-table {
            display: none !important;
        }

        .mbl-show-tr {
            display: none !important;
        }

        .mbl-show-cell {
            display: none !important;
        }

        /* emerald stats default: show desktop, hide mobile */
        .deskDisp { display: table !important; }
        .mbDisp   { display: none  !important; }
        .geron-footer-table,
        .geron-footer-table td,
        .geron-footer-table table { background-color: #173782 !important; }
        .geron-footer-table td.deskDisp { display: table-cell !important; }
        .geron-footer-table td.mbDisp { display: none !important; }
       

        sup, sub {
            line-height: 0;
            font-size: 60%;
            mso-ansi-font-size: 95%;
        }

        a:link.no-underline {
            text-decoration: none !important;
        }

       
        sup {
            line-height: 0;
        }
        
        /* Client-specific styles */
        .ReadMsgBody { width: 100%; }
        .ExternalClass { width: 100%; }
        .ExternalClass, .ExternalClass p, .ExternalClass span, .ExternalClass font, .ExternalClass td, .ExternalClass div {
            line-height: 100%;
        }

        a[x-apple-data-detectors],
        a[x-apple-data-detectors-type],
        .apple-no-link a[x-apple-data-detectors] {
            color: inherit !important;
            text-decoration: none !important;
            font-size: inherit !important;
            font-family: inherit !important;
            font-weight: inherit !important;
            line-height: inherit !important;
        }

        .apple-no-link,
        .apple-no-link a,
        .apple-no-link a[x-apple-data-detectors],
        .apple-no-link a[x-apple-data-detectors-type] {
            color: inherit !important;
            text-decoration: none !important;
            -webkit-text-size-adjust: 100% !important;
        }

        .mobile {
          display: none !important;
        }

        .desktop {
          display: inline-block !important;
        }

        @media only screen and (max-width: 480px) {
            .image-bullet-picture { width: 35% !important; }

            .mobile {
                display: inline-block !important;
              }

              .desktop {
                display: none !important;
              }

                .desk-show-table {
                display: none !important;
            }

            .desk-show-tr {
                display: none!important;
            }

            .desk-show-cell {
                display: none !important;
            }
          
             .mbl-show-table {
                display: table !important;
            }

            .mbl-show-tr {
                display: table-row !important;
            }

            .mbl-show-cell {
                display: table-cell !important;
            }

            /* emerald stats: hide desktop table, show mobile table */
            .deskDisp {
                display: none !important;
            }

            .mbDisp {
                display: table !important;
            }

            .geron-footer-table { width: 100% !important; }
            .geron-footer-table td.deskDisp { display: none !important; }
            .geron-footer-table td.mbDisp { display: table-cell !important; }
           
       

            .mbl-text-center {
                text-align: center !important;
            }

             .footer-link-col {
                display: block !important;
                width: 95% !important;
                text-align: center !important;
                padding: 4px 0 !important;
              }

              .email-footer-cell {
                display: block !important;
                width: 100% !important;
                text-align: center !important;
                padding: 4px 0 !important;
              }

              .email-footer-sep {
                display: none !important;
              }

               .mbl-pL0 {
              padding-left: 0 !important;
            }

            .mbl-pR0 {
              padding-right: 0 !important;
            }

            .mbl-pT10 {
              padding-top : 10px !important;
            }

            .brand-logo-col {
              display: block !important;
              width: 100% !important;
              text-align: center !important;
              padding: 8px 0 !important;
            }

            .brand-logo-col img {
              margin: 0 auto !important;
            }

            /* Elzonris CTA: full width with 20px side padding on mobile */
            .elzonris-cta-outer {
              padding-left: 20px !important;
              padding-right: 20px !important;
            }

            .elzonris-cta-table {
              width: 100% !important;
            }

        }
        
        /* Mobile styles */
        @media only screen and (max-width: 600px) {

            .email-container {
                width: 100% !important;
                max-width: 100% !important;
            }

            .w90p {
              width: 90% !important;
            }

            .w95p {
              width: 95% !important;
            }

            .w100p {
              display: block !important;
              width: 100% !important;
              max-width: 100% !important;
            }

           

            .mbl-center{
              text-align : center !important;
            }
        }
    </style>
</head>
<body class="orserdu-email-body" style=" margin: 0 !important; padding: 0 !important; font-family: Arial, sans-serif; " topmargin="0"
   leftmargin="0" marginheight="0" marginwidth="0">
    <div
        style=" display: none !important; mso-hide: all; font-size: 1px; color: #fefefe; line-height: 1px; font-family: Arial, sans-serif; max-height: 0px; max-width: 0px; opacity: 0; overflow: hidden; ">
        ${preHeaderText ? preHeaderText : "&nbsp;"}&nbsp; </div>
    <table cellpadding="0" cellspacing="0" border="0" width="100%" style="background-color: #f4f4f4;">
        <tr>
            <td align="center" style="background-color: #eeeeee" bgcolor="#EEEEEE">
                <table class="email-container" cellpadding="0" cellspacing="0" border="0" width="600" style="background-color: #ffffff; max-width: 600px;">
                <tr>
                    <td>
                      ${componentHTML}
                    </td>
                </tr>
                </table>
            </td>
        </tr>
    </table>
</body>
</html>
  `.trim();
  const preparedHtml = prepareEmailHtml(html);
  return assetBaseUrl ? normalizeHtmlImageSrcs(preparedHtml, assetBaseUrl) : preparedHtml;
}
