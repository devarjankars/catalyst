export const DEFAULT_REVIEW_MODEL = "qwen2.5:3b";
export const COPY_REVIEW_LIMIT = 12000;

export interface CopyReviewOption {
  name: string;
  text: string;
}

export function reviewEmailHtml(html: string): { findings: string[]; copy: string } {
  const doc = new DOMParser().parseFromString(html, "text/html");
  doc.body.querySelectorAll("script, style, template, noscript").forEach(node => node.remove());
  const findings = new Set<string>();
  for (const link of doc.body.querySelectorAll("a")) {
    const href = link.getAttribute("href")?.trim() ?? "";
    const label = link.textContent?.trim() || link.querySelector("img")?.alt || "Unlabeled link";
    if (!href || href === "#") findings.add(`Set or verify the destination for “${label}”.`);
    if (/^javascript:/i.test(href)) findings.add(`Replace the unsupported destination for “${label}”.`);
  }
  if (doc.body.querySelector('img:not([alt])')) findings.add("Add alt attributes to images so their purpose can be conveyed when images are blocked.");
  if (doc.body.querySelector('img:not([src]), img[src=""]')) findings.add("Add a source to each image.");
  const copy = [...new Set(doc.body.textContent?.split(/\n/).map(line => line.replace(/\s+/g, " ").trim()).filter(Boolean))].join("\n");
  if (/lorem ipsum|add your (?:orserdu |elzonris )?email content here|click to edit/i.test(copy)) {
    findings.add("Replace the sample or placeholder copy before sending.");
  }
  if (!copy && !doc.body.querySelector('img[src]')) findings.add("Add content to this email.");
  return { findings: [...findings], copy };
}
