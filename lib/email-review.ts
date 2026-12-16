import { DomUtils, Parser, parseDocument } from "htmlparser2";
import { hasUnsafeHtml } from "./verify-html";

export const DEFAULT_REVIEW_MODEL = "qwen2.5:3b";
export const COPY_REVIEW_LIMIT = 12000;

export interface CopyReviewOption {
  name: string;
  text: string;
}

export function batchCopyReview(options: CopyReviewOption[]): CopyReviewOption[][] {
  const batches: CopyReviewOption[][] = [];
  let batch: CopyReviewOption[] = [];
  let remaining = COPY_REVIEW_LIMIT;
  for (const option of options) {
    let text = option.text;
    while (text.length > remaining) {
      if (batch.length) {
        batches.push(batch);
        batch = [];
        remaining = COPY_REVIEW_LIMIT;
        continue;
      }
      const boundary = Math.max(text.lastIndexOf("\n", COPY_REVIEW_LIMIT), text.lastIndexOf(" ", COPY_REVIEW_LIMIT));
      const end = boundary > 0 ? boundary : COPY_REVIEW_LIMIT;
      batches.push([{ name: option.name, text: text.slice(0, end) }]);
      text = text.slice(end).trimStart();
    }
    batch.push({ name: option.name, text });
    remaining -= text.length;
  }
  if (batch.length) batches.push(batch);
  return batches;
}

export interface GrammarFinding {
  option: string;
  quote: string;
  issue: string;
  correction: string;
}

export interface ReviewFinding {
  message: string;
  line?: number;
  imageOffset?: number;
  imageSrc?: string;
}

const openingTag = /<(?:[^"'<>]|"[^"]*"|'[^']*')*>/y;

// Retain offsets while exposing Outlook-only images and links to the parser.
export function reviewMarkup(html: string): string {
  const mask = (text: string) => text.replace(/[^\r\n]/g, " ");
  return html.replace(/(<!--\[if[^\]]*\]>)([\s\S]*?)(<!\[endif\]-->)/gi, (whole, start, content, end) =>
    content.startsWith("<!-->") ? whole : mask(start) + content + mask(end),
  );
}

function validHref(href: string, targets: Set<string>): boolean {
  if (!href || /[\u0000-\u0020\u007f]/.test(href) || /%(?![\da-f]{2})/i.test(href)) return false;
  if (href.startsWith("#")) {
    try { return href.length > 1 && targets.has(decodeURIComponent(href.slice(1))); }
    catch { return false; }
  }
  if (/^mailto:/i.test(href)) return /^[^@?\s]+@[^@?\s]+(?:\?.*)?$/i.test(href.slice(7));
  if (/^tel:/i.test(href)) return /^\+?[\d().-]+(?:;[\w-]+=[\w+.-]+)*$/.test(href.slice(4)) && /\d/.test(href.slice(4).split(";")[0]);
  if (!/^https?:\/\/[^/\\]/i.test(href) || href.includes("\\")) return false;
  try { return Boolean(new URL(href).hostname); }
  catch { return false; }
}

export function inspectEmailHtml(html: string): { findings: ReviewFinding[]; copy: string } {
  const markup = reviewMarkup(html);
  const doc = parseDocument(markup, { withStartIndices: true });
  const elements = DomUtils.findAll(() => true, doc.children);
  const findings: ReviewFinding[] = [];
  if (!elements.length) findings.push({ message: "Add valid HTML content before exporting." });
  const targets = new Set(elements.flatMap(node => [node.attribs.id, node.name === "a" ? node.attribs.name : undefined]).filter((id): id is string => !!id));
  const lineAt = (offset: number) => html.slice(0, offset).split("\n").length;

  if (hasUnsafeHtml(html) || elements.some(({ attribs, name }) =>
    (name === "meta" && attribs["http-equiv"]?.trim().toLowerCase() === "refresh") ||
    Object.entries(attribs).some(([key, value]) =>
      /^on|^srcdoc$/i.test(key) || (/^(?:href|src|action|formaction|xlink:href)$/i.test(key) &&
        /^(?:(?:javascript|vbscript):|data:text\/html(?:[;,]|$))/i.test(value.replace(/[\u0000-\u0020]/g, ""))),
    ),
  )) findings.push({ message: "Remove unsafe HTML such as scripts, event handlers, redirects, or unsafe URLs." });

  const layoutTags = new Set(["table", "tr", "td", "th"]);
  const structure = new Parser({
    onclosetag(name, implied) {
      if (implied && ["table", "div", "span", "a", "ul", "ol"].includes(name)) {
        findings.push({ message: `Close the open <${name}> tag in the HTML.`, line: lineAt(structure.startIndex) });
      }
    },
  });
  structure.end(markup);
  for (const node of elements) {
    const offset = node.startIndex ?? 0;
    const line = lineAt(offset);
    const parentName = node.parent && "name" in node.parent ? node.parent.name : "";
    if (layoutTags.has(node.name) && (
      (node.name === "tr" && !["table", "tbody", "thead", "tfoot"].includes(parentName)) ||
      (["td", "th"].includes(node.name) && parentName !== "tr")
    )) findings.push({ message: `Fix the placement of <${node.name}> in the table layout.`, line });

    if (node.name === "img") {
      const { alt, src } = node.attribs;
      const decorative = node.attribs["data-email-decorative"] === "true" && alt === "";
      if (!decorative && (!alt?.trim() || /^(?:image|header image|placeholder(?: image)?|logo|photo|picture|banner(?: image)?|icon|divider image|cta image|linked image)[.! ]*$/i.test(alt.trim()))) {
        findings.push({ message: "Add descriptive alt text or confirm this image is decorative.", line, imageOffset: offset, imageSrc: src });
      }
      if (!src?.trim()) findings.push({ message: "Set the image source.", line });
    }

    if (node.name === "a") {
      const href = node.attribs.href?.trim() ?? "";
      if (!validHref(href, targets)) {
        const label = DomUtils.textContent(node).trim() || DomUtils.findOne(child => child.name === "img", node.children)?.attribs.alt || "Unlabeled link";
        findings.push({ message: `Correct the destination for “${label}” (${href || "empty URL"}).`, line });
      }
    }
  }

  const lines: string[] = [];
  const breakTags = new Set(["br", "p", "div", "li", "td", "th", "tr", "h1", "h2", "h3", "h4", "h5", "h6"]);
  function readCopy(nodes: typeof doc.children) {
    for (const node of nodes) {
      if (node.type === "text") lines.push(node.data);
      if (!("name" in node) || !("attribs" in node)) continue;
      const { name, attribs } = node;
      if (["head", "style", "script", "template", "noscript", "pre", "code", "svg"].includes(name) ||
        "hidden" in attribs || attribs["aria-hidden"] === "true" ||
        (/display\s*:\s*none|visibility\s*:\s*hidden/i.test(attribs.style ?? "") &&
          !/\b(?:mbl-show-\w+|mbDisp|mobile)\b/.test(attribs.class ?? ""))) continue;
      if (breakTags.has(name)) lines.push("\n");
      readCopy(node.children);
      if (breakTags.has(name)) lines.push("\n");
    }
  }
  readCopy(doc.children);
  const copy = [...new Set(lines.join("").replace(/(?:https?:\/\/|www\.)[^\s<>]+|[\w.+-]+@[\w.-]+\.[a-z]{2,}/gi, "")
    .split("\n").map(line => line.replace(/\s+/g, " ").trim()).filter(Boolean))].join("\n");
  return { findings, copy };
}

export function markDecorativeImage(html: string, offset: number): string {
  openingTag.lastIndex = offset;
  const tag = openingTag.exec(html)?.[0];
  if (!tag || !/^<img\b/i.test(tag)) throw new Error("Review this image again before confirming it.");
  const replacement = tag.replace(/("[^"]*"|'[^']*')|\s+(?:alt|data-email-decorative)(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?(?=\s|\/?>)/gi,
    (match, quoted) => quoted ? match : "");
  return html.slice(0, offset) + replacement.replace(/\s*(\/?>)$/, ' alt="" data-email-decorative="true"$1') + html.slice(offset + tag.length);
}
