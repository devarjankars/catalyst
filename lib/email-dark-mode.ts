import { Parser } from "htmlparser2";

export const EMAIL_DARK_MODE_STYLE_MARKER = "data-email-dark-mode-styles-v2";

const ORSERDU_COLOR_STYLES = "data-orserdu-color-styles";

export function orserduColorClass(color: string): string {
  return `orserdu-ink-${color.slice(1).toLowerCase()}`;
}

export function orserduInkStyle(color: string): string {
  return `color:${color} !important;-webkit-text-fill-color:${color} !important;mso-style-textfill-type:solid;mso-style-textfill-fill-color:${color};`;
}

export function normalizeHighlightInk(color: string): string | null {
  const value = color.trim().toLowerCase();
  if (/^#[0-9a-f]{6}$/.test(value)) return value;
  if (/^#[0-9a-f]{3}$/.test(value)) return `#${value.slice(1).replace(/./g, digit => digit + digit)}`;
  if (value === "black") return "#000000";
  if (value === "white") return "#ffffff";
  const rgb = value.match(/^rgb\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)$/);
  if (rgb && rgb.slice(1).every(channel => Number(channel) <= 255)) {
    return "#" + rgb.slice(1).map(channel => Number(channel).toString(16).padStart(2, "0")).join("");
  }
  return null;
}

function luminance(hex: string): number {
  const [red, green, blue] = [1, 3, 5].map(offset => {
    const value = Number.parseInt(hex.slice(offset, offset + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

export function highlightUsesWhiteInDarkMode(background: string): boolean {
  const hex = normalizeHighlightInk(background);
  return !!hex && luminance(hex) <= 1.05 / 4.5 - 0.05;
}

export function resolveBoxInk(color: string, background: string): string {
  const ink = normalizeHighlightInk(color);
  const fill = normalizeHighlightInk(background) ?? "#ffffff";
  if (ink) {
    const levels = [luminance(ink), luminance(fill)];
    const contrast = (Math.max(...levels) + 0.05) / (Math.min(...levels) + 0.05);
    if (contrast >= 4.5) return ink;
  }
  return highlightUsesWhiteInDarkMode(fill) ? "#ffffff" : "#000000";
}

export function resolveImageTextColor(color?: string, background?: string | null): string {
  return color || (background && highlightUsesWhiteInDarkMode(background) ? "#ffffff" : "#000000");
}

function ensureOrserduColorStyles(html: string): string {
  if (html.includes(ORSERDU_COLOR_STYLES)) return html;
  const colors = new Set(html.match(/\borserdu-ink-[a-f0-9]{6}\b/g));
  const rules = [...colors].map(className => {
    const color = `#${className.slice("orserdu-ink-".length)}`;
    return `[data-ogsc] .${className}, [data-ogsc].${className}, [data-ogsb] .${className}, [data-ogsb].${className} { ${orserduInkStyle(color)} }`;
  });
  // Rich editor tags should follow the chart cell's ink in dark mode.
  // Explicit selection colors remain inline and take priority over these rules.
  if (html.includes("results-copy")) {
    rules.push(".results-copy b, .results-copy strong, .results-copy p, .results-copy div, .results-copy span { color:inherit !important; -webkit-text-fill-color:inherit !important; }");
  }
  // Share gradient and Outlook color fallbacks across matching table cells.
  // Repeating these on every cell can cause Gmail to clip larger tables.
  for (const name of new Set(html.match(/\bae-[a-f0-9]{6}-[a-f0-9]{6}\b/g))) {
    const [, fill, ink] = name.split("-");
    const style = `background-color:#${fill} !important;background-image:linear-gradient(#${fill},#${fill}) !important;${orserduInkStyle("#" + ink)}`;
    rules.push(`td.${name}, th.${name}, [data-ogsb] .${name}, [data-ogsc] .${name} { ${style} }`);
  }
  // Outlook can recolor the table and cell separately. Restore each box's
  // own fill without applying it to adjacent content or the outer padding.
  const fills = new Set(html.match(/\belzonris-fill-[a-f0-9]{6}\b/g));
  for (const name of fills) {
    const color = `#${name.slice("elzonris-fill-".length)}`;
    const fill = `background-color:${color} !important;background-image:linear-gradient(${color},${color}) !important;`;
    rules.push(
      `@media (prefers-color-scheme: dark) { .${name} { ${fill} } }`,
      `[data-ogsb] .${name}, .${name}[data-ogsb], [data-ogsc] .${name}, .${name}[data-ogsc] { ${fill} }`,
    );
  }
  if (html.includes("orserdu-highlight-dark-white")) {
    const white = orserduInkStyle("#ffffff");
    const selector = ".orserdu-highlight-dark-white .orserdu-highlight-ink";
    rules.push(
      `@media (prefers-color-scheme: dark) { ${selector} { ${white} } }`,
      `[data-ogsc] ${selector}, [data-ogsb] ${selector}, .orserdu-highlight-dark-white[data-ogsc] .orserdu-highlight-ink, .orserdu-highlight-dark-white[data-ogsb] .orserdu-highlight-ink { ${white} }`,
    );
  }
  if (html.includes("orserdu-adaptive-background")) {
    const background = ".orserdu-adaptive-background";
    rules.push(
      `[data-ogsc] ${background}, [data-ogsb] ${background}, ${background}[data-ogsc], ${background}[data-ogsb] { background-color:#1c1c1e !important;background-image:linear-gradient(#1c1c1e,#1c1c1e) !important; }`,
    );
  }
  if (html.includes("orserdu-gmail-screen")) {
    // Gmail can invert the two black layers while the box gradient retains its color.
    rules.push(
      "u + .orserdu-email-body .orserdu-gmail-screen { background:#000 !important;mix-blend-mode:screen; }",
      "u + .orserdu-email-body .orserdu-gmail-difference { background:#000 !important;mix-blend-mode:difference; }",
      "u + .orserdu-email-body .orserdu-gmail-difference, u + .orserdu-email-body .orserdu-gmail-difference * { -webkit-text-fill-color:currentColor !important; }",
    );
  }
  if (!rules.length) return html;
  const style = `<style ${ORSERDU_COLOR_STYLES}>${rules.join("\n")}</style>`;
  return /<\/head\s*>/i.test(html) ? html.replace(/<\/head\s*>/i, `${style}</head>`) : style + html;
}

export const EMAIL_DARK_MODE_CSS = `
@media (prefers-color-scheme: dark) {
  .dark-img {
    display: block !important;
    width: auto !important;
    overflow: visible !important;
    float: none !important;
    max-height: inherit !important;
    max-width: inherit !important;
    line-height: auto !important;
    margin-top: 0 !important;
    visibility: inherit !important;
  }

  .light-img {
    display: none !important;
  }

  .darkmode {
    background-color: #1c1c1e !important;
    background-image: linear-gradient(#1c1c1e, #1c1c1e) !important;
  }

  body,
  body table,
  body td,
  body div,
  body p,
  body span,
  body li,
  body strong,
  body b {
    color: #ffffff !important;
    -webkit-text-fill-color: #ffffff !important;
  }

  [bgcolor="#ffffff"],
  [bgcolor="#FFFFFF"],
  [bgcolor="#eeeeee"],
  [bgcolor="#EEEEEE"],
  [bgcolor="#f4f4f4"],
  [bgcolor="#F4F4F4"],
  [bgcolor="#f1f1f1"],
  [bgcolor="#F1F1F1"],
  [style*="background-color:#ffffff"],
  [style*="background-color: #ffffff"],
  [style*="background-color:#FFFFFF"],
  [style*="background-color: #FFFFFF"],
  [style*="background-color:#eeeeee"],
  [style*="background-color: #eeeeee"],
  [style*="background-color:#EEEEEE"],
  [style*="background-color: #EEEEEE"],
  [style*="background-color:#f4f4f4"],
  [style*="background-color: #f4f4f4"],
  [style*="background-color:#F4F4F4"],
  [style*="background-color: #F4F4F4"],
  [style*="background-color:#f1f1f1"],
  [style*="background-color: #f1f1f1"],
  [style*="background-color:#F1F1F1"],
  [style*="background-color: #F1F1F1"] {
    background-color: #1c1c1e !important;
    background-image: linear-gradient(#1c1c1e, #1c1c1e) !important;
  }

  .dm_text {
    color: #ffffff !important;
    -webkit-text-fill-color: #ffffff !important;
  }

  .linkLightBlue {
    color: #00acdf !important;
  }

  #initial-table {
    background-color: #2c2c2e !important;
  }

  .dark_td {
    background-color: #3a3a3c !important;
  }

  .darkmode,
  .darkmode td,
  .darkmode table {
    background-color: #1c1c1e !important;
    background-image: linear-gradient(#1c1c1e, #1c1c1e) !important;
  }

  .dm-text {
    color: #ffffff !important;
    -webkit-text-fill-color: #ffffff !important;
  }

  .dm-green {
    color: #6ed6a8 !important;
    -webkit-text-fill-color: #6ed6a8 !important;
  }

  .dm-navy {
    color: #a8c7fa !important;
    -webkit-text-fill-color: #a8c7fa !important;
  }

  .email-dark-bullet {
    color: #ffffff !important;
    -webkit-text-fill-color: #ffffff !important;
  }

  .dm-link,
  .dm-link a {
    color: #8ab4f8 !important;
    -webkit-text-fill-color: #8ab4f8 !important;
  }

  /* Match the charcoal surface Gmail gives this footer in dark mode. */
  table.orserdu-legal-footer[bgcolor] {
    background-color: #2c2d2f !important;
    background-image: linear-gradient(#2c2d2f, #2c2d2f) !important;
  }

  table.orserdu-legal-footer td,
  table.orserdu-legal-footer td :is(div, p, span, strong, b, li):not(a *) {
    color: #ffffff !important;
    -webkit-text-fill-color: #ffffff !important;
  }

  .dm-footer {
    background-color: #242426 !important;
  }

  .elzonris-cta-bg {
    background-color: #f55a1f !important;
  }

  .elzonris-cta-text {
    color: #ffffff !important;
  }
}
`;

export function ensureEmailDarkModeStyles(html: string): string {
  if (html.includes(EMAIL_DARK_MODE_STYLE_MARKER)) return html;

  const style = `<style ${EMAIL_DARK_MODE_STYLE_MARKER}>${EMAIL_DARK_MODE_CSS}</style>`;
  if (/<\/head\s*>/i.test(html)) {
    return html.replace(/<\/head\s*>/i, `${style}</head>`);
  }

  const htmlTag = /<html\b[^>]*>/i.exec(html);
  if (htmlTag) {
    const insertionPoint = htmlTag.index + htmlTag[0].length;
    return `${html.slice(0, insertionPoint)}<head>${style}</head>${html.slice(insertionPoint)}`;
  }

  return `${style}${html}`;
}

export function removeEmailDarkModeStyles(html: string): string {
  const markerPattern = EMAIL_DARK_MODE_STYLE_MARKER.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return html.replace(
    new RegExp(`<style\\b(?=[^>]*\\b${markerPattern}\\b)[^>]*>[\\s\\S]*?<\\/style\\s*>`, "gi"),
    "",
  );
}

function setEmailInk(tag: string, ink: string): string {
  const declarations = orserduInkStyle(ink);
  const style = /(\sstyle\s*=\s*)(["'])([\s\S]*?)\2/i;
  if (!style.test(tag)) return tag.replace(/>$/, ` style="${declarations}">`);
  return tag.replace(style, (_style, prefix, quote, value: string) => {
    const remaining = value.replace(/(^|;)\s*(?:color|-webkit-text-fill-color|mso-style-textfill-type|mso-style-textfill-fill-color)\s*:[^;]+/gi, "").replace(/^;+/, "");
    return `${prefix}${quote}${declarations}${remaining}${quote}`;
  });
}

function textInk(style: string): string | null {
  return normalizeHighlightInk(style.match(/(?:^|;)\s*color\s*:\s*([^;!]+)/i)?.[1] ?? "");
}

// Resolve color at the visible text, since an editor selection can be
// nested inside older formatting. Keep the original email markup intact.
function protectEmailLinks(html: string): string {
  if (!/<a\b/i.test(html)) return html;
  const stack: (string | null)[] = [];
  const colors = new Map<number, Set<string>>();
  let active: Set<string> | undefined;
  const parser = new Parser({
    onopentag(name, attrs) {
      const style = attrs.style || "";
      const isLink = name === "a" && attrs.href !== undefined;
      if (isLink) {
        active = new Set();
        colors.set(parser.startIndex, active);
      }
      const inherit = !isLink || /(?:^|;)\s*color\s*:\s*inherit\b/i.test(style);
      const own = normalizeHighlightInk(attrs["data-email-selection-color"] || "") ||
        textInk(style) || (name === "font" && normalizeHighlightInk(attrs.color || ""));
      stack.push(own || (inherit && stack[stack.length - 1]) || null);
    },
    ontext(text) {
      if (!active || !text.trim()) return;
      const color = stack[stack.length - 1];
      active.add(color ?? "#0563c1");
    },
    onclosetag(name) {
      stack.pop();
      if (name === "a") active = undefined;
    },
  });
  parser.end(html);

  return html.replace(/(<a\b(?:[^"'<>]|"[^"]*"|'[^']*')*>)([\s\S]*?)(<\/a\s*>)/gi, (link, opening, content: string, closing, offset) => {
    const inks = colors.get(offset);
    // Preserve image links and intentional multicolor text without flattening them.
    if (!inks || inks.size !== 1) return link;
    const [ink] = inks;
    const copy = content.replace(/<(?:span|font|strong|b|em|i|u|sup|sub)\b(?:[^"'<>]|"[^"]*"|'[^']*')*>/gi, tag => setEmailInk(tag, ink));
    return setEmailInk(opening, ink) + copy + closing;
  });
}

// An inherited WebKit fill otherwise paints over the editor's nested span color.
function protectInlineColors(html: string): string {
  if (!/<span\b/i.test(html)) return html;
  const fills: (string | null)[] = [];
  let output = "", offset = 0;
  const parser = new Parser({
    onopentag(name, attrs) {
      const style = attrs.style || "";
      const ownFill = normalizeHighlightInk(style.match(/(?:^|;)\s*-webkit-text-fill-color\s*:\s*([^;!]+)/i)?.[1] || "");
      const fill = ownFill ?? fills[fills.length - 1] ?? null;
      const selected = normalizeHighlightInk(attrs["data-email-selection-color"] || "");
      const ink = selected ?? textInk(style);
      if (name === "span" && ink && (selected || fill) && ink !== ownFill) {
        const tag = html.slice(parser.startIndex, parser.endIndex + 1);
        output += html.slice(offset, parser.startIndex) + setEmailInk(tag, ink);
        offset = parser.endIndex + 1;
        fills.push(ink);
      } else {
        fills.push(fill);
      }
    },
    onclosetag() { fills.pop(); },
  });
  parser.end(html);
  return output + html.slice(offset);
}

function protectBlackIsiBullets(html: string): string {
  const bulletCell = /(<td\b[^>]*>)((?:(?:<\/?(?:span|font|b|strong|i|em|u)\b[^>]*>)|\s|&nbsp;)*)(•|&bull;|&#0*8226;|&#x0*2022;)((?:(?:<\/?(?:span|font|b|strong|i|em|u)\b[^>]*>)|\s|&nbsp;)*)(<\/td>)/gi;
  return html.replace(bulletCell, (row, cell, before: string, bullet, after, close) => {
    if (row.includes("orserdu-highlight-ink") || row.includes("email-dark-bullet")) return row;
    const inks = [...(before + cell).matchAll(/(?:^|[;"'])\s*color\s*:\s*([^;!"']+)/gi)];
    if (!inks.length || normalizeHighlightInk(inks[0][1]) !== "#000000") return row;
    return `${cell}${before}<font color="#000000" class="email-dark-bullet" style="color:#000000;-webkit-text-fill-color:#000000;">${bullet}</font>${after}${close}`;
  });
}

function preventPlainPhoneLinks(html: string): string {
  const protectedMarkup = /<!--[\s\S]*?-->|<(a|style|script)\b(?:[^"'<>]|"[^"]*"|'[^']*')*>[\s\S]*?<\/\1\s*>|<[^<>]+>|[^<]+|</gi;
  const phone = /(^|[^\w])((?:\+?1[ .–-]?)?(?:\(\d{3}\)[ .–-]?|\d{3}[ .–-])(?:\d{3}|[A-Z]{3})[ .–-]\d{4}|\d{10})\b/gi;
  return html.replace(protectedMarkup, token => token.startsWith("<") ? token : token
    .replace(phone, (_match, prefix, number: string) => prefix + number.replace(/\d(?=\d)/, "$&&#8203;"))
    .replace(/(\d)-(?=\d)/g, "$1&#8288;-&#8288;"));
}

export function prepareEmailHtml(html: string): string {
  let preparedHtml = ensureOrserduColorStyles(ensureEmailDarkModeStyles(protectBlackIsiBullets(protectEmailLinks(protectInlineColors(html)))));
  const formatDetectionMeta =
    '<meta name="format-detection" content="telephone=no, date=no, address=no, email=no">';
  const existingFormatDetectionMeta =
    /<meta\b(?=[^>]*\bname\s*=\s*(["'])format-detection\1)[^>]*>/i.exec(preparedHtml);

  if (existingFormatDetectionMeta) {
    preparedHtml = preparedHtml.replace(existingFormatDetectionMeta[0], formatDetectionMeta);
  } else if (/<\/head\s*>/i.test(preparedHtml)) {
    preparedHtml = preparedHtml.replace(/<\/head\s*>/i, `${formatDetectionMeta}</head>`);
  }

  return preventPlainPhoneLinks(preparedHtml);
}
