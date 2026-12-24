"use client"

export const dynamic = 'force-dynamic'

import React, { useEffect, useRef, useState } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { useVSBStore, VSBData } from '@/store/vsb-store';
import { useEmailBuilderStore } from '@/store/email-builder-store';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { ArrowLeft, Plus, Loader2, Download, Eye, Copy, Trash2, Undo2, Redo2 } from 'lucide-react';
import VariableCopySection from '@/components/vsb-sections/VariableCopySection';
import DesktopViewSection from '@/components/vsb-sections/DesktopViewSection';
import MobileViewSection from '@/components/vsb-sections/MobileViewSection';
import AltNamePageSection from '@/components/vsb-sections/AltNamePageSection';
import PreviewSection from '@/components/vsb-sections/PreviewSection';
import CombinedVSBView, { VSBPageWrapper } from '@/components/vsb-sections/CombinedVSBView';
import HeaderDetailsEditor from '@/components/vsb-sections/HeaderDetailsEditor';
import { Checkbox } from "@/components/ui/checkbox"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { generateEmailHTML } from '@/lib/email-generator';
import { generateVsbPdfBlob, buildVariableCopyHtml, buildAltNameHtml, type VsbPdfPageSpec } from '@/lib/vsb-pdf-export';
import { getVaribleCopyTemplate } from '@/types/variableSectionTemplate';
import { toast } from 'sonner';

type SectionType = 'Variable Copy' | 'Desktop view' | 'Mobile view' | 'alt name page' | 'Combined Preview';

export default function VSBPage() {
  const router = useRouter();
  const params = useParams();
  const templateId = params.templateId as string;
  const { vsbs, currentVsb, fetchVSBs, createVSB, updateVSB, deleteVSB, duplicateVSB, setCurrentVsb, loading, error, hasUnsavedChanges, saveVSB } = useVSBStore();
  const { currentTemplate, loadTemplateImages } = useEmailBuilderStore();

  const storeOpt2 = useEmailBuilderStore(s => s.option2Components);
  const storeOpt3 = useEmailBuilderStore(s => s.option3Components);

  const [activeSection, setActiveSection] = useState<SectionType>('Variable Copy');
  const [showExitDialog, setShowExitDialog] = useState(false);
  const [isConnectingToMRL, setIsConnectingToMRL] = useState(false)
  const [mlrDialogOpen, setMlrDialogOpen] = useState(false);
  const [mlrDialogStep, setMlrDialogStep] = useState<'idle' | 'downloading' | 'connecting' | 'redirecting' | 'success' | 'error'>('idle');
  const [mlrDialogMessage, setMlrDialogMessage] = useState('Preparing the MLR connection...');

  // Download dialog state
  const [downloadDialogOpen, setDownloadDialogOpen] = useState(false);
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);
  const [pdfProgress, setPdfProgress]   = useState(0);
  const [pdfStage,    setPdfStage]      = useState('');
  const [selectedPages, setSelectedPages] = useState({
    variableCopy: true,
    desktopView:  true,
    mobileView:   true,
    altNamePage:  true,
  });

  const generatePDFBlob = async (options?: {
    variableCopy: boolean;
    desktopView:  boolean;
    mobileView:   boolean;
    altNamePage:  boolean;
  }) => {
    if (!currentVsb) throw new Error('No VSB selected');

    const emailName  = currentTemplate?.name || 'Template';
    const includeVC  = options ? options.variableCopy : true;
    const includeDV  = options ? options.desktopView  : true;
    const includeMV  = options ? options.mobileView   : true;
    const includeANP = options ? options.altNamePage  : true;

    const pages: VsbPdfPageSpec[] = [];

    if (includeVC) {
      pages.push({
        html: buildVariableCopyHtml(currentVsb.variableCopy, currentVsb.variableCopyTitle?.trim() ? currentVsb.variableCopyTitle : emailName, currentVsb.variableCopyHeadingColor, currentVsb.projectTitleColor, currentVsb.variableCopyFontColor, currentVsb.variableCopyTitleItalics),
        width: 600,
        // Use the browser layout so spacing matches the Combined View exactly.
        mode: 'image',
      });
    }

    const isThreeMode = currentTemplate?.optionMode === 'three';
    const isTwoMode   = currentTemplate?.optionMode === 'two';
    const headerDetails = currentVsb?.headerDetails || [];

    // Link-footer types — the ones that carry the 5-link row.
    const LINK_FOOTER_TYPES = new Set([
      'email-footer', 'footer-with-Preferences', 'footer-links',
      'footer-links(3)', 'footer-link-2', 'footer-link-3', 'footer-link',
    ]);
    const opt1Components  = currentTemplate?.components || [];
    const opt1LinkFooters = opt1Components.filter((c: any) => LINK_FOOTER_TYPES.has(c.type));

    const ensureFooters = (comps: any[]): any[] => {
      if (!opt1LinkFooters.length) return comps;
      const withoutLinkFooter = comps.filter((c: any) => !LINK_FOOTER_TYPES.has(c.type));
      const cloned = opt1LinkFooters.map((c: any) => ({
        ...c,
        displayType: 'all',
        id: `${c.id}-pdf-${Math.random().toString(36).slice(2, 8)}`,
      }));
      return [...withoutLinkFooter, ...cloned];
    };

    const live2 = storeOpt2.length > 0 ? storeOpt2 : (currentTemplate?.option2Components || []);
    const live3 = storeOpt3.length > 0 ? storeOpt3 : (currentTemplate?.option3Components || []);

    const optArray = isThreeMode
      ? [
            { components: ensureFooters(opt1Components) },
            { components: ensureFooters(live2) },
            { components: ensureFooters(live3) },
        ]
      : isTwoMode
      ? [
            { components: ensureFooters(opt1Components) },
            { components: ensureFooters(live2) },
        ]
        : [{ components: ensureFooters(opt1Components) }];

    // ── Header block ──────────────────────────────────────────────────────────
    // mobile switches class names to the pdf-mobile-email-meta BEM tree.
    const makeHeaderHtml = (label: string, mobile = false, showTitle = true) => {
      const baseClass    = mobile ? 'pdf-mobile-email-meta'          : 'pdf-email-meta';
      const titleClass   = mobile ? 'pdf-mobile-email-meta__title'   : 'pdf-email-meta__title';
      const divClass     = mobile ? 'pdf-mobile-email-meta__divider' : 'pdf-email-meta__divider';
      const detailsClass = mobile ? 'pdf-mobile-email-meta__details' : 'pdf-email-meta__details';
      const rowClass     = mobile ? 'pdf-mobile-email-meta__row'     : 'pdf-email-meta__row';

      const titleStyle = `display:table;width:fit-content;margin-top:18px;margin-right:0;margin-bottom:18px;margin-left:20px;border:1px solid #000;padding:5px 10px;font-family:Arial,Helvetica,sans-serif;font-size:13px;color:black;font-weight:bold;text-align:left;${showTitle ? "" : "visibility:hidden;"}`;

      return `
      <div class="${baseClass}" style="width:100%;box-sizing:border-box;background-color:#fff;text-align:left;">
        <div class="${titleClass}" style="${titleStyle}">
          ${label}
        </div>
        <div class="${divClass}" style="border-top:1px solid #000;padding-bottom:10px;">
          <div class="${detailsClass}" style="display:table;width:calc(100% - 40px);box-sizing:border-box;margin:0 20px;padding-top:20px;font-family:Arial,sans-serif;font-size:11px;line-height:1.5;text-align:left;">
            ${headerDetails.map(detail => `
              <div class="${rowClass}" style="margin-bottom:2px;text-align:left;white-space:normal;line-height:${detail.name.toLowerCase() === 'preheader' ? '13px' : 'inherit'};">
                <span style="font-weight:${(detail.nameBold ?? true) ? 'bold' : 'normal'};color:${detail.nameColor || 'black'};">${detail.name}: </span><span style="font-weight:${(detail.valueBold ?? (detail.name.toLowerCase() !== 'preheader')) ? 'bold' : 'normal'};color:${detail.valueColor || ((detail.value.includes('[') || detail.value.includes(']')) ? '#FF66CC' : 'black')};">${detail.value}</span>
              </div>
            `).join('')}
          </div>
        </div>
      </div>`;
    };

    // Inject header immediately after <body ...> — always present in every
    // generated email, unlike the specific table selector which can be absent.
    const injectHeader = (rawHtml: string, headerHtml: string) => {
      const bodyTagMatch = rawHtml.match(/<body[^>]*>/i);
      if (bodyTagMatch) {
        const idx = rawHtml.indexOf(bodyTagMatch[0]) + bodyTagMatch[0].length;
        return rawHtml.slice(0, idx) + headerHtml + rawHtml.slice(idx);
      }
      return headerHtml + rawHtml;
    };

    const normalizeEmailHtml = (raw: string, width: number) => raw.replace(
      /<body([^>]*)>/i,
      (_match, attributes: string) => {
        const existingStyle = attributes.match(/\sstyle\s*=\s*(["'])([\s\S]*?)\1/i)?.[2] || '';
        const attributesWithoutStyle = attributes.replace(/\sstyle\s*=\s*(["'])([\s\S]*?)\1/i, '');
        const mergedStyle = `${existingStyle};margin:0;padding:0;width:${width}px;`;
        return `<body${attributesWithoutStyle} style="${mergedStyle}">`;
      },
    );

    const desktopHtmls = optArray.map((opt, optionIndex) => {
      const raw = generateEmailHTML(opt.components, currentTemplate?.preheaderText || '', 'desktop');
      const normalized = normalizeEmailHtml(raw, 600);
      return injectHeader(normalized, makeHeaderHtml('Desktop View', false, optionIndex === 0));
    });

    const mobileHtmls = optArray.map((opt, optionIndex) => {
      const raw = generateEmailHTML(opt.components, currentTemplate?.preheaderText || '', 'mobile');
      // Write each option's raw HTML for debugging
      if (typeof window === 'undefined') {
        try {
          const fs = require('fs');
          const path = process.platform === 'win32'
            ? `C:\\Users\\Public\\mobile-opt${optionIndex+1}.html`
            : `/tmp/mobile-opt${optionIndex+1}.html`;
          fs.writeFileSync(path, raw);
          console.log(`[PDF] wrote ${path}`);
        } catch(e) {}
      }
      const normalized = normalizeEmailHtml(raw, 375);

      // ── Force mobile media-query rules unconditionally ──────────────────────
      // When three mobile columns are rendered side-by-side, the Playwright
      // viewport is ~1205px wide. The @media (max-width:480px) in the email
      // <head> never fires, so mobile-only components stay hidden and
      // desktop-only components stay visible — wrong images, wrong layout.
      //
      // Fix: inject a <style> block that applies the same show/hide rules as
      // the media query, but without the media query condition. Each column
      // gets its own <style> so it renders as if it were in a 375px viewport.
      const mobileOverrideStyle = `<style>
        .mbl-show-table { display: table !important; }
        .mbl-show-tr    { display: table-row !important; }
        .mbl-show-cell  { display: table-cell !important; }
        .desk-show-table { display: none !important; }
        .desk-show-tr    { display: none !important; }
        .desk-show-cell  { display: none !important; }
        .mobile  { display: inline-block !important; }
        .desktop { display: none !important; }
        .deskDisp { display: none !important; }
        .mbDisp   { display: table !important; }
        .geron-footer-table,
        .geron-footer-table td,
        .geron-footer-table table { background-color: #173782 !important; }
        .geron-footer-table { width: 100% !important; }
        .geron-footer-table td.deskDisp { display: none !important; }
        .geron-footer-table td.mbDisp { display: table-cell !important; }
      </style>`;

      // Inject the override into <head> so it has higher specificity than the
      // original stylesheet but is still overridable by inline styles.
      const withMobileStyles = normalized.replace(
        /<\/head>/i,
        `${mobileOverrideStyle}</head>`,
      );

      // Mobile headings use the same generic label for every option.
      return injectHeader(withMobileStyles, makeHeaderHtml('Mobile View', true, optionIndex === 0));
    });

    if (includeDV) {
      if (isThreeMode) {
        // Three options side-by-side on one landscape page.
        // pageWidth = 3 × 600 + 2 × 24 (gap) + 2 × 24 (outer pad) = 1896px
        const COL_W   = 600;
        const GAP     = 24;
        const PADDING = 24;
        pages.push({
          columns: desktopHtmls.map((html) => ({ html, width: COL_W, variant: 'desktop' as const })),
          gap:       GAP,
          pageWidth: COL_W * 3 + GAP * 2 + PADDING * 2,
        });
      } else if (isTwoMode) {
        // Two options side-by-side on one landscape page.
        // pageWidth = 2 × 600 + 1 × 24 (gap) + 2 × 24 (outer pad) = 1272px
        const COL_W   = 600;
        const GAP     = 24;
        const PADDING = 24;
        pages.push({
          columns: desktopHtmls.map((html) => ({ html, width: COL_W, variant: 'desktop' as const })),
          gap:       GAP,
          pageWidth: COL_W * 2 + GAP * 1 + PADDING * 2,
        });
      } else {
        pages.push({ html: desktopHtmls[0], width: 600 });
      }
    }

    if (includeMV) {
      if (isThreeMode) {
        // Three mobile options side-by-side on one landscape page.
        // pageWidth = 3 × 375 + 2 × 16 (gap) + 2 × 20 (outer pad) = 1205px
        const MOB_W   = 375;
        const GAP     = 16;
        const PADDING = 20;
        pages.push({
          columns: mobileHtmls.map((html) => ({ html, width: MOB_W, variant: 'mobile' as const })),
          gap:       GAP,
          pageWidth: MOB_W * 3 + GAP * 2 + PADDING * 2,
        });
      } else if (isTwoMode) {
        // Two mobile options side-by-side on one landscape page.
        // pageWidth = 2 × 375 + 1 × 16 (gap) + 2 × 20 (outer pad) = 806px
        const MOB_W   = 375;
        const GAP     = 16;
        const PADDING = 20;
        pages.push({
          columns: mobileHtmls.map((html) => ({ html, width: MOB_W, variant: 'mobile' as const })),
          gap:       GAP,
          pageWidth: MOB_W * 2 + GAP * 1 + PADDING * 2,
        });
      } else {
        // Single mobile option — centered on its own page.
        pages.push({ html: mobileHtmls[0], width: 375 });
      }
    }

    if (includeANP) {
      pages.push({
        html: buildAltNameHtml(currentVsb.altNamePage, emailName),
        width: 600,
        // Capture this page with the browser layout so its output matches the
        // combined preview and uploaded images keep their CSS dimensions.
        mode: 'image',
      });
    }

    if (pages.length === 0) throw new Error('No pages selected for PDF generation');

    return generateVsbPdfBlob(pages);
  };

  const executeDownloadPDF = async (options?: {
    variableCopy: boolean;
    desktopView:  boolean;
    mobileView:   boolean;
    altNamePage:  boolean;
  }) => {
    if (!currentVsb) return;

    setIsGeneratingPdf(true);
    setDownloadDialogOpen(false);
    setPdfProgress(0);
    setPdfStage('Preparing pages…');

    // ── Simulated progress ────────────────────────────────────────────────
    // The server gives no incremental progress signal, so we advance through
    // realistic stages while waiting.  Each stage has a target % and a delay.
    // When the real call resolves we jump to 100%.
    let cancelled = false;
    const stages: { pct: number; label: string; delay: number }[] = [
      { pct:  8, label: 'Preparing pages…',          delay:  300 },
      { pct: 20, label: 'Rendering HTML…',           delay:  800 },
      { pct: 38, label: 'Launching browser…',        delay: 1200 },
      { pct: 55, label: 'Capturing email layout…',   delay: 2000 },
      { pct: 70, label: 'Building PDF pages…',       delay: 2500 },
      { pct: 82, label: 'Merging document…',         delay: 1500 },
      { pct: 91, label: 'Finalising…',               delay: 1000 },
      { pct: 95, label: 'Almost done…',              delay: 2000 },
    ];

    (async () => {
      for (const stage of stages) {
        if (cancelled) break;
        await new Promise(r => setTimeout(r, stage.delay));
        if (cancelled) break;
        setPdfProgress(stage.pct);
        setPdfStage(stage.label);
      }
    })();

    try {
      const pdfBlob = await generatePDFBlob(options);
      cancelled = true;
      setPdfProgress(100);
      setPdfStage('Download ready!');
      // Brief pause so the user sees 100%
      await new Promise(r => setTimeout(r, 400));

      const url  = URL.createObjectURL(pdfBlob);
      const link = document.createElement('a');
      link.href     = url;
      link.download = `${currentTemplate?.name || 'Template'}-VSB-Combined.pdf`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch (error) {
      cancelled = true;
      console.error('Failed to download PDF:', error);
      alert(`Failed to download PDF.\n\n${error instanceof Error ? error.message : String(error)}`);
    } finally {
      setIsGeneratingPdf(false);
      setPdfProgress(0);
      setPdfStage('');
    }
  };

  // Handle unsaved changes warning on page close/refresh
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (hasUnsavedChanges) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [hasUnsavedChanges]);

  // Fetch VSBs and template data on mount
  useEffect(() => {
    if (!templateId) return;

    const init = async () => {
      await useEmailBuilderStore.getState().loadTemplate(templateId);
      await fetchVSBs(templateId);
    };

    init();
  }, [templateId, fetchVSBs]);

  const handleCreateVSB = async () => {
    if (!templateId || loading || currentTemplate?.id !== templateId) return;

    // ── Auto-populate [Variable Header Image] from the template's header-image components ──
    const baseTemplate = getVaribleCopyTemplate(currentTemplate?.category);
    const isMultiOption = currentTemplate?.optionMode === 'two' || currentTemplate?.optionMode === 'three';

    // Collect header-image srcs from each option
    const getHeaderImgSrc = (comps: any[]): string =>
      comps?.find((c: any) => c.type === 'header-image' && c.src && c.src.startsWith('http'))?.src || '';

    const opt1Src = getHeaderImgSrc(currentTemplate?.components || []);
    const opt2Src = getHeaderImgSrc(currentTemplate?.option2Components || []);
    const opt3Src = getHeaderImgSrc(currentTemplate?.option3Components || []);

    const populatedTemplate = baseTemplate.map((section: any) => {
      if (
        section.structure === 'normal' &&
        typeof section.heading === 'string' &&
        section.heading.toLowerCase().includes('header image')
      ) {
        if (isMultiOption) {
          // Multi-option: one entry per option that has an image
          const options: string[] = [];
          if (opt1Src) options.push(opt1Src);
          if (opt2Src) options.push(opt2Src);
          if (opt3Src) options.push(opt3Src);
          return { ...section, options: options.length > 0 ? options : [''] };
        } else {
          // Single option: just the one image
          return { ...section, options: [opt1Src || ''] };
        }
      }
      return section;
    });

    const newVsb = await createVSB({
      templateId,
      variableCopy: populatedTemplate,
      altNamePage: { images: [{ name: '', value: '' }] },
      reviewedEmailerUpdatedAt: currentTemplate.updatedAt?.getTime() ?? 0,
      headerDetails: [
        { name: 'To', value: "[HCP\u2019s email address]" },
        { name: 'From', value: '[Variable friendly from] <[Variable from]>' },
        { name: 'Subject Line', value: '[Variable subject line]' },
        { name: 'Preheader', value: '[Variable preheader]' },
      ],
    });
    if (newVsb) setActiveSection('Variable Copy');
  };

  const handleEditVSB = (vsb: VSBData) => {
    setCurrentVsb(vsb);
    setActiveSection('Variable Copy');
  };

  const handleDuplicateVSB = async (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    await duplicateVSB(id);
  };

  const handleDeleteVSB = async (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    if (confirm('Are you sure you want to delete this VSB?')) {
      await deleteVSB(id);
    }
  };

  const handleBackNavigation = ()=>{
    router.back()
  }


 const handleMLRconnection = async () => {
  const mlrUrl = encodeURI(
    `http://tuned.mlrcatalyst.com/MLRCatalyst/VerifyOTP?emailAddress=stalin.br@medtrixhealthcare.com`
  );

  setMlrDialogOpen(true);
  setMlrDialogStep('downloading');
  setMlrDialogMessage('Preparing the PDF download...');
  setIsConnectingToMRL(true);

  try {
    await executeDownloadPDF();

    setMlrDialogStep('connecting');
    setMlrDialogMessage('The PDF download is complete. Connecting to MLR...');

    const response = await fetch('http://34.55.227.107:8000/auth/send-otp', {
      method: 'POST',
      body: JSON.stringify({ email: 'kumar@medtrixhealthcare.com' }),
      headers: {
        'Content-Type': 'application/json',
      },
    });

    if (!response.ok) {
      console.error('Failed to connect to MLR:', response.statusText);
      setMlrDialogStep('error');
      setMlrDialogMessage('The MLR connection could not be completed. Please try again.');
      return;
    }

    // 3. Open the MLR link only after both steps succeed
   const anchor = document.createElement('a');
    anchor.href = mlrUrl;
    anchor.target = '_blank';
    anchor.rel = 'noopener noreferrer';
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);

    setMlrDialogStep('success');
    setMlrDialogMessage('The MLR page is opening. You can close this dialog once the new tab appears.');
  } catch (error) {
    console.error('Error during MLR connection:', error);
    setMlrDialogStep('error');
    setMlrDialogMessage('Something went wrong while connecting to MLR. Please try again.');
  } finally {
    setIsConnectingToMRL(false);
    setMlrDialogOpen(true);
  }
};

  type HistorySection = 'Variable Copy' | 'alt name page';
  type History = { past: Partial<VSBData>[]; future: Partial<VSBData>[] };
  const sectionHistory = useRef(new Map<string, History>());

  const captureSection = (vsb: VSBData, section: HistorySection): Partial<VSBData> =>
    section === 'Variable Copy' ? {
      variableCopy: vsb.variableCopy,
      variableCopyHeadingColor: vsb.variableCopyHeadingColor || '#FF66CC',
      variableCopyFontColor: vsb.variableCopyFontColor || '#111827',
      projectTitleColor: vsb.projectTitleColor || '#006937',
      variableCopyTitle: vsb.variableCopyTitle ?? '',
      variableCopyTitleItalics: vsb.variableCopyTitleItalics ?? [],
    } : { altNamePage: vsb.altNamePage };

  const editSection = (section: HistorySection, updates: Partial<VSBData>) => {
    const latest = useVSBStore.getState().currentVsb;
    if (!latest || latest.id !== currentVsb?.id) return;
    const key = `${latest.id}:${section}`;
    const history = sectionHistory.current.get(key);
    sectionHistory.current.set(key, {
      past: [...(history?.past.slice(-99) || []), captureSection(latest, section)],
      future: [],
    });
    void updateVSB(latest.id, updates);
  };

  const handleUpdateData = (section: string, data: any) => {
    if (section === 'Variable Copy') editSection(section, { variableCopy: data });
    if (section === 'alt name page') editSection(section, { altNamePage: data });
    if (section === 'headerDetails' && currentVsb) void updateVSB(currentVsb.id, { headerDetails: data });
  };

  const traverseHistory = (section: HistorySection, direction: 'past' | 'future') => {
    const latest = useVSBStore.getState().currentVsb;
    if (!latest || latest.id !== currentVsb?.id) return false;
    const history = sectionHistory.current.get(`${latest.id}:${section}`);
    const snapshot = history?.[direction].pop();
    if (!history || !snapshot) return false;
    history[direction === 'past' ? 'future' : 'past'].push(captureSection(latest, section));
    void updateVSB(latest.id, snapshot);
    return true;
  };

  useEffect(() => {
    if ((activeSection !== 'Variable Copy' && activeSection !== 'alt name page') || currentVsb?.templateId !== templateId) return;

    const onHistoryKey = (event: KeyboardEvent) => {
      if ((!event.ctrlKey && !event.metaKey) || event.altKey || event.defaultPrevented) return;
      if (event.target instanceof HTMLElement && event.target.closest('[role="dialog"], [role="alertdialog"]')) return;
      const key = event.key?.toLowerCase();
      if (key !== 'z' && key !== 'y') return;
      const direction = key === 'y' || event.shiftKey ? 'future' : 'past';
      if (traverseHistory(activeSection, direction)) event.preventDefault();
    };

    window.addEventListener('keydown', onHistoryKey);
    return () => window.removeEventListener('keydown', onHistoryKey);
  }, [activeSection, currentVsb?.id, currentVsb?.templateId, templateId, updateVSB]);

  const sectionList: SectionType[] = [
    'Variable Copy',
    'Desktop view',
    'Mobile view',
    'alt name page',
    'Combined Preview'
  ];

  const isVsbActive = currentVsb?.templateId === templateId;

  if (isVsbActive && currentVsb) {
    const emailerUpdatedAt = currentTemplate?.id === templateId ? currentTemplate.updatedAt?.getTime() ?? 0 : 0;
    const reviewedUpdatedAt = currentVsb.reviewedEmailerUpdatedAt ?? (Date.parse(currentVsb.createdAt ?? "") || 0);
    const emailerHasUpdates = reviewedUpdatedAt > 0 && emailerUpdatedAt > reviewedUpdatedAt;

    const historySection = activeSection === 'Variable Copy' || activeSection === 'alt name page' ? activeSection : null;
    const activeHistory = historySection ? sectionHistory.current.get(`${currentVsb.id}:${historySection}`) : undefined;
    const historyLabel = historySection === 'alt name page' ? 'Alt Name' : 'Variable Copy';

    const renderActiveSection = () => {
      switch (activeSection) {
        case 'Variable Copy':
          return <VariableCopySection 
            data={currentVsb.variableCopy} 
            color={currentVsb.variableCopyHeadingColor}
            fontColor={currentVsb.variableCopyFontColor}
            onFontColorChange={variableCopyFontColor => editSection('Variable Copy', { variableCopyFontColor })}
            projectTitleColor={currentVsb.projectTitleColor}
            displayTitle={currentVsb.variableCopyTitle}
            fallbackTitle={currentTemplate?.name || 'Template'}
            titleItalics={currentVsb.variableCopyTitleItalics}
            onDisplayTitleChange={(variableCopyTitle, variableCopyTitleItalics) => editSection('Variable Copy', { variableCopyTitle, variableCopyTitleItalics })}
            onColorChange={(color) => {
              editSection('Variable Copy', { variableCopyHeadingColor: color });
            }}
            onProjectTitleColorChange={(color) => editSection('Variable Copy', { projectTitleColor: color })}
            onChange={(data) => handleUpdateData('Variable Copy', data)} 
          />;
        case 'Desktop view':
          return (
            <div className="space-y-6 ">
              <HeaderDetailsEditor
                data={currentVsb.headerDetails || []}
                onChange={(data) => handleUpdateData('headerDetails', data)}
              />
              <VSBPageWrapper title="Desktop View" number={2} wide={currentTemplate?.optionMode === 'three' || currentTemplate?.optionMode === 'two'}>
                <DesktopViewSection
                  data={currentVsb.desktopView}
                  onChange={(data) => handleUpdateData('Desktop view', data)}
                  isPreview={false}
                  onExportPdf={() => executeDownloadPDF()}
                />
              </VSBPageWrapper>
            </div>
          );
        case 'Mobile view':
          return (
            <div className="space-y-6">
              <VSBPageWrapper title="Mobile View" number={3} wide={currentTemplate?.optionMode === 'three' || currentTemplate?.optionMode === 'two'}>
                <MobileViewSection
                  data={currentVsb.mobileView}
                  onChange={(data) => handleUpdateData('Mobile view', data)}
                  isPreview={false}
                  onExportPdf={() => executeDownloadPDF()}
                />
              </VSBPageWrapper>
            </div>
          );
        case 'alt name page':
          return <AltNamePageSection data={currentVsb.altNamePage} onChange={(data) => handleUpdateData('alt name page', data)} />;
        case 'Combined Preview':
          return <CombinedVSBView data={currentVsb} emailName={currentTemplate?.name || 'Template'} />;
        default:
          return null;
      }
    };

    return (
      <div className="flex flex-col h-screen bg-gray-50">
        <header className="h-16 border-b bg-white flex items-center justify-between px-8 shrink-0">
          <div className="flex items-center gap-4">
            <Button variant="ghost" size="icon" onClick={() => {
              if (hasUnsavedChanges) {
                setShowExitDialog(true);
              } else {
                setCurrentVsb(null);
              }
            }}>
              <ArrowLeft className="h-4 w-4" />
            </Button>
            <h1 className="text-xl font-bold">VSB Editor: {currentTemplate?.name || 'Template'}</h1>
          </div>
          <div className="flex items-center gap-2">
            {historySection && (
              <div role="group" aria-label={`${historyLabel} history`} className="flex gap-1">
                <Button type="button" size="icon" variant="outline" aria-label={`Undo ${historyLabel} edit`}
                  title="Undo (Ctrl/⌘+Z)" disabled={!activeHistory?.past.length}
                  onClick={() => traverseHistory(historySection, 'past')}>
                  <Undo2 className="h-4 w-4" />
                </Button>
                <Button type="button" size="icon" variant="outline" aria-label={`Redo ${historyLabel} edit`}
                  title="Redo (Ctrl/⌘+Shift+Z)" disabled={!activeHistory?.future.length}
                  onClick={() => traverseHistory(historySection, 'future')}>
                  <Redo2 className="h-4 w-4" />
                </Button>
              </div>
            )}
            {activeSection === 'Combined Preview' && 
            (<Button className='bg-red-500' onClick={handleMLRconnection}>
              {isConnectingToMRL && <Loader2 className="mr-2 h-5 w-5 animate-spin" />} Connect to MLR
            </Button>)}
            <Button variant="outline" onClick={() => {
              if (hasUnsavedChanges) {
                setShowExitDialog(true);
              } else {
                setCurrentVsb(null);
              }
            }}>Back to List</Button>

            <Button
              onClick={() => saveVSB(currentVsb.id)}
              disabled={!hasUnsavedChanges || loading}
              className={hasUnsavedChanges ? "bg-amber-600 hover:bg-amber-700 text-white font-medium" : "bg-gray-100 text-gray-500"}
            >
              {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {hasUnsavedChanges ? "Save Changes" : "Saved"}
            </Button>

            {activeSection === 'Combined Preview' && (
              <>
                <Button onClick={() => setDownloadDialogOpen(true)} className="bg-green-600 hover:bg-green-700 text-white">
                  {isGeneratingPdf ? <Loader2 className="mr-2 h-5 w-5 animate-spin" /> : <Download className="mr-2 h-4 w-4" />} Download PDF
                </Button>
              </>
            )}
          </div>
        </header>

        {emailerHasUpdates && (
          <div role="status" className="flex items-center justify-between gap-4 border-b border-amber-200 bg-amber-50 px-6 py-2 text-sm text-amber-900">
            <span>This emailer was updated. Review the VSB for changes to copy, images, or components.</span>
            <Button type="button" size="sm" variant="outline" onClick={() => updateVSB(currentVsb.id, { reviewedEmailerUpdatedAt: emailerUpdatedAt })}>
              Mark as reviewed
            </Button>
          </div>
        )}
        <main className="flex-1 flex overflow-hidden">
          <div className="w-64 border-r bg-white flex flex-col p-4 gap-2 shrink-0 overflow-y-auto">
            <div className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-2">Sections</div>
            {sectionList.map((section) => (
              <Button
                key={section}
                variant={activeSection === section ? "default" : "ghost"}
                className={`justify-start ${activeSection === section ? 'bg-blue-600' : ''}`}
                onClick={() => setActiveSection(section)}
              >
                {section === 'Combined Preview' ? <Eye className="mr-2 h-4 w-4" /> : null}
                {section}
              </Button>
            ))}
          </div>

          <div className="flex-1 overflow-y-auto  p-8">
            <div className={`${(currentTemplate?.optionMode === 'three' || currentTemplate?.optionMode === 'two') && (activeSection === 'Desktop view' || activeSection === 'Mobile view') ? 'w-full' : 'max-w-4xl mx-auto'}`}>
              {renderActiveSection()}
            </div>
          </div>

        </main>

        <AlertDialog open={showExitDialog} onOpenChange={setShowExitDialog}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Unsaved Changes</AlertDialogTitle>
              <AlertDialogDescription>
                You have unsaved changes. Are you sure you want to go back? Any unsaved edits will be lost permanently.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction onClick={() => setCurrentVsb(null)} className="bg-red-600 hover:bg-red-700">
                Discard Changes
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

        <Dialog open={downloadDialogOpen} onOpenChange={(open) => { if (!isGeneratingPdf) setDownloadDialogOpen(open); }}>
          <DialogContent className="sm:max-w-[425px]">
            <DialogHeader>
              <DialogTitle>Download PDF</DialogTitle>
              <DialogDescription>
                Select optional pages to include. Desktop and Mobile views are always included.
              </DialogDescription>
            </DialogHeader>
            <div className="grid gap-4 py-4 cursor-default">
              {[
                { id: 'variableCopy', label: '1. Variable Copy' },
                { id: 'altNamePage',  label: '2. Alt-Text Configuration' },
              ].map(({ id, label }) => (
                <div key={id} className="flex items-center space-x-2">
                  <Checkbox
                    id={id}
                    checked={selectedPages[id as keyof typeof selectedPages]}
                    onCheckedChange={(checked) =>
                      setSelectedPages(s => ({ ...s, [id]: checked === true }))
                    }
                  />
                  <label htmlFor={id} className="text-sm font-medium leading-none cursor-pointer">
                    {label}
                  </label>
                </div>
              ))}
              {/* Desktop + Mobile are always included — show as locked */}
              {[
                { label: '3. Desktop View' },
                { label: '4. Mobile View' },
              ].map(({ label }) => (
                <div key={label} className="flex items-center space-x-2 opacity-60">
                  <Checkbox checked={true} disabled />
                  <label className="text-sm font-medium leading-none">{label} <span className="text-xs text-gray-400">(always included)</span></label>
                </div>
              ))}
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setDownloadDialogOpen(false)}>Cancel</Button>
              <Button
                onClick={() => executeDownloadPDF({ ...selectedPages, desktopView: true, mobileView: true })}
                disabled={isGeneratingPdf}
                className="bg-[#006937] hover:bg-[#00522b] text-white"
              >
                {'Download PDF'}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* ── PDF generation progress dialog ── */}
        <Dialog open={isGeneratingPdf} onOpenChange={() => {}}>
          <DialogContent
            className="sm:max-w-[400px]"
            /* Prevent the user closing it mid-generation */
            onPointerDownOutside={(e) => e.preventDefault()}
            onEscapeKeyDown={(e) => e.preventDefault()}
          >
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <Loader2 className="h-4 w-4 animate-spin text-[#006937]" />
                Generating PDF
              </DialogTitle>
              <DialogDescription>{pdfStage || 'Starting…'}</DialogDescription>
            </DialogHeader>

            {/* Progress bar */}
            <div className="py-4 space-y-2">
              <div className="w-full h-2.5 bg-gray-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#006937] rounded-full transition-all duration-500 ease-out"
                  style={{ width: `${pdfProgress}%` }}
                />
              </div>
              <div className="flex justify-between text-xs text-gray-400">
                <span>{pdfStage}</span>
                <span>{pdfProgress}%</span>
              </div>
            </div>

            <p className="text-xs text-gray-400 text-center pb-1">
              Please wait — this may take up to a minute for large emails.
            </p>
          </DialogContent>
        </Dialog>

        <Dialog open={mlrDialogOpen} onOpenChange={(open) => {
          if (!isConnectingToMRL) {
            setMlrDialogOpen(open);
          }
        }}>
          <DialogContent className="sm:max-w-[420px]">
            <DialogHeader>
              <DialogTitle>Connecting to MLR</DialogTitle>
              <DialogDescription>{mlrDialogMessage}</DialogDescription>
            </DialogHeader>
            <div className="flex items-start gap-3 rounded-lg border bg-slate-50 p-4">
              {(mlrDialogStep === 'downloading' || mlrDialogStep === 'connecting' || mlrDialogStep === 'redirecting') && (
                <Loader2 className="mt-0.5 h-5 w-5 animate-spin text-blue-600" />
              )}
              <div className="text-sm text-slate-700">
                {mlrDialogStep === 'downloading' && 'Downloading the combined PDF...'}
                {mlrDialogStep === 'connecting' && 'Preparing the MLR connection request...'}
                {mlrDialogStep === 'redirecting' && 'Opening the MLR portal in a new tab...'}
                {mlrDialogStep === 'success' && 'The MLR page is opening. You can close this dialog once the new tab appears.'}
                {mlrDialogStep === 'error' && 'The connection could not be completed. Please try again.'}
              </div>
            </div>
            <DialogFooter>
              <Button
                variant="outline"
                onClick={() => setMlrDialogOpen(false)}
                disabled={mlrDialogStep === 'downloading' || mlrDialogStep === 'connecting' || mlrDialogStep === 'redirecting'}
              >
                Close
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    );
  }

  return (
    <div className="p-8 max-w-5xl mx-auto">
      <div className="flex justify-between items-center mb-8">
        <div>
          <h1 className="text-3xl font-bold text-gray-900 flex items-center gap-3"><span><ArrowLeft onClick={handleBackNavigation} className='hover:translate-x-1 cursor-pointer'/></span>Visual Story Boards</h1>
          <p className="text-gray-500 mt-1">Manage VSBs for {currentTemplate?.name || 'this template'}</p>
        </div>
        <Button onClick={handleCreateVSB} disabled={loading || currentTemplate?.id !== templateId} className="bg-blue-600 hover:bg-blue-700">
          <Plus className="mr-2 h-4 w-4" /> Create New VSB
        </Button>
      </div>

      {loading && (
        <div className="flex justify-center items-center py-20">
          <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
        </div>
      )}

      {error && (
        <Card className="bg-red-50 border-red-200 mb-6">
          <CardContent className="pt-6">
            <p className="text-red-600">{error}</p>
          </CardContent>
        </Card>
      )}

      {!loading && <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {vsbs.filter(v => v.templateId === templateId).length === 0 && !loading && (
          <div className="col-span-full border-2 border-dashed rounded-xl p-12 text-center text-gray-500">
            No VSBs found for this template. Click "Create New VSB" to get started.
          </div>
        )}
        {vsbs.filter(v => v.templateId === templateId).map(vsb => (
          <Card key={vsb.id} className="hover:shadow-lg transition-shadow cursor-pointer relative group" onClick={() => handleEditVSB(vsb)}>
            <div className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity flex gap-1">
              <Button variant="ghost" size="icon" className="h-8 w-8 bg-white shadow-sm border" onClick={(e) => handleDuplicateVSB(e, vsb.id)} title="Duplicate">
                <Copy className="h-4 w-4 text-blue-600" />
              </Button>
              <Button variant="ghost" size="icon" className="h-8 w-8 bg-white shadow-sm border" onClick={(e) => handleDeleteVSB(e, vsb.id)} title="Delete">
                <Trash2 className="h-4 w-4 text-red-600" />
              </Button>
            </div>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-gray-500">
                Created: {vsb.createdAt ? new Date(vsb.createdAt).toLocaleDateString() : 'N/A'}
              </CardTitle>
              {/* <Edit2 className="h-4 w-4 text-gray-400" /> */}
            </CardHeader>
            <CardContent>
              <div className="text-xl font-bold mb-1">Story Board</div>
              <div className="text-xs text-gray-500 mb-4">Last updated: {vsb.updatedAt ? new Date(vsb.updatedAt).toLocaleString() : 'N/A'}</div>
              <Button variant="secondary" size="sm" className="w-full">Edit Story Board</Button>
            </CardContent>
          </Card>
        ))}
      </div>}
    </div>
  );
}
