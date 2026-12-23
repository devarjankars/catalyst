"use client";

import { useEffect, useState } from "react";
import type { EmailComponent } from "@/types/email-builder";
import { DEFAULT_RESULTS, hasResultText, removeResultHeading, removeResultBullet, type ResultItem } from "@/lib/elzonris-results";
import { ImageUpload } from "./image-upload";
import { AlignCenter, AlignLeft, Heading, ListPlus, Minus, Plus, RotateCcw, Trash2 } from "lucide-react";

const iconButton = "inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-slate-600 hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-blue-500 disabled:pointer-events-none disabled:opacity-30";
const addButton = "inline-flex h-7 items-center gap-1 rounded-md bg-slate-100 px-2 font-medium hover:bg-slate-200 disabled:opacity-40";

function ImageWidth({ width, onChange }: { width?: number; onChange: (width: number) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  return <div className="flex items-center gap-1">
    <label className="flex min-w-0 flex-1 items-center justify-between gap-2">
      Image width
      <span className="flex h-7 w-24 items-center gap-1 rounded-md bg-slate-100 px-2 focus-within:ring-1 focus-within:ring-blue-500">
        <input type="number" aria-label="Image width" min={24} max={160} placeholder="Auto"
          title="Image width in pixels (24–160)" value={draft ?? (width || "")}
          className="min-w-0 flex-1 bg-transparent tabular-nums outline-none"
          onChange={event => setDraft(event.target.value)}
          onKeyDown={event => {
            if (event.key === "Enter") event.currentTarget.blur();
            if (event.key === "Escape") setDraft(null);
          }}
          onBlur={() => {
            if (draft === null) return;
            const value = draft ? Math.min(160, Math.max(24, Math.round(Number(draft)))) : 0;
            if (value !== (width || 0)) onChange(value);
            setDraft(null);
          }} />
        <span className="text-slate-500">px</span>
      </span>
    </label>
    <button type="button" title="Reset to automatic width" aria-label="Reset image width"
      className={iconButton} onClick={() => onChange(0)}><RotateCcw size={14} /></button>
  </div>;
}

export function ResultsControls({ component, onUpdate, formattingRef }: {
  formattingRef?: React.Ref<HTMLDivElement>;
  component: EmailComponent;
  onUpdate: (changes: Partial<EmailComponent>) => void;
}) {
  const results = component.results ?? DEFAULT_RESULTS;
  const [editing, setEditing] = useState(false);
  const [selected, setSelected] = useState(0);
  const [bullet, setBullet] = useState(-1);
  const index = Math.min(selected, results.length - 1);
  const item = results[index];
  const hasHeading = item && hasResultText(item.title, item.richText);
  const headingAction = hasHeading ? "Remove heading" : "Add heading";
  const emptyBullet = item?.bullets.findIndex(text => !hasResultText(text, item.richText));

  useEffect(() => {
    function followEditor() {
      const cell = document.activeElement?.closest<HTMLElement>("[data-result-field]");
      if (!cell || cell.closest<HTMLElement>("[data-results-id]")?.dataset.resultsId !== component.id) return;
      const [chart, field] = cell.dataset.resultField!.split(":").map(Number);
      setEditing(true);
      setSelected(chart);
      setBullet(field - 1);
    }
    followEditor();
    document.addEventListener("focusin", followEditor);
    return () => document.removeEventListener("focusin", followEditor);
  }, [component.id]);

  const select = (i: number) => { setEditing(false); setSelected(i); setBullet(-1); };
  const edit = (patch: Partial<ResultItem>) => onUpdate({
    results: results.map((entry, i) => i === index ? { ...entry, ...patch } : entry),
  });
  function addChart() {
    onUpdate({ results: [...results, { src: "", alt: "", title: "", bullets: [] }] });
    select(results.length);
  }
  function startField(field: number) {
    window.dispatchEvent(new CustomEvent("results-add-field", {
      detail: { id: component.id, key: `${index}:${field}` },
    }));
  }
  function removeChart() {
    if (results.length < 2 || !window.confirm(`Remove chart ${index + 1} and its text?`)) return;
    onUpdate({ results: results.filter((_, i) => i !== index) });
    select(Math.min(index, results.length - 2));
  }
  return <div className="space-y-3 text-xs text-slate-800">
    <div className="flex items-center gap-1">
      <select className="mr-1 h-8 min-w-0 flex-1 rounded-md bg-slate-100 px-2 font-semibold" aria-label="Active chart"
        value={index} onChange={e => select(Number(e.target.value))}>
        {results.map((_, i) => <option key={i} value={i}>Chart {i + 1} of {results.length}</option>)}
      </select>
      <button type="button" className={iconButton} aria-label="Add chart" title="Add chart" onClick={addChart}>
        <Plus size={16} />
      </button>
      <button type="button" className={iconButton} aria-label="Remove chart" title="Remove chart"
        disabled={results.length < 2} onClick={removeChart}><Minus size={16} /></button>
    </div>
    {item && <>
      <section aria-label="Chart image" key={index} className="space-y-2 border-t border-slate-200 pt-2">
        <ImageUpload compact currentImage={item.src} onImageUpload={src => edit({ src, alt: "" })} />
        <label className="flex items-center gap-2">
          <span className="w-12 shrink-0 text-slate-500">Alt text</span>
          <input aria-label="Image description" placeholder="Describe image" value={item.alt}
            className="h-7 min-w-0 flex-1 rounded-md bg-slate-100 px-2 outline-none focus:ring-1 focus:ring-blue-500"
            onChange={e => edit({ alt: e.target.value })} />
        </label>
        <ImageWidth width={item.imageWidth} onChange={imageWidth => edit({ imageWidth })} />
      </section>
      <section aria-label="Chart text" className="space-y-2 border-t border-slate-200 pt-3">
        <div className="flex items-center justify-between">
          <span className="font-semibold">Marker</span>
          <div role="group" aria-label="Text marker" className="flex rounded-md bg-slate-100 p-0.5">
            {(["dot", "dash", "none"] as const).map(marker =>
              <button key={marker} type="button" aria-pressed={(item.marker ?? "dot") === marker}
                className="h-7 rounded px-2 capitalize hover:bg-slate-200 aria-pressed:bg-white aria-pressed:shadow-sm"
                onClick={() => edit({ marker })}>{marker}</button>)}
          </div>
        </div>
        <div className="flex items-center justify-between">
          <span className="font-semibold">Text alignment</span>
          <div className="flex rounded-md bg-slate-100 p-0.5">
            {(["left", "center"] as const).map(align => {
              const Icon = align === "left" ? AlignLeft : AlignCenter;
              return <button type="button" key={align} title={`Align ${align}`} aria-label={`Align ${align}`}
                aria-pressed={(item.bulletAlign ?? "left") === align}
                className={iconButton + " aria-pressed:bg-white aria-pressed:text-slate-950 aria-pressed:shadow-sm"}
                onClick={() => edit({ bulletAlign: align })}><Icon size={15} /></button>;
            })}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1">
          <button type="button" className={addButton} title={headingAction} aria-label={headingAction}
            onClick={() => {
              if (!hasHeading) return startField(0);
              edit(removeResultHeading(item));
              setEditing(false);
            }}>
            <Heading size={14} />Heading{hasHeading ? <Minus size={12} /> : <Plus size={12} />}
          </button>
          <button type="button" className={addButton} title="Add text line" aria-label={item.marker === "none" ? "Add text line" : "Add bullet"}
            onClick={() => startField(emptyBullet >= 0 ? emptyBullet + 1 : item.bullets.length + 1)}>
            <ListPlus size={15} />{item.marker === "none" ? "Text" : "Bullet"}
          </button>
          {bullet >= 0 && bullet < item.bullets.length && hasResultText(item.bullets[bullet], item.richText) &&
            <button type="button" className={iconButton + " hover:text-red-600"} title={`Remove ${item.marker === "none" ? "line" : "bullet"} ${bullet + 1}`}
              aria-label={`Remove ${item.marker === "none" ? "line" : "bullet"} ${bullet + 1}`} onClick={() => {
                edit(removeResultBullet(item, bullet));
                setBullet(-1);
              }}><Trash2 size={14} /></button>}
        </div>
        <p className="text-slate-500">Select words on the canvas to format them.</p>
      </section>
    </>}
    <div ref={formattingRef} hidden={!editing} className="empty:hidden" />
  </div>;
}
