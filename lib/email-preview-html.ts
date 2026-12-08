import type { EmailComponent } from "@/types/email-builder";
import { generateEmailHTML } from "./email-generator";
import { prepareEmailHtml } from "./email-dark-mode";

const MOBILE_CSS = `
  .deskDisp { display: none !important; }
  .mbDisp   { display: table !important; }
  .geron-footer-table,
  .geron-footer-table td,
  .geron-footer-table table { background-color: #173782 !important; }
  .geron-footer-table { width: 100% !important; }
  .geron-footer-table td.deskDisp { display: none !important; }
  .geron-footer-table td.mbDisp { display: table-cell !important; }
  .desk-show-table { display: none !important; }
  .desk-show-cell  { display: none !important; }
  .desk-show-tr    { display: none !important; }
  .mbl-show-table  { display: table !important; }
  .mbl-show-cell   { display: table-cell !important; }
  .mbl-show-tr     { display: table-row !important; }
  .stack-column    { display: block !important; width: 100% !important; padding-left: 0 !important; padding-right: 0 !important; border-right: none !important; }
`;

export function buildEmailPreviewHtml(
  components: EmailComponent[],
  preheaderText: string | undefined,
  dark: boolean,
  mobile = false,
  sourceHtml?: string,
): string {
  const base = prepareEmailHtml(sourceHtml || generateEmailHTML(components, preheaderText))
    .replace(/<style\b[^>]*>[\s\S]*?<\/style\s*>/gi, (style) =>
      style.replace(/\(\s*prefers-color-scheme\s*:\s*(dark|light)\s*\)/gi, (_query, scheme: string) =>
        (scheme.toLowerCase() === "dark") === dark ? "(width >= 0px)" : "(width < 0px)",
      ),
    );
  // Inject a <base href> so relative /public-folder image paths resolve
  // correctly inside the sandboxed preview iframe.
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const baseTag = origin ? `<base href="${origin}/">` : '';
  let result = base.replace('<head>', `<head>${baseTag}`);
  if (mobile) result = result.replace("</head>", `<style>${MOBILE_CSS}</style></head>`);
  return result;
}
