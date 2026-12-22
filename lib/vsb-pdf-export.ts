import { headingParts, type ItalicRange } from './heading-italics';
import { colorParts, type ColorRange } from './variable-colors';
﻿import { variableOptionLabel } from './variable-option-label';
import { getSenderRowSeparator } from "./sender-table-layout";

export interface VsbPdfColumn {
  html: string;
  width: number;
  /** Rendering variant — controls whether mobile responsive CSS is scoped to this column. */
  variant?: 'desktop' | 'mobile';
}

export interface VsbPdfPageSpec {
  html?: string;
  width?: number;
  columns?: VsbPdfColumn[];
  pageWidth?: number;
  gap?: number;
  mode?: 'text' | 'image';
  pageHeight?: number;
}

export async function generateVsbPdfBlob(pages: VsbPdfPageSpec[]): Promise<Blob> {
  if (!pages.length) {
    throw new Error('No pages provided for PDF generation');
  }

  const response = await fetch('/api/generate-pdf', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ pages }),
  });

  if (!response.ok) {
    const errorBody = await response.json().catch(() => null) as { error?: string } | null;
    throw new Error(errorBody?.error || `PDF generation failed (${response.status})`);
  }

  return response.blob();
}

export async function exportVsbPdf(pages: VsbPdfPageSpec[], fileName: string): Promise<void> {
  const blob = await generateVsbPdfBlob(pages);
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName.toLowerCase().endsWith('.pdf') ? fileName : `${fileName}.pdf`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function buildVariableCopyHtml(data: any, emailName: string, headingColor?: string, projectTitleColor?: string, fontColor?: string, titleItalics?: ItalicRange[]): string {
  const customInk = fontColor && /^#[0-9a-f]{6}$/i.test(fontColor) ? fontColor : undefined;
  const ink = customInk || '#111827';
  const accent = headingColor || '#FF66CC';
  const titleColor = projectTitleColor || '#006937';

  // Returns true only for values that are real image URLs/data-URIs.
  // Scoped to http(s) URLs and data:image/ URIs — never matches plain text.
  const isImageValue = (v: unknown): v is string => {
    if (typeof v !== 'string') return false;
    const t = v.trim();
    // Accept absolute URLs, data URIs, and root-relative paths (/path).
    // Root-relative paths are rewritten to absolute by rewriteRelativeUrls() in the PDF pipeline.
    return t.startsWith('data:image/') || /^https?:\/\/.+/i.test(t) || t.startsWith('/');
  };

  // Escape a string for safe use inside an HTML attribute value.
  const escAttr = (s: string) =>
    s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/'/g, '&#39;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  const headingHtml = (text: string, ranges?: ItalicRange[]) =>
    headingParts(text || '', ranges).map(part => part.italic
      ? `<i style="font-style:italic">${escAttr(part.text)}</i>`
      : escAttr(part.text)).join('');

  const copyHtml = (text: string, ranges?: ColorRange[]) =>
    colorParts(text, ranges).map(part => part.color
      ? `<span style="color:${part.color}">${escAttr(part.text)}</span>`
      : escAttr(part.text)).join('');

  const renderNormalSection = (section: any) => {
    const listLabel = section.listText ?? 'Option';
    const options   = Array.isArray(section.options) ? section.options : [];
    // Only "[Variable Header Image]" sections render images.
    // All other normal sections print values as plain text — unchanged.
    const isImageSection = typeof section.heading === 'string' &&
      section.heading.toLowerCase().includes('header image');

    // ── Image section: vertical stack, one row per option ───────────────────
    // Each row: label on the left (fixed 55px), image immediately to its right.
    // Rows are stacked vertically with 12px gap between them.
    // Options with no real image URL are skipped entirely — no "No image" placeholder
    // that creates unwanted whitespace.
    if (isImageSection) {
      const validOptions = options.filter((opt: any) =>
        typeof opt === 'string' && isImageValue(opt)
      );

      // If no valid image options, still render the heading so the section is visible
      if (validOptions.length === 0) {
        return `
        <div style="box-sizing:border-box;width:100%;padding:0;margin:0 0 16px;">
          <div style="font-size:12px;font-weight:bold;margin-bottom:8px;color:${accent};">${headingHtml(section.heading, section.headingItalics)}</div>
          <div style="font-size:12px;color:#9ca3af;font-style:italic;">No images uploaded yet.</div>
        </div>`;
      }

      const items = validOptions.map((opt: any, i: number) => {
        const safeSrc = escAttr(opt.trim());
        const safeAlt = escAttr(variableOptionLabel(listLabel, i));
        // Single image — show without label, just the image
        if (validOptions.length === 1) {
          return `<div style="box-sizing:border-box;width:100%;"><img src="${safeSrc}" alt="${safeAlt}" style="display:block;width:auto;max-width:100%;max-height:150px;height:auto;object-fit:contain;" onerror="this.style.display='none';"/></div>`;
        }
        // Multiple images — show "Option N:" label
        return `<div class="pdf-variable-header-image-option" style="display:flex;flex-direction:row;align-items:center;width:100%;gap:10px;box-sizing:border-box;"><span class="pdf-variable-header-image-label" style="flex:0 0 55px;width:55px;font-size:10px;font-weight:bold;color:${ink};overflow-wrap:anywhere;text-align:left;">${safeAlt}:</span><img class="pdf-variable-header-image" src="${safeSrc}" alt="${safeAlt}" style="display:block;width:auto;max-width:calc(100% - 65px);max-height:150px;height:auto;object-fit:contain;" onerror="this.style.display='none';"/></div>`;
      }).join('');

      return `
      <div style="box-sizing:border-box;width:100%;padding:0;margin:0 0 16px;">
        <div style="font-size:12px;font-weight:bold;margin-bottom:8px;color:${accent};">${headingHtml(section.heading, section.headingItalics)}</div>
        <div class="pdf-variable-header-images" style="display:flex;flex-direction:column;width:100%;gap:12px;box-sizing:border-box;">${items}</div>
      </div>`;
    }

    // ── Normal text section ───────────────────────────────────────────────────
    // Special case: single-option preheader — show as "Preheader: text" with no heading
    const isPreheaderSection = typeof section.heading === 'string' &&
      section.heading.trim().toLowerCase().includes('preheader');
    if (isPreheaderSection && options.length === 1 && !section.headingItalics?.length) {
      const rawValue = typeof options[0] === 'string' ? options[0] : JSON.stringify(options[0]);
      return `
      <div style="box-sizing:border-box;width:100%;padding:0;margin:0 0 16px;">
        <div style="font-size:12px;color:${ink};line-height:14px;box-sizing:border-box;">
          <span style="font-weight:bold;margin-right:4px;">Preheader:</span>${copyHtml(rawValue, section.textColors?.[0])}
        </div>
      </div>`;
    }

    return `
      <div style="box-sizing:border-box;width:100%;padding:0;margin:0 0 16px;">
        ${section.structure !== 'third-party-placeholder'
          ? `<div style="font-size:12px;font-weight:bold;margin-bottom:4px;color:${accent};">${headingHtml(section.heading, section.headingItalics)}</div>`
          : ''}
        ${options.map((opt: any, index: number) => ({ opt, index })).filter(({ opt }: any) => typeof opt !== 'string' || opt.trim() !== '').map(({ opt, index }: any, i: number) => {
          const rawValue = copyHtml(typeof opt === 'string' ? opt : JSON.stringify(opt, null, 2), section.textColors?.[index]);
          const nonEmptyOptions = options.filter((o: any) => typeof o !== 'string' || o.trim() !== '');
          if (nonEmptyOptions.length >= 2) {
            return `<div style="font-size:12px;color:${ink};line-height:1.4;margin-bottom:3px;box-sizing:border-box;"><span style="font-weight:bold;margin-right:6px;">${escAttr(variableOptionLabel(listLabel, i))}:</span>${rawValue}</div>`;
          }
          return `<div style="font-size:12px;color:${ink};line-height:1.4;margin-bottom:3px;box-sizing:border-box;">${rawValue}</div>`;
        }).join('')}
      </div>`;
  };

  const renderTableSection = (section: any) => {
    const rows = Array.isArray(section.options) ? section.options : [];
    return `
    <div style="width:100%;box-sizing:border-box;margin:0 0 16px;">
      <div style="font-size:12px;font-weight:bold;margin:0 0 12px;color:${accent};">${headingHtml(section.heading, section.headingItalics)}</div>
      <table class="pdf-friendly-from-table" style="color:${ink};width:100%;table-layout:fixed;border-collapse:collapse;border:1px solid #d1d5db;box-sizing:border-box;">
        <colgroup><col style="width:50%;"><col style="width:50%;"></colgroup>
        <thead>
          <tr>
            <th style="background:#f9fafb;border:1px solid #d1d5db;padding:6px;font-size:12.5px;line-height:1.4;font-weight:bold;color:#FF66CC;text-align:center;vertical-align:middle;width:50%;">Friendly From Name</th>
            <th style="background:#f9fafb;border:1px solid #d1d5db;padding:6px;font-size:12.5px;line-height:1.4;font-weight:bold;color:#FF66CC;text-align:center;vertical-align:middle;width:50%;">From email address</th>
          </tr>
        </thead>
        <tbody>
          ${rows.map((row: any, rowIndex: number) => {
            const separator = getSenderRowSeparator(rowIndex, rows.length);
            const borderBottom = separator === 'normal' ? 'border-bottom:1px solid #d1d5db;' : 'border-bottom:0;';
            const borderTop = rowIndex > 0 && getSenderRowSeparator(rowIndex - 1, rows.length) === 'double'
              ? 'border-top:0;'
              : '';
            return `
            <tr>
              <td class="pdf-friendly-from-table__names" style="border:1px solid #d1d5db;${borderTop}${borderBottom}padding:6px 6px 6px 8px;vertical-align:top;font-size:12px;text-align:left;">
                ${(row.friendlyNames || []).map((name: string, j: number) => `
                  <div style="margin-bottom:3px;">
                    <span style="font-weight:bold;margin-right:4px;">${j + 1}.</span>${copyHtml(name, row.textColors?.[j])}
                  </div>
                `).join('')}
              </td>
              <td class="pdf-friendly-from-table__email" style="border:1px solid #d1d5db;${borderTop}${borderBottom}padding:6px 6px 6px 25px;font-size:12px;text-align:left;vertical-align:middle;">${copyHtml(row.fromEmail, row.textColors?.email)}</td>
            </tr>
            ${separator === 'double' ? '<tr><td style="width:50%;height:17px;box-sizing:border-box;padding:0;border:1px solid #d1d5db;"></td><td style="width:50%;height:17px;box-sizing:border-box;padding:0;border:1px solid #d1d5db;"></td></tr>' : ''}
          `;
          }).join('')}
        </tbody>
      </table>
    </div>
  `;
  };

  const renderThirdPartySection = (section: any) => {
    if (!Array.isArray(section.options) || !section.options.length) return '';
    return `
      <div style="width:100%;box-sizing:border-box;display:flex;flex-direction:column;gap:4px;margin-bottom:12px;">
        ${section.headingItalics?.length ? `<div style="font-size:12px;font-weight:bold;color:${accent};">${headingHtml(section.heading, section.headingItalics)}</div>` : ''}
        ${section.options.map((option: string, index: number) => `
          <div style="display:flex;align-items:center;gap:8px;color:${customInk || '#FF66CC'};font-weight:bold;">
            <span>[</span>
            <span>${copyHtml(option, section.textColors?.[index])}</span>
            <span>]</span>
          </div>
        `).join('')}
      </div>
    `;
  };

  return `
    <div style="box-sizing:border-box;width:100%;max-width:100%;padding:32px;margin:0 auto;background:#fff;font-family:Arial, Helvetica, sans-serif;">
      <div style="font-size:13px;color:${titleColor};font-weight:bold;margin:0 0 16px;">${headingHtml(emailName, titleItalics)}</div>
      <div style="font-size:12px;font-weight:bold;margin:0 0 18px;color:${accent};">Variable Copy</div>
      ${(data || []).map((section: any) => {
        if (section.structure === 'table') return renderTableSection(section);
        if (section.structure === 'third-party-placeholder') return renderThirdPartySection(section);
        return renderNormalSection(section);
      }).join('')}
    </div>
  `;
}

export function buildAltNameHtml(data: any, emailName?: string): string {
  const images = Array.isArray(data) ? data : (data && Array.isArray(data.images) ? data.images : []);
  const headingColor = (!Array.isArray(data) && data?.headingColor) ? data.headingColor : '#006836';

  return `
    <div style="box-sizing:border-box;width:100%;max-width:100%;padding:32px;margin:0 auto;background:#fff;font-family:Arial, Helvetica, sans-serif;">
      <div style="font-size:18px;font-weight:bold;text-align:center;color:${headingColor};margin:0 0 12px;">ALT-Text for HTML version</div>
      <table style="width:100%;border-collapse:collapse;border:1px solid #d1d5db;box-sizing:border-box;">
        <tbody>
          ${images.length === 0
            ? '<tr><td colspan="2" style="border:1px solid #d1d5db;padding:32px;text-align:center;color:#9ca3af;font-style:italic;font-size:12px;">No images selected for alt text.</td></tr>'
            : images.map((img: any) => `
              <tr>
                <td style="border:1px solid #d1d5db;padding:12px;width:50%;vertical-align:middle;">
                  <div style="display:flex;justify-content:center;align-items:center;">
                    ${img.name
                      ? `<img src="${img.name}" style="max-height:120px;max-width:100%;object-fit:contain;display:block;" />`
                      : '<div style="width:80px;height:80px;background:#f9fafb;border:1px dashed #d1d5db;display:flex;align-items:center;justify-content:center;color:#d1d5db;font-size:10px;">No Image</div>'}
                  </div>
                </td>
                <td style="border:1px solid #d1d5db;padding:16px;width:50%;vertical-align:middle;">
                  <div style="font-size:13px;color:#111827;line-height:1.4;min-height:60px;display:flex;align-items:center;">
                    ${img.value || '<span style="color:#d1d5db;font-style:italic;">No description provided</span>'}
                  </div>
                </td>
              </tr>
            `).join('')}
        </tbody>
      </table>
    </div>
  `;
}
