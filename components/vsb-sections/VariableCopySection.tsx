"use client"

import { toast } from "sonner";
import type { ItalicRange } from '@/lib/heading-italics';
import { HeadingInput } from './HeadingInput';
import { variableOptionLabel } from '@/lib/variable-option-label';
import { CopyInput, CopySelection, type CopySelectionValue } from './CopyInput';
import { removeColorField } from '@/lib/variable-colors';
import React, { useRef, useState } from 'react';
import { Input } from "../ui/input";
import { Button } from "../ui/button";
import { PlusCircle, X, Link, Image as ImageIcon, MousePointer2 } from 'lucide-react';
import { ReorderButtons } from "./reorder-buttons";
import SenderTable from './friendlyFromTable';
import { useEmailBuilderStore } from '@/store/email-builder-store';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"

// ─── Types ────────────────────────────────────────────────────────────────────

import type { NormalSection, TableSection, ThirdPartySection, VariableSection as Section } from '@/types/variableSectionTemplate';

interface Props {
  data: Section[];
  color?: string;
  onColorChange?: (color: string) => void;
  fontColor?: string;
  onFontColorChange?: (color: string) => void;
  projectTitleColor?: string;
  displayTitle?: string;
  titleItalics?: ItalicRange[];
  fallbackTitle?: string;
  onDisplayTitleChange?: (title: string, ranges: ItalicRange[]) => void;
  onProjectTitleColorChange?: (color: string) => void;
  onChange: (data: Section[]) => void;
}

// ── Mandatory field detection ─────────────────────────────────────────────────
// No sections are mandatory — all can be removed by the user.
const isMandatorySection = (_heading: string) => false

// ── Shared heading row ────────────────────────────────────────────────────────
const HeadingRow: React.FC<{
  heading: string;
  mandatory: boolean;
  color?: string;
  ranges?: ItalicRange[];
  onChange: (v: string, ranges: ItalicRange[]) => void;
  onRemove: () => void;
}> = ({ heading, mandatory, color, ranges, onChange, onRemove }) => (
  <div className="flex items-center mb-4 gap-2">
    <label className={`text-sm font-semibold w-24 shrink-0 flex items-center gap-0.5 ${color ?? 'text-gray-600'}`}>
      Heading
      {mandatory && <span className="text-red-500 font-bold ml-0.5" title="Required field">*</span>}
    </label>
    <HeadingInput label="Section heading" value={heading} ranges={ranges} onEdit={onChange} />
    <Button
      variant="ghost"
      size="icon"
      onClick={onRemove}
      title={mandatory ? 'Mandatory field — cannot be removed' : 'Remove section'}
      disabled={mandatory}
      className={mandatory ? 'opacity-30 cursor-not-allowed' : ''}
    >
      <X size={16} />
    </Button>
  </div>
)

// ─── Normal section ───────────────────────────────────────────────────────────
const NormalSectionRenderer: React.FC<{
  section: NormalSection;
  fontColor?: string;
  idx: number;
  onUpdate: (updated: NormalSection) => void;
  onRemove: () => void;
}> = ({ section, idx, onUpdate, onRemove, fontColor }) => {
  const templateImages = useEmailBuilderStore(state => state.templateImages);
  const namedTemplateImages = useEmailBuilderStore(state => state.namedTemplateImages);
  const addTemplateImage = useEmailBuilderStore(state => state.addTemplateImage);
  const { currentTemplate } = useEmailBuilderStore();
  const [galleryOpen, setGalleryOpen] = useState(false);
  const [galleryOptionIdx, setGalleryOptionIdx] = useState<number | null>(null);
  const [uploading, setUploading] = useState<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const uploadTargetRef = useRef<number | null>(null);

  const isImageSection = section.heading.toLowerCase().includes('image');
  const mandatory = isMandatorySection(section.heading);
  const listLabel = section.listText ?? 'Option';

  const updateOption = (optIdx: number, value: string) =>
    onUpdate({ ...section, options: section.options.map((o, j) => j === optIdx ? value : o) });

  const openGallery = (optIdx: number) => { setGalleryOptionIdx(optIdx); setGalleryOpen(true); };

  const selectImageFromGallery = (url: string) => {
    if (galleryOptionIdx !== null) updateOption(galleryOptionIdx, url);
    setGalleryOpen(false);
    setGalleryOptionIdx(null);
  };

  const handleUploadClick = (optIdx: number) => {
    uploadTargetRef.current = optIdx;
    fileInputRef.current?.click();
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || uploadTargetRef.current === null) return;
    const optIdx = uploadTargetRef.current;
    setUploading(optIdx);
    try {
      const { firebaseService } = await import('@/services/firebase-service');
      const url = await firebaseService.uploadImage(file, currentTemplate?.id);
      if (url && url !== 'PATH_NOT_FOUND') {
        updateOption(optIdx, url);
        addTemplateImage(url);
      } else {
        toast.info('Save the email before uploading images.', { id: 'vsb-upload' });
      }
    } catch (err) {
      toast.error('Image upload failed. Please try again.', { id: 'vsb-upload' });
    } finally {
      setUploading(null);
      uploadTargetRef.current = null;
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  return (
    <div className="border rounded-lg p-4 relative bg-gray-50">
      {/* Hidden file input for image upload */}
      {isImageSection && (
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={handleFileChange}
        />
      )}

      <HeadingRow
        heading={section.heading} ranges={section.headingItalics}
        mandatory={mandatory}
        onChange={(heading, headingItalics) => onUpdate({ ...section, heading, headingItalics })}
        onRemove={onRemove}
      />

      <label className="mb-3 ml-4 flex flex-wrap items-center gap-2 text-xs text-gray-600">
        <span className="w-20 font-medium">Label prefix</span>
        <Input
          className="h-8 w-44 bg-white"
          value={listLabel}
          placeholder="Numbers only"
          onChange={e => onUpdate({ ...section, listText: e.target.value })}
        />
        <span>Leave blank for 1, 2, 3. Numbers are added automatically.</span>
      </label>

      <div className="space-y-3 ml-4">
        {section.options.map((opt, optIdx) => {
          const hasPreview = isImageSection && (opt.startsWith('data:image') || opt.startsWith('http') || opt.startsWith('/'));
          return (
            <div key={optIdx} className="flex flex-col gap-1">
              <div className="flex items-center gap-2">
                <label style={{ color: fontColor }} className="text-xs text-gray-400 w-20 shrink-0 break-words">
                  {variableOptionLabel(listLabel, optIdx)}
                </label>
                {isImageSection ? (
                  <Input style={{ color: fontColor }} value={opt} className="flex-1 bg-white"
                    onChange={e => updateOption(optIdx, e.target.value)} placeholder="Image URL or upload/select" />
                ) : (
                  <CopyInput value={opt} fontColor={fontColor} placeholder={variableOptionLabel(listLabel, optIdx)}
                    ranges={section.textColors?.[optIdx]}
                    onEdit={(text, ranges) => onUpdate({ ...section,
                      options: section.options.map((o, j) => j === optIdx ? text : o),
                      textColors: { ...section.textColors, [optIdx]: ranges },
                    })} />
                )}
                {isImageSection && (
                  <>
                    <Button
                      variant="outline"
                      size="icon"
                      className="shrink-0 h-9 w-9 bg-white"
                      onClick={() => handleUploadClick(optIdx)}
                      title="Upload image"
                      disabled={uploading === optIdx}
                    >
                      {uploading === optIdx
                        ? <span className="animate-spin text-xs">↻</span>
                        : <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>
                      }
                    </Button>
                    <Button variant="outline" size="icon" className="shrink-0 h-9 w-9 bg-white" onClick={() => openGallery(optIdx)} title="Select from gallery">
                      <ImageIcon size={14} />
                    </Button>
                  </>
                )}
                <Button variant="ghost" size="icon" onClick={() => onUpdate({ ...section, textColors: removeColorField(section.textColors, optIdx), options: section.options.filter((_, j) => j !== optIdx) })} className="shrink-0">
                  <X size={14} />
                </Button>
              </div>
              {hasPreview && (
                <div className="ml-24 mb-1">
                  <img src={opt} alt="Preview" className="h-16 w-auto rounded border border-gray-200" onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }} />
                </div>
              )}
            </div>
          );
        })}
        <Button variant="ghost" size="sm" onClick={() => onUpdate({ ...section, options: [...section.options, ''] })} className="mt-1 ml-20 text-gray-500">
          <PlusCircle className="mr-1" size={15} /> Add option
        </Button>
      </div>

      {/* Image Gallery Dialog */}
      <Dialog open={galleryOpen} onOpenChange={setGalleryOpen}>
        <DialogContent className="max-w-4xl max-h-[80vh] p-0">
          <DialogHeader className="p-4 border-b">
            <DialogTitle className="flex items-center gap-2">
              <ImageIcon className="h-5 w-5" /> Template Images Gallery
            </DialogTitle>
          </DialogHeader>
          <div className="p-4 overflow-y-auto max-h-[60vh]">
            {templateImages.length === 0 ? (
              <p className="text-gray-500 text-sm text-center py-8">No images found in this template.</p>
            ) : (
              <>
                <p className="text-sm text-gray-500 mb-4">Click an image to select it for {galleryOptionIdx !== null ? variableOptionLabel(listLabel, galleryOptionIdx) : ''}</p>
                <div className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-8 gap-3">
                  {templateImages.map((url, i) => {
                    const label = namedTemplateImages[url];
                    return (
                      <div key={i} className="relative aspect-square rounded-lg overflow-hidden border-2 cursor-pointer transition-all hover:scale-105 border-transparent hover:border-blue-300" onClick={() => selectImageFromGallery(url)}>
                        <img src={url} alt={label || 'gallery-img'} className="w-full h-full object-contain" />
                        {label && (
                          <div className="absolute bottom-0 inset-x-0 bg-black/60 text-white text-[8px] font-semibold text-center py-0.5 truncate px-0.5">
                            {label}
                          </div>
                        )}
                        <div className="absolute inset-0 bg-blue-500/10 flex items-center justify-center opacity-0 hover:opacity-100">
                          <MousePointer2 className="text-blue-600 h-6 w-6" />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};

// ─── Table section ─────────────────────────────────────────────────────────────
const TableSectionRenderer: React.FC<{
  section: TableSection;
  fontColor?: string;
  idx: number;
  onUpdate: (updated: TableSection) => void;
  onRemove: () => void;
}> = ({ section, idx, onUpdate, onRemove, fontColor }) => {
  const mandatory = isMandatorySection(section.heading);
  return (
    <div className="border rounded-lg p-4 relative bg-gray-50">
      <HeadingRow
        heading={section.heading} ranges={section.headingItalics}
        mandatory={mandatory}
        onChange={(heading, headingItalics) => onUpdate({ ...section, heading, headingItalics })}
        onRemove={onRemove}
      />
      <div className="ml-4">
        <SenderTable
          fontColor={fontColor}
          data={section.options}
          onChange={(updated) => onUpdate({ ...section, options: updated })}
        />
      </div>
    </div>
  );
};

// ─── Third-party placeholder section ──────────────────────────────────────────
const ThirdPartyPlaceholderRenderer: React.FC<{
  section: ThirdPartySection;
  fontColor?: string;
  idx: number;
  onUpdate: (updated: ThirdPartySection) => void;
  onRemove: () => void;
}> = ({ section, onUpdate, onRemove, fontColor }) => {
  const mandatory = isMandatorySection(section.heading);
  return (
    <div className="border rounded-lg p-4 relative bg-amber-50 border-amber-200">
      <HeadingRow
        heading={section.heading} ranges={section.headingItalics}
        mandatory={mandatory}
        color="text-amber-700"
        onChange={(heading, headingItalics) => onUpdate({ ...section, heading, headingItalics })}
        onRemove={onRemove}
      />
      <div className="flex items-center gap-2 mb-3 ml-4">
        <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-600 bg-amber-100 px-2 py-0.5 rounded-full">
          <Link size={11} /> Third-party placeholder
        </span>
      </div>
      <div className="flex items-center gap-2 ml-4">
        <label className="text-xs text-amber-500 w-20 shrink-0 uppercase tracking-wide">Value</label>
        <CopyInput fontColor={fontColor} value={section.options[0] ?? ''}
          ranges={section.textColors?.[0]}
          onEdit={(text, ranges) => onUpdate({ ...section, options: [text], textColors: { 0: ranges } })}
          placeholder="External placeholder value or URL"
        />
      </div>
    </div>
  );
};

// ─── Main component ────────────────────────────────────────────────────────────
const VariableCopySection: React.FC<Props> = ({ data, color, onColorChange, fontColor, onFontColorChange, projectTitleColor, onProjectTitleColorChange, displayTitle, titleItalics, fallbackTitle, onDisplayTitleChange, onChange }) => {
  const [selection, setSelection] = useState<CopySelectionValue>(null);
  const variableCopy: Section[] = Array.isArray(data) ? data : [];

  const addSection = () =>
    onChange([...variableCopy, { heading: '', options: [''], structure: 'normal', listText: 'Option' }]);

  const removeSection = (idx: number) =>
    onChange(variableCopy.filter((_, i) => i !== idx));

  const updateSection = (idx: number, updated: Section) =>
    onChange(variableCopy.map((s, i) => (i === idx ? updated : s)));

  const renderSection = (section: Section, idx: number) => {
    switch (section.structure) {
      case 'table':
        return (
          <TableSectionRenderer
            fontColor={fontColor}
            section={section as TableSection}
            idx={idx}
            onUpdate={(updated) => updateSection(idx, updated)}
            onRemove={() => removeSection(idx)}
          />
        );
      case 'third-party-placeholder':
        return (
          <ThirdPartyPlaceholderRenderer
            fontColor={fontColor}
            section={section as ThirdPartySection}
            idx={idx}
            onUpdate={(updated) => updateSection(idx, updated)}
            onRemove={() => removeSection(idx)}
          />
        );
      case 'normal':
      default:
        return (
          <NormalSectionRenderer
            fontColor={fontColor}
            section={section as NormalSection}
            idx={idx}
            onUpdate={(updated) => updateSection(idx, updated)}
            onRemove={() => removeSection(idx)}
          />
        );
    }
  };

  return (
    <CopySelection.Provider value={setSelection}>
    <div onPointerDownCapture={e => {
      if (!(e.target as HTMLElement).closest('[data-copy-color]')) setSelection(null);
    }} onFocusCapture={e => {
      if (e.target !== selection?.input && !e.target.closest('[data-copy-color]')) setSelection(null);
    }}>
      {/* Header */}
      <div className="flex items-center justify-between mb-4 flex-wrap gap-3">
        <h2 className="text-xl font-bold">Variable Copy</h2>
        <div className="flex items-center gap-4 flex-wrap">
          <div className="flex items-center gap-2">
            <label className="text-sm text-gray-500 font-medium">Theme Color:</label>
            <input
              type="color"
              value={color || '#FF66CC'}
              onChange={(e) => onColorChange?.(e.target.value)}
              className="w-8 h-8 rounded cursor-pointer border-0 p-0 bg-transparent"
              title="Change section heading color"
            />
          </div>
          <div data-copy-color className="flex items-center gap-2">
            <label className="flex items-center gap-2 text-sm text-gray-500 font-medium">
              {selection ? 'Selected text color' : 'Default font color'}
              <input type="color" value={selection?.color || fontColor || '#111827'}
                onChange={e => {
                  const color = e.target.value;
                  if (!selection) return onFontColorChange?.(color);
                  selection.apply(color);
                  setSelection({ ...selection, color });
                }}
                className="w-8 h-8 rounded cursor-pointer border-0 p-0 bg-transparent" />
            </label>
            {selection && <button type="button" className="text-xs underline"
              onClick={() => { selection.apply(); setSelection(null); }}>Use default</button>}
          </div>
          <div className="flex items-center gap-2">
            <label className="text-sm text-gray-500 font-medium">Title Color:</label>
            <input
              type="color"
              value={projectTitleColor || '#006937'}
              onChange={(e) => onProjectTitleColorChange?.(e.target.value)}
              className="w-8 h-8 rounded cursor-pointer border-0 p-0 bg-transparent"
              title="Change project title color"
            />
          </div>
        </div>
      </div>

      <div className="mb-4 text-sm font-medium text-gray-700">
        Variable Copy heading
        <HeadingInput label="Variable Copy heading" value={displayTitle ?? ""} fallback={fallbackTitle}
          ranges={titleItalics} onEdit={(text, ranges) => onDisplayTitleChange?.(text, ranges)} />
        <p className="mt-1 text-xs text-gray-500">Select words in a heading and press Ctrl+I or ⌘I to toggle italics.</p>
      </div>

      <p className="mb-3 text-xs text-gray-500">Select text in a copy field to change just its color.</p>
      {/* Sections */}
      {variableCopy.length === 0 ? (
        <p className="text-gray-400 mb-4 text-sm">No variable copy added yet.</p>
      ) : (
        <div className="space-y-4">
          {variableCopy.map((section, idx) => (
            <div key={idx}>
              <div className="flex justify-end">
                <ReorderButtons items={variableCopy} index={idx} label="section" onChange={onChange} />
              </div>
              {renderSection(section, idx)}
            </div>
          ))}
        </div>
      )}

      {/* Add section */}
      <div className="flex justify-center mt-6">
        <Button variant="outline" onClick={addSection}>
          <PlusCircle className="mr-1" size={18} /> Add section
        </Button>
      </div>
    </div>
    </CopySelection.Provider>
  );
};

export default VariableCopySection;
